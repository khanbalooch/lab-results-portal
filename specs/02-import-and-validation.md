# 02 Import and validation

**Story.** As Lab Staff, I want to upload a file from any lab and have doubtful records held with a reason, so nothing unsafe reaches a doctor and nothing disappears.

## Requirements
1. WHEN a file is uploaded THE SYSTEM SHALL recognise the lab from the file's structure, not from its name.
2. IF the file is not a recognised, readable file THEN THE SYSTEM SHALL reject the whole file with a reason and store nothing from it.
3. THE SYSTEM SHALL store accepted records in one format: 10-digit NHS number, `Given Family` name, ISO dates, one test code, the unit in `reference_ranges.json`. The original value and unit are kept.
4. IF a record fails any check THEN THE SYSTEM SHALL hold it with **every** reason and the untouched original record.
5. THE SYSTEM SHALL guarantee `records in file = imported + held`, inside one transaction.
6. IF the same file is uploaded twice THEN THE SYSTEM SHALL refuse the second upload.
7. Lab Staff SHALL be able to close a held record with a note. Values cannot be edited: a correction comes from the lab as a new file.
8. IF a held record might be critical THEN THE SYSTEM SHALL show it first.

## Checks
| Check | Why |
|---|---|
| Wrong number of columns | An unquoted comma shifts every later value |
| A field that spans lines | A stray quote joined two patients' rows |
| Missing record ID | Duplicates could not be detected |
| NHS number missing, or fails the Modulus 11 check digit, or is a placeholder | Could attach to the wrong patient |
| Name or date of birth differs from the same NHS number on record | Could be another patient |
| Impossible date, future date, collected before birth | Date cannot be trusted |
| Unknown test; code and name disagree | No reference range |
| Missing, unknown or unconvertible unit | Never guess a unit |
| No numeric result (`PENDING`, `HAEMOLYSED`, empty), negative | Nothing to flag |
| Outside a wide physiologically possible range | Usually a mislabelled unit |
| Same ID, same content | One copy is imported, the other held as a duplicate |
| Same ID, different content | Neither is imported. If one is already imported it keeps a permanent warning |
