# Self-hosted Better Auth instead of Neon's managed Better Auth

Neon offers Better Auth as a managed service, but we run Better Auth inside the Next.js app and store its tables in our Neon Postgres database. Role-based access and activity logging are core features here and benefit from custom permissions and auth hooks, while the managed service supports only a subset of plugins and, as of December 2026, lists Admin plugin customization and MFA as "coming soon".

## Consequences

We own the auth table migrations, Better Auth upgrades, email delivery, and the per-environment secret and base URL.
