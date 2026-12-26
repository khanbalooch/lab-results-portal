import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { User } from '../auth/user.js';
import { DB, type Db } from '../db.js';
import { searchKey } from '../lab/check-record.js';
import {
  REFERENCE_RANGES,
  type Comparator,
  type Flag,
  type ReferenceRange,
  type ReferenceRanges,
} from '../lab/flags.js';
import { PAGE_SIZE, type Page } from '../paging.js';

interface Row {
  id: number;
  patientName: string;
  nhsNumber: string;
  dateOfBirth: string;
  testCode: string;
  testName: string;
  comparator: Comparator;
  value: number;
  unit: string;
  flag: Flag;
  collectedAt: string;
  lab: string;
  sourceId: string;
  originalValue: string;
  originalUnit: string;
  labFlag: string;
  normalRange: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  identityConflict: number;
  versionConflict: number;
  heldForPatient: number;
}

export interface Result extends Omit<
  Row,
  'identityConflict' | 'versionConflict' | 'normalRange'
> {
  /** The range that was used to set the flag. */
  normalRange: ReferenceRange['normal'];
  labFlagDisagrees: boolean;
  /** Another record used this NHS number with a different name or birth date. */
  identityConflict: boolean;
  /** The lab sent this result ID again with different content. */
  versionConflict: boolean;
}

export interface ResultFilter {
  page: number;
  flag?: Flag;
  reviewed?: boolean;
  patient?: string;
}

export interface ResultPage extends Page<Result> {
  /** Records Lab Staff are still checking, for all patients. */
  held: { open: number; mayBeCritical: number };
}

// Closing a held record does not settle which details are right, so the two
// conflict warnings below stay. Only the counts are limited to open records.
//
// A plain duplicate holds nothing back from the doctor, so it is not counted.
const openHeld = `closed_at IS NULL AND NOT
  (json_array_length(issues) = 1 AND json_extract(issues, '$[0].code') = 'DUPLICATE')`;

const selectResults = `
  SELECT r.id, p.name AS patientName, p.nhs_number AS nhsNumber,
         p.date_of_birth AS dateOfBirth, r.test_code AS testCode, r.test_name AS testName,
         r.comparator, r.value, r.unit, r.flag, r.collected_at AS collectedAt,
         r.lab, r.source_id AS sourceId, r.original_value AS originalValue,
         r.original_unit AS originalUnit, r.lab_flag AS labFlag,
         r.normal_range AS normalRange,
         u.display_name AS reviewedBy, r.reviewed_at AS reviewedAt,
         EXISTS (SELECT 1 FROM review_items
                 WHERE nhs_number = p.nhs_number
                   AND issues LIKE '%"IDENTITY_MISMATCH"%') AS identityConflict,
         EXISTS (SELECT 1 FROM review_items h
                 WHERE h.lab = r.lab AND h.source_id = r.source_id
                   AND issues LIKE '%"CONFLICT"%') AS versionConflict,
         (SELECT count(*) FROM review_items
          WHERE ${openHeld} AND nhs_number = p.nhs_number) AS heldForPatient
  FROM results r
  JOIN patients p ON p.id = r.patient_id
  LEFT JOIN users u ON u.id = r.reviewed_by`;

@Injectable()
export class ResultsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REFERENCE_RANGES) private readonly ranges: ReferenceRanges,
    private readonly audit: AuditService,
  ) {}

  search(filter: ResultFilter, user: User): ResultPage {
    const { where, params } = toConditions(filter);
    const total = this.db
      .prepare<unknown[], number>(
        `SELECT count(*) FROM results r JOIN patients p ON p.id = r.patient_id
         WHERE ${where}`,
      )
      .pluck()
      .get(...params)!;
    const rows = this.db
      .prepare<unknown[], Row>(
        `${selectResults} WHERE ${where}
         ORDER BY r.reviewed_at IS NOT NULL,
                  CASE r.flag WHEN 'critical' THEN 0 WHEN 'abnormal' THEN 1 ELSE 2 END,
                  r.collected_at DESC, r.id
         LIMIT ? OFFSET ?`,
      )
      .all(...params, PAGE_SIZE, (filter.page - 1) * PAGE_SIZE);
    const held = this.db
      .prepare<[], ResultPage['held']>(
        `SELECT count(*) AS open, coalesce(sum(may_be_critical), 0) AS mayBeCritical
         FROM review_items WHERE ${openHeld}`,
      )
      .get()!;
    this.audit.record({
      userId: user.id,
      action: 'VIEW_RESULTS',
      detail: {
        resultIds: rows.map((row) => row.id),
        searchedByPatient: Boolean(filter.patient),
      },
    });
    return {
      items: rows.map((row) => this.toResult(row)),
      total,
      pageSize: PAGE_SIZE,
      held,
    };
  }

  view(id: number, user: User): Result {
    const row = this.find(id);
    this.audit.record({
      userId: user.id,
      action: 'VIEW_RESULT',
      entityType: 'result',
      entityId: id,
    });
    return row;
  }

  review(id: number, user: User): Result {
    return this.db.transaction(() => {
      // The condition makes the first review win, even if two arrive together.
      const { changes } = this.db
        .prepare(
          `UPDATE results SET reviewed_by = ?, reviewed_at = ?
           WHERE id = ? AND reviewed_at IS NULL`,
        )
        .run(user.id, new Date().toISOString(), id);
      const result = this.find(id);
      if (changes === 0) {
        throw new ConflictException(
          `This result was already reviewed by ${result.reviewedBy}.`,
        );
      }
      this.audit.record({
        userId: user.id,
        action: 'REVIEW_RESULT',
        entityType: 'result',
        entityId: id,
      });
      return result;
    })();
  }

  private find(id: number): Result {
    const row = this.db
      .prepare<[number], Row>(`${selectResults} WHERE r.id = ?`)
      .get(id);
    if (!row) throw new NotFoundException('This result does not exist.');
    return this.toResult(row);
  }

  private toResult(row: Row): Result {
    return {
      ...row,
      identityConflict: row.identityConflict === 1,
      versionConflict: row.versionConflict === 1,
      // Results imported before the range was stored use the current file.
      normalRange: row.normalRange
        ? (JSON.parse(row.normalRange) as ReferenceRange['normal'])
        : this.ranges.get(row.testCode)!.normal,
      labFlagDisagrees:
        row.labFlag !== '' && (row.labFlag === 'N') !== (row.flag === 'normal'),
    };
  }
}

function toConditions({ flag, reviewed, patient }: ResultFilter) {
  const conditions = ['1 = 1'];
  const params: string[] = [];
  if (flag) {
    conditions.push('r.flag = ?');
    params.push(flag);
  }
  if (reviewed !== undefined) {
    conditions.push(`r.reviewed_at IS ${reviewed ? 'NOT' : ''} NULL`);
  }
  const digits = patient?.replace(/\s/g, '') ?? '';
  if (/^\d+$/.test(digits)) {
    conditions.push('instr(p.nhs_number, ?) = 1');
    params.push(digits);
  } else if (patient) {
    // Every word must match, in any order.
    for (const word of searchKey(patient)
      .split(/[\s,]+/)
      .filter(Boolean)) {
      conditions.push('instr(p.search_key, ?) > 0');
      params.push(word);
    }
  }
  return { where: conditions.join(' AND '), params };
}
