# Lab Results Portal

Imports results from three labs, holds doubtful records with a reason, flags the rest, and lets doctors review them. Next.js (`apps/web`), NestJS (`apps/api`), SQLite. [Specs](specs/README.md) · [How each requirement is met](docs/REQUIREMENTS.md) · [How I used AI](AI_USAGE.md)

## Set up and run
You need [Node.js](https://nodejs.org) 22 or later, and ports 3000 and 4000 free. There is no database or `.env` to set up.
```bash
git clone <this repository> && cd <its folder>
npm install
npm run build
npm start          # keep this running; Ctrl+C stops it
```
## Sign in
Open **http://localhost:3000**. The two test users are created on first start.

| Role | Username | Password | Can do |
|---|---|---|---|
| Lab Staff | `labstaff` | `LabStaff-Demo-2026` | Import files, work the review list |
| Doctor | `doctor` | `Doctor-Demo-2026` | See, filter, search and review results; read the audit log |

1. Sign in as **Lab Staff** and drop the three lab files from `Lab_Results_Assessment_Data/` on the import page. Expected: 64 records, 46 imported (13 critical), 18 held.
2. Sign out, then sign in as **Doctor** to review them. To see both roles at once, use a private window for the second.

To start again with no data, stop the portal and delete the `data/` folder. Screenshots: [Lab Staff](docs/screenshots/staff-import.png), [review list](docs/screenshots/staff-review-list.png), [Doctor](docs/screenshots/doctor-results.png), [one result](docs/screenshots/doctor-result.png).

**Tests:** `npm test` (unit). For the browser tests, stop the portal, then run `npx playwright install chromium && npm run test:e2e`.

## Data problems found
| Problem | Records | What the portal does |
|---|---|---|
| Lab A dates are DD/MM, Lab C dates are MM/DD | all | Fixed format per lab; birth dates that match across labs confirm it |
| Different units (g/dL, mg/dL, mEq/L, K/uL) | Lab C | Converts first, then flags. 6.4 g/dL is 64 g/L, critical |
| Lab flag says normal, value is critical | B003, B006 | Ignores the lab flag, warns the doctor |
| Number as text, "1,250", spaces, case, "µ", BOM, "SURNAME, Name" | several | Cleaned; the original value and unit are kept |
| `<0.1`, `>300` | A-1007, B011 | Flags if every possible value has the same flag, otherwise holds |
| Same ID, different values (4.2 and 7.2) | A-1012 | Holds both |
| Same ID, same content | A-1011, C7017 | Imports one, lists the copy |
| 14.1 g/L haemoglobin (probably g/dL) | A-1022 | Holds: not physically plausible |
| Unquoted comma shifts the columns | A-1021 | Holds; does not guess |
| NHS number missing, or wrong check digit | A-1013, B014 | Holds |
| Birth date differs from the same patient elsewhere | B013 | Holds, warns on that patient's other results |
| 31 November; date in the future | A-1018, A-1020 | Holds |
| `HAEMOLYSED`, `PENDING`, empty, negative | A-1016, A-1025, B010, B019, C7015 | Holds |
| No unit; no reference range (Vitamin D) | B017, A-1023 | Holds; does not guess |

## Architecture, and why
```mermaid
flowchart LR
  S([Lab Staff]) --> W[Next.js<br/>pages + /api proxy]
  D([Doctor]) --> W
  W --> G{Access guard<br/>role per route}
  G -->|import| P[Parse] --> C[Check + convert] --> F[Flag] --> M[Compare<br/>repeats + identity]
  G -->|search, review| R[Results]
  G -->|settle held records| L[Review list]
  M -->|safe| T[(results)]
  M -->|unsafe, with reasons| H[(review_items)]
  R <--> T
  H -->|counts + warnings| R
  L <-->|close with a note| H
  R --> A[(audit_log<br/>append-only)]
  M --> A
  L --> A
```
| Decision | Why | Instead of |
|---|---|---|
| Hold doubtful records, never guess | A wrong result is worse than a held one | Repairing rows automatically |
| NestJS API behind a Next.js proxy | Every rule is in one place; one origin allows a strict cookie | Next.js alone |
| SQLite, with rules in the schema | Nothing to install; bad counts, repeated IDs, and edits to results or the audit log are refused by the database | PostgreSQL, better with several servers |
| Server-side sessions, routes closed by default | Sign-out really ends access; a forgotten rule cannot leak data | JWT, a guard on each route |
| Save the normal range with each result | The range a doctor sees is the one that set the flag, even if the ranges file changes | Reading the current file each time |
| Convert units, then flag | 6.4 g/dL is critical only once it is 64 g/L | Trusting the lab's flag |

**Interactive version:** download and open [docs/architecture.html](docs/architecture.html) in a browser (GitHub shows only its source). It covers all four flows (import, review, settling held records, sign-in), with a guided walkthrough, trade-offs and likely questions.

## Assumptions
- **Held values are never edited here.** The lab sends a corrected file; staff close the old record with a note. To replace a result that was already imported, it needs a new result ID; the old one keeps a warning. Doctors see how many records are held and how many may be critical.
- "Glucose" from Labs B and C uses the fasting range, the only one supplied.
- The first accepted record sets a patient's name and birth date; later ones that differ are held.
- "Physically plausible" limits (`apps/api/src/lab/catalogue.ts`) are mine and need clinical sign-off.
- Only doctors read the audit log, as there is no administrator role. It stores record IDs, not patient details.
- A review cannot be undone.
- Before real use: HTTPS (`COOKIE_SECURE=true`), `SESSION_SECRET`, disk encryption, backups, managed users.
