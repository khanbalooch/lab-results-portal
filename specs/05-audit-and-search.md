# 05 Audit log and patient search

**Story.** As the clinic, I want to know who viewed or changed what and when, and to find a patient quickly.

## Requirements
1. THE SYSTEM SHALL log sign-ins (and failures), sign-outs, refused access, imports, rejected files, list views, result views, reviews, held-record views and closures.
2. A change and its audit entry SHALL be saved in one transaction. A view is logged before data is returned.
3. The database SHALL refuse updates and deletes on the audit log.
4. Audit entries SHALL hold record IDs, not names, NHS numbers, values or search text.
5. Doctors SHALL be able to search by name (accents and case ignored) or NHS number (spaces ignored).
6. Search text SHALL be sent in a request body, never in a URL, because URLs end up in logs and history.
