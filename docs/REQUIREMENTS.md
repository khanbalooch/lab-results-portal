# How each requirement is met

| # | Requirement | How it is met | Built with | Code | Proof |
|---|---|---|---|---|---|
| 1 | **Login**: two roles, each limited to its own tasks | Seeded Doctor and Lab Staff users. Every API route is closed unless it names a role, and the role is read from the database on each request. Sign-out ends the session on the server. Login attempts are limited. | NestJS guards, Argon2id (`@node-rs/argon2`), `express-session` stored in SQLite, `@nestjs/throttler`, Helmet | `apps/api/src/auth` | `e2e/01-login.spec.ts` |
| 2 | **Import**: CSV and JSON into one format | The lab is recognised from the file's structure. Names, dates, test names and units become one format; the original value and unit are kept. A file is saved completely or not at all. | `csv-parse`, Zod, `better-sqlite3`, Kibo UI dropzone | `apps/api/src/lab/parse-file.ts`, `apps/api/src/imports` | `e2e/02-import.spec.ts`, `imports.service.spec.ts` |
| 3 | **Validation**: unsafe records go to a review list, nothing dropped | Each record is imported or held with every reason and the lab's original data. A database rule requires total = imported + held. | Plain TypeScript checks, SQLite constraints | `apps/api/src/lab/check-record.ts` | `e2e/02-import.spec.ts`, `imports.service.spec.ts` |
| 4 | **Flags**: normal, abnormal, critical | Values are converted to the reference unit, then the rule in `reference_ranges.json` is applied. `<` and `>` results are flagged only when the answer is certain. The lab's own flag is never trusted, but a disagreement is shown. | Plain TypeScript, Zod to check the ranges file | `apps/api/src/lab/flags.ts`, `catalogue.ts` | `e2e/03-flags.spec.ts`, `flags.spec.ts` |
| 5 | **Doctor view**: list, critical filter, mark as reviewed with who and when | Unreviewed and critical results come first. The reviewer comes from the session and the time from the server. The first review is kept; a second is refused. | shadcn/ui, TanStack Query | `apps/api/src/results`, `apps/web/src/app/(portal)/results` | `e2e/04-doctor.spec.ts`, `results.service.spec.ts` |
| 6 | **Bonus**: audit log, patient search, cleaner UI | Views and changes are logged; the database refuses to edit or delete entries, and also to change imported results or held originals. Search works by name or NHS number and stays out of the URL. | SQLite triggers, shadcn/ui | `apps/api/src/audit`, `apps/web/src/app/(portal)/audit` | `e2e/05-audit-search.spec.ts`, `audit.service.spec.ts` |

| What to submit | Where |
|---|---|
| Real commit history | One or more commits per [spec](../specs/README.md) |
| README: setup, logins, data problems, assumptions | [README.md](../README.md) |
| Automated tests | 47 unit tests (Vitest), 18 browser tests (Playwright) |
| How AI was used | [AI_USAGE.md](../AI_USAGE.md) |

**Rules followed:** preferred stack (Next.js, NestJS, TypeScript, SQLite), standard framework starters only, no AI inside the app, runs locally.
