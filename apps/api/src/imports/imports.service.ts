import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { User } from '../auth/user.js';
import { DB, type Db } from '../db.js';
import {
  checkRecord,
  sameName,
  searchKey,
  type CheckedRecord,
  type CleanResult,
} from '../lab/check-record.js';
import { REFERENCE_RANGES, type ReferenceRanges } from '../lab/flags.js';
import { parseFile, UnreadableFileError, type Lab } from '../lab/parse-file.js';

export interface ImportSummary {
  id: number;
  lab: Lab;
  filename: string;
  uploadedBy: string;
  uploadedAt: string;
  total: number;
  imported: number;
  held: number;
}

const summaryQuery = `
  SELECT i.id, i.lab, i.filename, u.display_name AS uploadedBy,
         i.uploaded_at AS uploadedAt, i.total, i.imported, i.held
  FROM imports i JOIN users u ON u.id = i.uploaded_by`;

@Injectable()
export class ImportsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REFERENCE_RANGES) private readonly ranges: ReferenceRanges,
    private readonly audit: AuditService,
  ) {}

  list(user: User): ImportSummary[] {
    this.audit.record({ userId: user.id, action: 'VIEW_IMPORTS' });
    return this.db
      .prepare<[], ImportSummary>(`${summaryQuery} ORDER BY i.id DESC`)
      .all();
  }

  /** Saves every record of the file as a result or as a held record, or saves nothing. */
  importFile(filename: string, content: Buffer, user: User): ImportSummary {
    try {
      return this.db
        .transaction(() => this.save(filename, content, user))
        .immediate();
    } catch (error) {
      if (
        error instanceof UnreadableFileError ||
        error instanceof ConflictException
      ) {
        this.audit.record({
          userId: user.id,
          action: 'IMPORT_REJECTED',
          detail: { reason: error.message },
        });
      }
      if (error instanceof UnreadableFileError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private save(filename: string, content: Buffer, user: User): ImportSummary {
    const sha256 = createHash('sha256').update(content).digest('hex');
    if (this.db.prepare('SELECT 1 FROM imports WHERE sha256 = ?').get(sha256)) {
      throw new ConflictException('This exact file has already been imported.');
    }

    const now = new Date();
    const { lab, records } = parseFile(content);
    const checked = records.map((raw) => checkRecord(raw, this.ranges, now));
    holdRepeatsWithinFile(checked);
    for (const record of checked) this.holdIfAlreadyImported(record);

    // Counts are filled in below; the CHECK constraint proves they add up.
    const importId = Number(
      this.db
        .prepare(
          `INSERT INTO imports (lab, filename, sha256, uploaded_by, uploaded_at, total, imported, held)
           VALUES (?, ?, ?, ?, ?, 0, 0, 0)`,
        )
        .run(lab, filename.slice(0, 200), sha256, user.id, now.toISOString())
        .lastInsertRowid,
    );
    let imported = 0;
    let held = 0;
    for (const record of checked) {
      const patientId = record.issues.length ? null : this.matchPatient(record);
      if (patientId !== null && record.result) {
        this.insertResult(importId, patientId, record, record.result);
        imported++;
      } else {
        this.insertReviewItem(importId, record);
        held++;
      }
    }
    this.db
      .prepare(
        'UPDATE imports SET total = ?, imported = ?, held = ? WHERE id = ?',
      )
      .run(records.length, imported, held, importId);
    this.audit.record({
      userId: user.id,
      action: 'IMPORT',
      entityType: 'import',
      entityId: importId,
      detail: { total: records.length, imported, held },
    });
    return this.db
      .prepare<[number], ImportSummary>(`${summaryQuery} WHERE i.id = ?`)
      .get(importId)!;
  }

  private holdIfAlreadyImported(record: CheckedRecord): void {
    const existing = this.db
      .prepare<[string, string], CleanResult>(
        `SELECT r.source_id AS sourceId, p.nhs_number AS nhsNumber, p.name,
                p.date_of_birth AS dateOfBirth, r.test_code AS testCode,
                r.test_name AS testName, r.comparator, r.value, r.unit,
                r.collected_at AS collectedAt, r.flag
         FROM results r JOIN patients p ON p.id = r.patient_id
         WHERE r.lab = ? AND r.source_id = ?`,
      )
      .get(record.raw.lab, record.raw.sourceId);
    if (!existing) return;
    if (record.result && isSameResult(existing, record.result)) {
      record.issues.push({
        code: 'DUPLICATE',
        message: `Result ${record.raw.sourceId} is already in the portal with the same content. No action is needed.`,
      });
      record.mayBeCritical = false; // doctors can already see it
    } else {
      record.issues.push({
        code: 'CONFLICT',
        message: `Result ${record.raw.sourceId} is already in the portal with different content, and doctors now see a warning on it. If this version is correct, ask the lab to send it with a new result ID.`,
      });
    }
  }

  /** Finds or creates the patient. Holds the record if the details do not agree. */
  private matchPatient(record: CheckedRecord): number | null {
    const { nhsNumber, name, dateOfBirth } = record.result!;
    const patient = this.db
      .prepare<[string], { id: number; name: string; dateOfBirth: string }>(
        `SELECT id, name, date_of_birth AS dateOfBirth
         FROM patients WHERE nhs_number = ?`,
      )
      .get(nhsNumber);
    if (!patient) {
      return Number(
        this.db
          .prepare(
            `INSERT INTO patients (nhs_number, name, search_key, date_of_birth)
             VALUES (?, ?, ?, ?)`,
          )
          .run(nhsNumber, name, searchKey(name), dateOfBirth).lastInsertRowid,
      );
    }
    const differences = [
      patient.dateOfBirth !== dateOfBirth &&
        `date of birth ${dateOfBirth}, but ${patient.dateOfBirth} is on record`,
      !sameName(patient.name, name) &&
        `name "${name}", but "${patient.name}" is on record`,
    ].filter(Boolean);
    if (differences.length === 0) return patient.id;
    record.issues.push({
      code: 'IDENTITY_MISMATCH',
      message: `This NHS number was sent with ${differences.join(', and ')}. It may belong to another patient.`,
    });
    return null;
  }

  private insertResult(
    importId: number,
    patientId: number,
    { raw }: CheckedRecord,
    result: CleanResult,
  ): void {
    this.db
      .prepare(
        `INSERT INTO results (import_id, lab, source_id, patient_id, test_code, test_name,
           comparator, value, unit, collected_at, flag, original_value, original_unit, lab_flag, normal_range)
         VALUES (@importId, @lab, @sourceId, @patientId, @testCode, @testName,
           @comparator, @value, @unit, @collectedAt, @flag, @originalValue, @originalUnit, @labFlag, @normalRange)`,
      )
      .run({
        ...result,
        importId,
        patientId,
        lab: raw.lab,
        originalValue: raw.value,
        originalUnit: raw.unit,
        labFlag: raw.labFlag,
        normalRange: JSON.stringify(this.ranges.get(result.testCode)!.normal),
      });
  }

  private insertReviewItem(importId: number, record: CheckedRecord): void {
    const { raw, issues, nhsNumber, mayBeCritical } = record;
    this.db
      .prepare(
        `INSERT INTO review_items (import_id, lab, position, source_id, nhs_number,
           issues, original, may_be_critical)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        importId,
        raw.lab,
        raw.position,
        raw.sourceId,
        nhsNumber,
        JSON.stringify(issues),
        JSON.stringify(raw.original),
        mayBeCritical ? 1 : 0,
      );
  }
}

const isSameResult = (a: CleanResult, b: CleanResult) =>
  a.nhsNumber === b.nhsNumber &&
  a.dateOfBirth === b.dateOfBirth &&
  sameName(a.name, b.name) &&
  a.testCode === b.testCode &&
  a.comparator === b.comparator &&
  a.value === b.value &&
  a.collectedAt === b.collectedAt;

/**
 * The same ID twice in one file: identical copies keep the first one, but if
 * the content differs nobody can tell which is right, so all of them are held.
 */
function holdRepeatsWithinFile(records: CheckedRecord[]): void {
  const byId = Map.groupBy(
    records.filter(({ raw }) => raw.sourceId),
    ({ raw }) => raw.sourceId,
  );
  for (const [id, group] of byId) {
    const [first, ...others] = group;
    const identical = others.every((other) =>
      first.result && other.result
        ? isSameResult(first.result, other.result)
        : JSON.stringify(first.raw.original) ===
          JSON.stringify(other.raw.original),
    );
    if (identical) {
      for (const other of others) {
        other.issues.push({
          code: 'DUPLICATE',
          message: `Result ${id} is repeated in this file with the same content (first at: ${first.raw.position}). This copy was not used.`,
        });
        other.mayBeCritical = false; // the first copy carries the urgency
      }
    } else {
      for (const record of group) {
        record.issues.push({
          code: 'CONFLICT',
          message: `Result ${id} appears ${group.length} times in this file with different content. None was imported. Ask the lab which one is correct.`,
        });
      }
    }
  }
}
