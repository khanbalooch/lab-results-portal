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

export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(schema);
  return db;
}

@Global()
@Module({
  providers: [{ provide: DB, useFactory: () => openDatabase(config.dbPath) }],
  exports: [DB],
})
export class DbModule {}
