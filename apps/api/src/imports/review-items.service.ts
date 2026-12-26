import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { User } from '../auth/user.js';
import { DB, type Db } from '../db.js';
import type { Issue } from '../lab/check-record.js';
import { PAGE_SIZE, type Page } from '../paging.js';

export interface ReviewItem {
  id: number;
  lab: string;
  filename: string;
  position: string;
  sourceId: string;
  issues: Issue[];
  original: Record<string, unknown>;
  mayBeCritical: boolean;
  closedBy: string | null;
  closedAt: string | null;
  closedNote: string | null;
}

type Row = Omit<ReviewItem, 'issues' | 'original' | 'mayBeCritical'> & {
  issues: string;
  original: string;
  mayBeCritical: number;
};

@Injectable()
export class ReviewItemsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  list(status: 'open' | 'closed', page: number, user: User): Page<ReviewItem> {
    const where = `closed_at IS ${status === 'open' ? '' : 'NOT'} NULL`;
    const total = this.db
      .prepare<[], number>(`SELECT count(*) FROM review_items WHERE ${where}`)
      .pluck()
      .get()!;
    const rows = this.db
      .prepare<[number, number], Row>(
        `SELECT r.id, r.lab, i.filename, r.position, r.source_id AS sourceId,
                r.issues, r.original, r.may_be_critical AS mayBeCritical,
                u.display_name AS closedBy, r.closed_at AS closedAt,
                r.closed_note AS closedNote
         FROM review_items r
         JOIN imports i ON i.id = r.import_id
         LEFT JOIN users u ON u.id = r.closed_by
         WHERE ${where}
         ORDER BY r.may_be_critical DESC, r.id
         LIMIT ? OFFSET ?`,
      )
      .all(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    this.audit.record({
      userId: user.id,
      action: 'VIEW_REVIEW_LIST',
      detail: { itemIds: rows.map((row) => row.id) },
    });
    const items = rows.map((row) => ({
      ...row,
      issues: JSON.parse(row.issues) as Issue[],
      original: JSON.parse(row.original) as Record<string, unknown>,
      mayBeCritical: row.mayBeCritical === 1,
    }));
    return { items, total, pageSize: PAGE_SIZE };
  }

  close(id: number, note: string, user: User): void {
    this.db.transaction(() => {
      const { changes } = this.db
        .prepare(
          `UPDATE review_items SET closed_by = ?, closed_at = ?, closed_note = ?
           WHERE id = ? AND closed_at IS NULL`,
        )
        .run(user.id, new Date().toISOString(), note, id);
      if (changes === 0) {
        throw new ConflictException('This record is already closed.');
      }
      this.audit.record({
        userId: user.id,
        action: 'CLOSE_REVIEW_ITEM',
        entityType: 'review_item',
        entityId: id,
      });
    })();
  }
}
