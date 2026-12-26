import { openDatabase } from '../db.js';
import { AuditService } from './audit.service.js';

test('the database refuses to change or delete audit entries', () => {
  const db = openDatabase(':memory:');
  new AuditService(db).record({ userId: null, action: 'LOGIN_FAILED' });
  expect(() => db.exec(`UPDATE audit_log SET action = 'x'`)).toThrow(
    'append-only',
  );
  expect(() => db.exec('DELETE FROM audit_log')).toThrow('append-only');
  expect(db.prepare('SELECT count(*) FROM audit_log').pluck().get()).toBe(1);
});
