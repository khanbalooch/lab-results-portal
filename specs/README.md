# Specs

Each spec is built, verified by its end-to-end test (`e2e/NN-*.spec.ts`), then committed.

| Spec | Brief item | Proof |
|---|---|---|
| [01 Login and roles](01-login-and-roles.md) | 1 | `e2e/01-login.spec.ts` |
| [02 Import and validation](02-import-and-validation.md) | 2, 3 | `e2e/02-import.spec.ts`, unit tests |
| [03 Flags](03-flags.md) | 4 | `e2e/03-flags.spec.ts`, unit tests |
| [04 Doctor review](04-doctor-review.md) | 5 | `e2e/04-doctor.spec.ts` |
| [05 Audit log and patient search](05-audit-and-search.md) | 6 | `e2e/05-audit-search.spec.ts` |

Principle for every decision: **a wrong or misattributed result is worse than a held one, and a held one must be visible.**
