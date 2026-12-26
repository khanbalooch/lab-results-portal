import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AuditService } from '../audit/audit.service.js';
import type { User } from '../auth/user.js';
import { config } from '../config.js';
import { openDatabase, type Db } from '../db.js';
import { loadReferenceRanges } from '../lab/flags.js';
import { ImportsService } from './imports.service.js';

const sample = (lab: string) =>
  readFileSync(
    join(
      dirname(config.referenceRangesPath),
      `lab_${lab}_results.${lab === 'b' ? 'json' : 'csv'}`,
    ),
  );
const staff: User = {
  id: 1,
  username: 'staff',
  displayName: 'Staff',
  role: 'LAB_STAFF',
};

let db: Db;
let service: ImportsService;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
  db = openDatabase(':memory:');
  db.exec(`INSERT INTO users VALUES (1, 'staff', 'Staff', 'LAB_STAFF', 'x')`);
  service = new ImportsService(
    db,
    loadReferenceRanges(config.referenceRangesPath),
    new AuditService(db),
  );
});
afterEach(() => vi.useRealTimers());

const upload = (content: Buffer | string) => {
  const { total, imported, held } = service.importFile(
    'file',
    Buffer.from(content),
    staff,
  );
  return { total, imported, held };
};
const imported = () =>
  Object.fromEntries(
    db
      .prepare<[], { id: string; value: string }>(
        `SELECT source_id AS id, comparator || value || ' ' || flag AS value FROM results`,
      )
      .all()
      .map(({ id, value }) => [id, value]),
  );
const heldRecords = () =>
  db
    .prepare<[], { id: string; issues: string; urgent: number }>(
      'SELECT source_id AS id, issues, may_be_critical AS urgent FROM review_items ORDER BY id',
    )
    .all()
    .map(({ id, issues, urgent }) => {
      const codes = JSON.parse(issues).map(
        (issue: { code: string }) => issue.code,
      );
      return `${id} ${codes.join('+')}${urgent ? ' URGENT' : ''}`;
    });

test('Lab A: every row is accounted for', () => {
  expect(upload(sample('a'))).toEqual({ total: 27, imported: 16, held: 11 });
  expect(imported()).toEqual({
    'A-1001': '4.4 normal',
    'A-1002': '139.0 normal',
    'A-1003': '128.0 abnormal',
    'A-1004': '7.8 abnormal',
    'A-1005': '58.0 abnormal',
    'A-1006': '131.0 normal',
    'A-1007': '<0.1 abnormal',
    'A-1008': '6.5 critical',
    'A-1009': '5.3 normal',
    'A-1010': '6.2 normal',
    'A-1011': '245.0 normal',
    'A-1014': '42.0 abnormal',
    'A-1015': '118.0 critical',
    'A-1017': '2.1 normal',
    'A-1019': '2.3 critical',
    'A-1024': '3.0 normal',
  });
  expect(heldRecords()).toEqual([
    'A-1011 DUPLICATE',
    'A-1012 CONFLICT',
    'A-1012 CONFLICT URGENT',
    'A-1013 NHS_NUMBER',
    'A-1016 NO_VALUE',
    'A-1018 DATE',
    'A-1020 DATE',
    'A-1021 STRUCTURE URGENT',
    'A-1022 IMPLAUSIBLE URGENT',
    'A-1023 UNKNOWN_TEST',
    'A-1025 NO_VALUE',
  ]);
});

test('Lab B: numbers sent as text, limits and wrong lab flags', () => {
  expect(upload(sample('b'))).toEqual({ total: 19, imported: 15, held: 4 });
  expect(imported()).toMatchObject({
    B003: '412.0 critical', // text, and the lab flagged it "N"
    B004: '26.4 critical',
    B006: '6.8 critical', // the lab flagged it "N"
    B007: '104.0 normal', // µmol/L
    B011: '>300.0 critical',
    B016: '4.0 normal',
    B018: '28.0 critical',
  });
  expect(heldRecords()).toEqual([
    'B010 NO_VALUE',
    'B014 NHS_NUMBER',
    'B017 UNIT',
    'B019 NO_VALUE',
  ]);
});

test('Lab C: units are converted before flagging', () => {
  expect(upload(sample('c'))).toEqual({ total: 18, imported: 16, held: 2 });
  const values = imported();
  expect(values).toMatchObject({
    C7001: '132.0 normal',
    C7005: '64.0 critical', // 6.4 g/dL
    C7009: '1250.0 critical', // "1,250"
    C7010: '5.6 abnormal',
    C7012: '12.0 abnormal', // 1.2 mg/dL
    C7013: '120.0 normal', // exactly on the limit
    C7016: '0.8 critical',
  });
  expect(values.C7003).toMatch(/^2\.33\d+ critical$/); // 42 mg/dL glucose
  expect(values.C7007).toMatch(/^459\.78\d* critical$/); // 5.2 mg/dL creatinine
  expect(heldRecords()).toEqual(['C7015 NO_VALUE', 'C7017 DUPLICATE']);
});

