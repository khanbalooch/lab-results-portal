# 01 Login and roles

**Story.** As the clinic, I want each person to sign in and reach only their own tasks, so patient data is seen only by those who need it.

## Requirements
1. WHEN valid credentials are submitted THE SYSTEM SHALL start a server-side session and open the home page for that role.
2. IF credentials are wrong THEN THE SYSTEM SHALL show one generic message, whether or not the user exists.
3. THE SYSTEM SHALL refuse (401) every API route except login without a session.
4. THE SYSTEM SHALL refuse (403) a route belonging to the other role, on the server, not only in the menu. A route with no declared role is refused.
5. WHEN the user signs out THE SYSTEM SHALL destroy the session, so an old cookie stops working.
6. THE SYSTEM SHALL limit login attempts per username and per client address.

## Design
- Passwords hashed with Argon2id. Sessions in SQLite; the cookie is `HttpOnly`, `SameSite=Strict`, 30-minute idle timeout.
- The session ID changes at login. The user and role are read from the database on every request.
- Next.js proxies `/api/*` to NestJS, so the browser sees one origin. State-changing requests from another `Origin` are refused.

| Task | Doctor | Lab Staff |
|---|---|---|
| View, search and review results | yes | no |
| Read the audit log | yes | no |
| Import files, view import history | no | yes |
| Work the review list | no (sees only a count of held records) | yes |
