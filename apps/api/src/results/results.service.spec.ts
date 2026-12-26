import { AuditService } from '../audit/audit.service.js';
import type { User } from '../auth/user.js';
import { config } from '../config.js';
import { openDatabase } from '../db.js';
import { ImportsService } from '../imports/imports.service.js';
import { ReviewItemsService } from '../imports/review-items.service.js';
import { loadReferenceRanges } from '../lab/flags.js';
import { ResultsService } from './results.service.js';

const user: User = { id: 1, username: 'u', displayName: 'U', role: 'DOCTOR' };

test('closing a held correction keeps the warning on the old result', () => {
  const db = openDatabase(':memory:');
  db.exec(`INSERT INTO users VALUES (1, 'u', 'U', 'DOCTOR', 'x')`);
  const audit = new AuditService(db);
  const ranges = loadReferenceRanges(config.referenceRangesPath);
  const imports = new ImportsService(db, ranges, audit);
  const results = new ResultsService(db, ranges, audit);
  const reviewItems = new ReviewItemsService(db, audit);
  const file = (value: string) =>
    Buffer.from(
      `result_id,nhs_number,patient_name,date_of_birth,test_code,test_name,result,unit,collected_date
X-1,9994011375,Margaret Hughes,12/03/1948,K,Potassium,${value},mmol/L,01/12/2025`,
    );

  imports.importFile('first', file('4.2'), user);
  imports.importFile('correction', file('7.2'), user);
  expect(results.search({ page: 1 }, user).held).toEqual({
    open: 1,
    mayBeCritical: 1,
  });

  reviewItems.close(1, 'Lab confirmed 7.2', user);
  const page = results.search({ page: 1 }, user);
  expect(page.held.open).toBe(0);
  expect(page.items[0]).toMatchObject({ value: 4.2, versionConflict: true });
});
