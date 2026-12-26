# Lab Results Portal

Imports results from three labs, holds doubtful records with a reason, flags the rest, and lets doctors review them. Next.js (`apps/web`), NestJS (`apps/api`), SQLite. [Specs](specs/README.md) · [How I used AI](AI_USAGE.md)

## Run it
Needs Node.js 22 or later. Ports 3000 and 4000 must be free.
```bash
npm install && npm run build && npm start    # http://localhost:3000
npm test                                     # unit tests
npx playwright install chromium && npm run test:e2e    # stop the portal first
```
| Role | Username | Password |
|---|---|---|
| Doctor | `doctor` | `Doctor-Demo-2026` |
| Lab Staff | `labstaff` | `LabStaff-Demo-2026` |

Sign in as Lab Staff and upload the three files in `Lab_Results_Assessment_Data/`. Expected: 64 records, 46 imported (13 critical), 18 held. Delete `data/` to start again.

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

## Assumptions
- **Held values are never edited here.** The lab sends a corrected file; staff close the old record with a note. To replace a result that was already imported, it needs a new result ID; the old one keeps a warning. Doctors see how many records are held and how many may be critical.
- "Glucose" from Labs B and C uses the fasting range, the only one supplied.
- The first accepted record sets a patient's name and birth date; later ones that differ are held.
- "Physically plausible" limits (`apps/api/src/lab/catalogue.ts`) are mine and need clinical sign-off.
- Only doctors read the audit log, as there is no administrator role. It stores record IDs, not patient details.
- A review cannot be undone.
- Before real use: HTTPS (`COOKIE_SECURE=true`), `SESSION_SECRET`, disk encryption, backups, managed users.
