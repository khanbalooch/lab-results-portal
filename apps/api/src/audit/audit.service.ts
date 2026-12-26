import { Inject, Injectable } from '@nestjs/common';
import { DB, type Db } from '../db.js';
import { PAGE_SIZE, type Page } from '../paging.js';

export type AuditAction =
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'ACCESS_DENIED'
  | 'IMPORT'
  | 'IMPORT_REJECTED'
  | 'VIEW_IMPORTS'
  | 'VIEW_REVIEW_LIST'
  | 'CLOSE_REVIEW_ITEM'
  | 'VIEW_RESULTS'
  | 'VIEW_RESULT'
  | 'REVIEW_RESULT'
  | 'VIEW_AUDIT_LOG';

export interface AuditEntry {
  userId: number | null;
  action: AuditAction;
  entityType?: 'result' | 'review_item' | 'import';
  entityId?: number;
  /** IDs and counts only. Never names, NHS numbers, values or search text. */
  detail?: Record<string, unknown>;
}

export interface AuditRow {
  id: number;
  at: string;
  user: string | null;
  action: AuditAction;
  entityType: string | null;
  entityId: number | null;
  detail: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Db) {}

  record(entry: AuditEntry): void {
    this.db
      .prepare(
        `INSERT INTO audit_log (at, user_id, action, entity_type, entity_id, detail)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        new Date().toISOString(),
        entry.userId,
        entry.action,
        entry.entityType ?? null,
        entry.entityId ?? null,
        JSON.stringify(entry.detail ?? {}),
      );
  }

  list(page: number, userId: number): Page<AuditRow> {
    this.record({ userId, action: 'VIEW_AUDIT_LOG' });
    const total = this.db
      .prepare<[], number>('SELECT count(*) FROM audit_log')
      .pluck()
      .get()!;
    const rows = this.db
      .prepare<[number, number], Omit<AuditRow, 'detail'> & { detail: string }>(
        `SELECT a.id, a.at, u.display_name AS user, a.action,
                a.entity_type AS entityType, a.entity_id AS entityId, a.detail
         FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      )
      .all(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    const items = rows.map((row) => ({
      ...row,
      detail: JSON.parse(row.detail) as Record<string, unknown>,
    }));
    return { items, total, pageSize: PAGE_SIZE };
  }
}
