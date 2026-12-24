# E-Commerce Admin Dashboard

The back office of a single online store: where its staff manage what it sells, who buys it, and
how it performs. Terms such as **Store**, **Staff Member** and **Owner** are defined in
[GLOSSARY.md](GLOSSARY.md), and the main decisions are in [docs/adr](docs/adr).

## Run it locally

You need Node.js 22.12 or later, [pnpm](https://pnpm.io) and Docker.

1. Install the packages and create your settings file:

   ```bash
   pnpm install
   cp .env.example .env
   ```

2. In `.env`, set `BETTER_AUTH_SECRET` to the output of:

   ```bash
   openssl rand -base64 32
   ```

3. Start Postgres:

   ```bash
   pnpm db:up
   ```

4. Create the tables, the Store and its first Owner. The script asks for the names, email and
   password. Running it again changes nothing.

   ```bash
   pnpm store:setup
   ```

5. Start the app, then sign in at <http://localhost:3000>:

   ```bash
   pnpm dev
   ```

There is no sign-up page: the setup script creates the first Owner, and everyone else needs an
Invitation from the Staff page. Locally, emails are written to the terminal that runs `pnpm dev`, so
follow the link from there.

To run the setup script without questions, give it `STORE_NAME`, `OWNER_NAME`, `OWNER_EMAIL` and
`OWNER_PASSWORD` as environment variables.

## Settings

| Name                 | What it is                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | The Postgres database                                                                                         |
| `BETTER_AUTH_SECRET` | Signs session cookies; at least 32 random characters                                                          |
| `BETTER_AUTH_URL`    | The address the app is reached at, such as `http://localhost:3000`. Links in emails start with it             |
| `EMAIL_DELIVERY`     | `log` writes emails to the terminal, links included; `resend` sends them through [Resend](https://resend.com) |
| `RESEND_API_KEY`     | Only for `resend`: a key that may send emails                                                                 |
| `EMAIL_FROM`         | Only for `resend`: the sender, at a domain verified with Resend                                               |

## Tests and checks

Both kinds of test need Postgres running (`pnpm db:up`). They create databases of their own and
drop them afterwards, so your local Store is never touched. To use another Postgres 18 server, set
`TEST_DATABASE_URL` to a connection that may create databases.

| Command                | What it does                                               |
| ---------------------- | ---------------------------------------------------------- |
| `pnpm test:operations` | Tests store operations against Postgres, without a browser |
| `pnpm test:browser`    | Builds the app and tests it in Chromium                    |
| `pnpm lint`            | Runs ESLint                                                |
| `pnpm typecheck`       | Checks types                                               |
| `pnpm format`          | Formats the code; `pnpm format:check` only checks          |

The browser tests need Chromium once:

```bash
pnpm exec playwright install chromium
```

All of these run on every push ([checks.yml](.github/workflows/checks.yml)).

## How it is put together

- `src/operations`: **store operations**, the plain functions that every read and change of the
  Store goes through. Each takes its dependencies, the acting Staff Member and its input. All
  business rules live here. Only setting up the Store and following an Invitation have no acting
  Staff Member. An operation throws `RefusedError` when a rule forbids the change, with a message
  that pages may show.
  Steps that several operations share, such as `add-staff-member.ts`, live there too; pages do not
  call them.
- `src/operations/permissions.ts`: what each Role may do, for the whole product. Operations ask for a
  permission, never for a Role, and the Roles page is drawn from the same list. Some permissions are
  for features still to come; use those when building them.
- `src/app`: pages. They find out who is acting and call operations. Those in `(shell)` share the icon
  rail, which is a bottom bar on phones. A page that needs a permission says so in `rail.tsx`, which
  hides it from everyone else, and shows them `NotAllowed` if they open it directly.
  A Server Action whose change may be refused makes it through `attempt`, which turns the refusal
  into words for the form.
- `src/components`: the building blocks of every page, such as cards, tab pills, buttons and menus.
  Signed in, open `/building-blocks` to see them all; add new ones there, because the accessibility
  tests check that page in every Theme Preset, in light and dark.
  They are written by hand in the manner of shadcn/ui, on Radix and with its names for colors.
- `src/app/globals.css`: the only place that sets colors and corner sizes. Tailwind's own, such as
  `bg-stone-100` and `rounded-lg`, are switched off, and ESLint refuses one-off values. The server
  puts the Staff Member's Theme Preset, Corner Radius and mode on the `html` element, and everything
  follows from there.
- `src/server`: the database, email, sign-in ([Better Auth](docs/adr/0001-self-hosted-better-auth.md))
  and the real dependencies that operations run with.
- `src/app/api/auth`: the one HTTP endpoint. Signing in and out goes through Better Auth here, rather
  than through Server Actions, so that its limit on repeated attempts applies. Anything else Better
  Auth could serve is refused.
- `tests/operations`: nearly all tests. Each gets an empty database, and stand-ins for email, image
  storage and the clock.
- `tests/browser`: only what operation tests cannot see. They share one Store; a test that changes
  something about a Staff Member adds its own with `addStaff`.

After changing `src/server/db/schema.ts`, run `pnpm db:generate` to write a migration to `drizzle/`,
and `pnpm db:migrate` to apply it.
