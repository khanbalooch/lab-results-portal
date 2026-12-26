import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Global, Module } from '@nestjs/common';
import Database from 'better-sqlite3';
import { config } from './config.js';

export type Db = Database.Database;
export const DB = Symbol('DB');

// Rules that protect patient data live in the schema too, so a bug in the
// application code cannot break them.
const schema = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('DOCTOR', 'LAB_STAFF')),
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY,
  nhs_number TEXT NOT NULL UNIQUE CHECK (nhs_number GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  name TEXT NOT NULL,
  search_key TEXT NOT NULL,
  date_of_birth TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY,
  lab TEXT NOT NULL CHECK (lab IN ('A', 'B', 'C')),
  filename TEXT NOT NULL,
  sha256 TEXT NOT NULL UNIQUE,
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  uploaded_at TEXT NOT NULL,
  total INTEGER NOT NULL,
  imported INTEGER NOT NULL,
  held INTEGER NOT NULL,
  CHECK (total = imported + held)
);

CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY,
  import_id INTEGER NOT NULL REFERENCES imports(id),
  lab TEXT NOT NULL,
  source_id TEXT NOT NULL,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  test_code TEXT NOT NULL,
  test_name TEXT NOT NULL,
  comparator TEXT NOT NULL CHECK (comparator IN ('', '<', '<=', '>', '>=')),
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  collected_at TEXT NOT NULL,
  flag TEXT NOT NULL CHECK (flag IN ('normal', 'abnormal', 'critical')),
  original_value TEXT NOT NULL,
  original_unit TEXT NOT NULL,
  lab_flag TEXT NOT NULL,
  normal_range TEXT CHECK (json_valid(normal_range)), -- as it was when the flag was set
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TEXT,
  UNIQUE (lab, source_id),
  CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL))
);

-- The review list: every record that was not imported, as the lab sent it.
CREATE TABLE IF NOT EXISTS review_items (
  id INTEGER PRIMARY KEY,
  import_id INTEGER NOT NULL REFERENCES imports(id),
  lab TEXT NOT NULL,
  position TEXT NOT NULL,
  source_id TEXT NOT NULL,
  nhs_number TEXT,
  issues TEXT NOT NULL CHECK (json_array_length(issues) > 0),
  original TEXT NOT NULL CHECK (json_valid(original)),
  may_be_critical INTEGER NOT NULL CHECK (may_be_critical IN (0, 1)),
  closed_by INTEGER REFERENCES users(id),
  closed_at TEXT,
  closed_note TEXT,
  CHECK ((closed_by IS NULL) = (closed_at IS NULL) AND (closed_by IS NULL) = (closed_note IS NULL))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  detail TEXT NOT NULL CHECK (json_valid(detail))
);
CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
  BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
  BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
`;

// After import, a result can only be reviewed and a held record can only be
// closed, once each. Nothing is ever deleted.
const locksAndIndexes = `
CREATE TRIGGER IF NOT EXISTS results_no_change BEFORE UPDATE OF
  id, import_id, lab, source_id, patient_id, test_code, test_name, comparator, value, unit,
  collected_at, flag, original_value, original_unit, lab_flag, normal_range ON results
  BEGIN SELECT RAISE(ABORT, 'imported results cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS results_review_once BEFORE UPDATE OF reviewed_by, reviewed_at ON results
  WHEN OLD.reviewed_at IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'a review cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS results_no_delete BEFORE DELETE ON results
  BEGIN SELECT RAISE(ABORT, 'imported results cannot be deleted'); END;

CREATE TRIGGER IF NOT EXISTS review_items_no_change BEFORE UPDATE OF
  id, import_id, lab, position, source_id, nhs_number, issues, original, may_be_critical ON review_items
  BEGIN SELECT RAISE(ABORT, 'held records cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS review_items_close_once BEFORE UPDATE OF closed_by, closed_at, closed_note ON review_items
  WHEN OLD.closed_at IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'a closed record cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS review_items_no_delete BEFORE DELETE ON review_items
  BEGIN SELECT RAISE(ABORT, 'held records cannot be deleted'); END;

-- The doctor's list looks up held records for every result it shows.
CREATE INDEX IF NOT EXISTS review_items_by_patient ON review_items (nhs_number);
CREATE INDEX IF NOT EXISTS review_items_by_source ON review_items (lab, source_id);
CREATE INDEX IF NOT EXISTS results_by_patient ON results (patient_id);
`;

export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(schema);
  // Databases made before this column existed do not have it yet.
  const hasRange = db
    .prepare(
      `SELECT 1 FROM pragma_table_info('results') WHERE name = 'normal_range'`,
    )
    .get();
  if (!hasRange) {
    db.exec(
      'ALTER TABLE results ADD COLUMN normal_range TEXT CHECK (json_valid(normal_range))',
    );
  }
  db.exec(locksAndIndexes);
  return db;
}

@Global()
@Module({
  providers: [{ provide: DB, useFactory: () => openDatabase(config.dbPath) }],
  exports: [DB],
})
export class DbModule {}
