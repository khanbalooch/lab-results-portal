import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { DB, type Db } from '../db.js';
import type { User } from './user.js';

// Test logins for the assessment. A real deployment would provision users.
const seedUsers = [
  {
    username: 'doctor',
    displayName: 'Dr Amara Patel',
    role: 'DOCTOR',
    password: 'Doctor-Demo-2026',
  },
  {
    username: 'labstaff',
    displayName: 'Ben Carter',
    role: 'LAB_STAFF',
    password: 'LabStaff-Demo-2026',
  },
];

const userColumns = 'id, username, display_name AS displayName, role';

@Injectable()
export class AuthService implements OnModuleInit {
  private unknownUserHash: string;

  constructor(@Inject(DB) private readonly db: Db) {}

  async onModuleInit(): Promise<void> {
    this.unknownUserHash = await hash('no-such-user');
    const insert = this.db.prepare(
      `INSERT INTO users (username, display_name, role, password_hash)
       VALUES (?, ?, ?, ?) ON CONFLICT (username) DO NOTHING`,
    );
    for (const user of seedUsers) {
      insert.run(
        user.username,
        user.displayName,
        user.role,
        await hash(user.password), // Argon2id by default
      );
    }
  }

  findById(id: number): User | undefined {
    return this.db
      .prepare<[number], User>(`SELECT ${userColumns} FROM users WHERE id = ?`)
      .get(id);
  }

  async checkPassword(
    username: string,
    password: string,
  ): Promise<User | undefined> {
    const row = this.db
      .prepare<[string], User & { passwordHash: string }>(
        `SELECT ${userColumns}, password_hash AS passwordHash
         FROM users WHERE username = ?`,
      )
      .get(username);
    // Always verify something, so timing does not reveal which users exist.
    const ok = await verify(
      row?.passwordHash ?? this.unknownUserHash,
      password,
    );
    return row && ok ? this.findById(row.id) : undefined;
  }
}
