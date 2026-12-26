declare module 'better-sqlite3-session-store' {
  import type session from 'express-session';
  import type { Database } from 'better-sqlite3';

  export default function createStore(
    lib: typeof session,
  ): new (options: { client: Database }) => session.Store;
}
