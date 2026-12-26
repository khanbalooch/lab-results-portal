# 03 Flags

**Story.** As a doctor, I want each result marked normal, abnormal or critical by one rule, so I do not depend on each lab's own flag.

## Requirements
1. THE SYSTEM SHALL apply `reference_ranges.json` exactly: normal limits inclusive, critical limits inclusive, `null` means no limit.
2. THE SYSTEM SHALL flag the value **after** conversion to the reference unit.
3. WHEN a result is a limit such as `<0.1` or `>300` THE SYSTEM SHALL flag it only if every value it could be has the same flag, otherwise hold it.
4. THE SYSTEM SHALL ignore the lab's flag for the decision, but show when it disagrees.
5. THE SYSTEM SHALL refuse to start if the ranges file is malformed or its units do not match the conversion table.
