# 04 Doctor review

**Story.** As a doctor, I want the most urgent unreviewed results first and a record of who reviewed each, so none is missed.

## Requirements
1. THE SYSTEM SHALL list results unreviewed first, then critical, abnormal, normal, then newest.
2. Doctors SHALL be able to filter by flag and by reviewed state.
3. WHEN a doctor marks a result as reviewed THE SYSTEM SHALL store who and when, from the session and server clock.
4. IF it is already reviewed THEN THE SYSTEM SHALL refuse and keep the first review.
5. THE SYSTEM SHALL warn on a result whose patient has conflicting identity details, a conflicting version, or other records held. A conflict warning stays after Lab Staff close the held record.
6. THE SYSTEM SHALL tell doctors how many records are held and how many might be critical.
