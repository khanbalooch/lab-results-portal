import { Inject, Injectable } from '@nestjs/common';
import { DB, type Db } from '../db.js';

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
  | 'REVIEW_RESULT';

export interface AuditEntry {
  userId: number | null;
  action: AuditAction;
  entityType?: 'result' | 'review_item' | 'import';
  entityId?: number;
  /** IDs and counts only. Never names, NHS numbers, values or search text. */
  detail?: Record<string, unknown>;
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
}