test('dates: Lab A is day first, Lab C is month first, for one patient', () => {
  upload(sample('a'));
  upload(sample('c'));
  expect(
    db
      .prepare(
        `SELECT collected_at FROM results WHERE source_id IN ('A-1001', 'C7001') ORDER BY source_id`,
      )
      .pluck()
      .all(),
  ).toEqual(['2026-12-01', '2026-12-03']);
  expect(
    db
      .prepare(
        `SELECT name, date_of_birth FROM patients WHERE nhs_number = '9994014110'`,
      )
      .get(),
  ).toEqual({ name: "Siobhan O'Brien", date_of_birth: '1982-07-25' });
});

test('a date of birth that disagrees with the record is held, in any order', () => {
  upload(sample('a'));
  upload(sample('b'));
  expect(heldRecords()).toContain('B013 IDENTITY_MISMATCH');

  db.exec(
    'DELETE FROM results; DELETE FROM review_items; DELETE FROM imports; DELETE FROM patients',
  );
  upload(sample('b'));
  upload(sample('a'));
  // Now Lab A's record is the one that disagrees. Its critical sodium is urgent.
  expect(heldRecords()).toContain('A-1015 IDENTITY_MISMATCH URGENT');
});

test('a repeated file is refused; a changed copy adds nothing twice', () => {
  upload(sample('c'));
  expect(() => upload(sample('c'))).toThrow('already been imported');

  const changed = sample('c')
    .toString()
    .replace(
      'C7010,"ADEYEMI, Grace",12/04/1969,9994019597,K+,5.6',
      'C7010,"ADEYEMI, Grace",12/04/1969,9994019597,K+,7.6',
    );
  expect(upload(changed)).toEqual({ total: 18, imported: 0, held: 18 });
  expect(imported().C7010).toBe('5.6 abnormal'); // never overwritten
  expect(heldRecords()).toContain('C7010 CONFLICT URGENT');
});

test.each([
  ['unknown columns', 'a,b,c\n1,2,3', 'do not match a known lab'],
  ['damaged JSON', '{"laboratory": "Lab B", ', 'damaged'],
  ['other JSON', '{"laboratory": "Lab D", "reports": []}', 'does not match'],
  ['header only', sample('a').toString().split('\n')[0], 'no records'],
  ['wrong encoding', Buffer.from([0x5a, 0x6f, 0xeb]), 'not valid UTF-8'],
  ['nothing', '', 'do not match'],
])('refuses a file with %s and saves nothing', (_, content, message) => {
  expect(() => upload(content)).toThrow(message);
  expect(db.prepare('SELECT count(*) FROM imports').pluck().get()).toBe(0);
});

test('a malformed Lab B report is held, not lost', () => {
  const file = {
    laboratory: 'Lab B',
    reports: [{ reportId: 'X' }, null, { reportId: 'Y', observations: [null] }],
  };
  expect(upload(JSON.stringify(file))).toEqual({
    total: 3,
    imported: 0,
    held: 3,
  });
});

// Each case below was found by review after the first version passed its tests.
describe('unsafe inputs found in review', () => {
  const header = sample('a').toString().split('\n')[0].trim();
  const row = (fields: Partial<Record<string, string>> = {}) =>
    Object.values({
      id: 'X-1',
      nhs: '9994011375',
      name: 'Margaret Hughes',
      dob: '12/03/1948',
      code: 'K',
      test: 'Potassium',
      value: '4.4',
      unit: 'mmol/L',
      date: '01/12/2026',
      ...fields,
    }).join(',');
  const uploadRows = (...rows: string[]) =>
    upload([header, ...rows].join('\n'));

  test('a stray quote cannot merge the rows of two patients', () => {
    uploadRows(
      'A-1,9994011375,"Margaret Hughes,12/03/1948,K,Potassium,4.4,mmol/L,01/12/2026',
      'A-2,9994015486,David Clarke",30/01/1960,K,Potassium,6.8,mmol/L,02/12/2026',
    );
    expect(imported()).toEqual({});
    expect(heldRecords()).toEqual(['A-1 STRUCTURE URGENT']);
  });

  test('a test name that does not belong to the code is held', () => {
    uploadRows(row({ test: 'Ketones' }));
    expect(heldRecords()).toEqual(['X-1 UNKNOWN_TEST']);
  });

  test.each(['0000000000', '9999999999'])(
    'the placeholder NHS number %s is held',
    (nhs) => {
      uploadRows(row({ nhs }));
      expect(heldRecords()).toEqual(['X-1 NHS_NUMBER']);
    },
  );

  test.each([
    ['extra column', { name: 'Hughes, Margaret', value: '7.2' }, 'STRUCTURE'],
    ['unreadable number', { value: '7.2*' }, 'NO_VALUE'],
    [
      'no unit, critical if mg/dL',
      { code: 'CREA', test: 'Creatinine', value: '5.2', unit: '' },
      'UNIT',
    ],
    [
      'mg/dL value labelled umol/L',
      { code: 'CREA', test: 'Creatinine', value: '5.2', unit: 'umol/L' },
      'IMPLAUSIBLE',
    ],
  ])('%s: held and shown as possibly critical', (_, fields, code) => {
    uploadRows(row(fields));
    expect(heldRecords()).toEqual([`X-1 ${code} URGENT`]);
  });
});
