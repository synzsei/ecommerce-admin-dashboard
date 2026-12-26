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
follow the link from there. Uploaded images go to the folder `.images`.

To run the setup script without questions, give it `STORE_NAME`, `OWNER_NAME`, `OWNER_EMAIL` and
`OWNER_PASSWORD` as environment variables.

## Settings

| Name                 | What it is                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | The Postgres database                                                                                           |
| `BETTER_AUTH_SECRET` | Signs session cookies and encrypts two-factor keys; at least 32 random characters. See below before changing it |
| `BETTER_AUTH_URL`    | The address the app is reached at, such as `http://localhost:3000`. Links in emails start with it               |
| `EMAIL_DELIVERY`     | `log` writes emails to the terminal, links included; `resend` sends them through [Resend](https://resend.com)   |
| `RESEND_API_KEY`     | Only for `resend`: a key that may send emails                                                                   |
| `EMAIL_FROM`         | Only for `resend`: the sender, at a domain verified with Resend                                                 |
| `IMAGE_STORAGE`      | `folder` keeps uploaded images on this computer; `blob` in [Vercel Blob](https://vercel.com/docs/vercel-blob)   |
| `IMAGE_FOLDER`       | Only for `folder`: which one                                                                                    |

Changing `BETTER_AUTH_SECRET` signs everyone out. Whoever has two-factor sign-in on can then no longer
sign in at all, because their key and backup codes were encrypted with the old one.

On Vercel, each of these is set separately for Production and for Preview, as described below. Vercel
itself provides `VERCEL_ENV`, `VERCEL_BRANCH_URL` and `VERCEL_URL`, which give a preview its address,
and the settings for its Blob store.

## Put it online

The live site runs on [Vercel](https://vercel.com), with its database in a [Neon](https://neon.com)
project of its own: Postgres 18 in Singapore, next to where `vercel.json` runs the app. Every push to `main` goes live, and every push to another branch gets a preview.
Both are built with the command in `vercel.json`, which applies the migrations first; if one fails,
nothing is released. The previous version keeps running on the migrated database until the new one is
ready, so a migration must not break it: remove a column only after a release that no longer uses it.

A migration older than the last one applied is skipped without an error. So if another branch's
migration went live first, delete yours and run `pnpm db:generate` again before merging. That cannot
bring back a migration written by hand, such as the one that makes the Activity Log permanent: keep
its SQL, and put it into a new one made with `pnpm db:generate --custom`.

| Setting              | Production                                 | Preview                                      |
| -------------------- | ------------------------------------------ | -------------------------------------------- |
| `DATABASE_URL`       | Pooled connection to Neon's default branch | Pooled connection to Neon's `preview` branch |
| `BETTER_AUTH_SECRET` | A secret of its own                        | Another secret                               |
| `BETTER_AUTH_URL`    | The live address                           | Leave out: previews use their own address    |
| `EMAIL_DELIVERY`     | `resend`                                   | `log`: emails appear in the runtime logs     |
| `RESEND_API_KEY`     | A key with sending access only             | Leave out                                    |
| `EMAIL_FROM`         | The sender                                 | Leave out                                    |
| `IMAGE_STORAGE`      | `blob`                                     | `blob`                                       |
| `IMAGE_FOLDER`       | Leave out                                  | Leave out                                    |

- **Never tick both environments for `DATABASE_URL`.** Previews would then migrate and change the live
  database.
- For images, create a Blob store with public access under the Vercel project's Storage tab, and
  connect it to both environments. They can share it: every image has a name of its own, and only the
  database that knows an image removes it. Until then, everything works but uploads.
- Neon's connection strings end in `sslmode=require`. Change that to `sslmode=verify-full`, which is
  what it means today, to avoid a warning in the logs.
- Make the `preview` branch while the project is still empty, so that it holds nothing from the live
  Store, and without an expiry date.
- All previews share the `preview` branch. If two of them bring different migrations and one stops
  working, empty that branch's database and set up its Store again.

Create the first Owner from your own computer, once for each database. Paste its connection string
when the command waits; it is not shown, and is forgotten afterwards.

```bash
(read -rs DATABASE_URL && export DATABASE_URL && pnpm store:setup)
```

To check that email works, invite someone from the live site's Staff page, at an address that no Staff
Member has yet.

Scheduled jobs may run at most once a day on Vercel's Hobby plan. There are none yet.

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
  business rules live here. Only setting up the Store, following an Invitation, signing in and
  resetting a forgotten password have no acting Staff Member. An operation throws `RefusedError` when
  a rule forbids the change, with a message that pages may show.
  Steps that several operations share, such as `add-staff-member.ts`, live there too; pages do not
  call them.
- `src/operations/activity.ts`: the Activity Log. Every operation by which a Staff Member changes the
  Store calls `recordActivity` in the transaction that makes the change; add a kind of entry there for
  each new kind of change. What people choose only for themselves, such as their own look, is not
  recorded. Entries can never be changed, and the database refuses to, so they refer to Staff
  Members and Customers by id: the name is looked up whenever the log is read. `recordActivity` also
  refuses a change by someone who lost their access or Role after their request began.
- `src/operations/permissions.ts`: what each Role may do, for the whole product. Operations ask for a
  permission, never for a Role, and the Roles page is drawn from the same list. Some permissions are
  for features still to come; use those when building them.
- `src/operations/store-settings.ts`: how the Store works, such as its tax rate and Sales Target.
  Every setting has a default in the database. Pages read the name, logo, currency and time zone,
  which everyone may see, with `getStore`.
- `src/operations/money.ts` and `time-zone.ts`: amounts are whole cents everywhere, read from a form
  with `amountInput` and shown with `formatMoney`. Moments are shown with `formatMoment`. Both need
  the Store's own currency or time zone, so never format either in another way.
- `src/operations/list-view.ts`: what the lists in tables have in common. An operation behind one takes
  its search, filters, sorting and page as input, and returns one page of 25 rows. Begin its input with
  `listViewShape`, as `categories.ts` does, or for one that cannot be searched, with the rest of its parts.
- `src/operations/products.ts`: Products. Every Product has at least one Variant, which has the SKU and
  prices. One without Options has exactly one, which pages about Products never mention;
  the Inventory lists it under the Product's name. What has been ordered cannot be deleted.
- `src/operations/variants.ts`: Options, and the Variants they make. `changeOptions` takes all Options of
  a Product as they should be; `planVariants` in `combinations.ts` decides which Variants stay, go and
  are added, and the page uses it too, to say so beforehand. A Variant can be off sale while its Product
  is Active, so whatever sells one has to check both, as `isSellable` in `findStock` does.
  `change-products.ts` holds what these operations share with those on Products.
- `src/operations/inventory.ts`: stock, which is only ever the sum of a Variant's Stock Movements
  ([ADR 0003](docs/adr/0003-stock-as-movements.md)). Whatever changes it locks the Variant first, so that
  it cannot fall below zero, and adds a movement. The database refuses to change or delete one, except
  along with a Variant that was never ordered. One caused by an Order says which. `getProduct` leaves stock out, because Support may not
  see it; `getProductStock` has it.
- `src/operations/orders.ts`: Orders. `createOrder` is the only way to create one, wherever it comes from
  ([ADR 0004](docs/adr/0004-record-payments-not-process-them.md)). It locks the Variants with `lockToOrder`, always in
  the same order, so that two Orders for the last one in stock cannot both have it. An Order keeps its tax rate,
  tax and shipping fee, and its Order Lines their name, SKU and price, so read them from there
  and never from the Product or the settings. `addUpOrder` in `order-totals.ts` works out what it comes
  to, and the page uses it too, to show that beforehand, with the tax rate, fee and currency from
  `getOrderTerms`. Whatever may try again after a lost answer sends the same `draftId` each time, so that
  the Order is placed only once.
- `src/operations/order-changes.ts`: what can change about an Order once it is placed: its payment, how far it
  is, its carrier and tracking number, its internal notes, and until it is shipped, its address. Payment Status and
  Fulfillment Status never depend on each other. Each change locks the Order first. `paidAt` is when a payment was
  recorded, from which sales count. The page of an Order shows what happened to it with `listOrderActivity`, which
  finds the entries of the Activity Log that have its `number`, so give every new kind about an Order one.
- `src/operations/store-days.ts`: filters by day, which begin and end with the day in the Store's time zone.
- `src/operations/product-images.ts`: the images of a Product, at most eight, of which the first is the
  main one. A Variant without an image of its own shows that; its `image` in `getProduct` is always the
  one to show. An operation that makes images go away passes their addresses to the `removeFiles` that
  `changeProducts` gives it, which removes the files once everything else has worked.
- `src/operations/customers.ts`: Customers. They have nothing to do with signing in or with Staff
  Members, even with the same email address. One whose email address is taken is refused with
  `EmailTakenError`, which says by whom, and the page then links to them. The Activity Log only
  records which detail of a Customer changed, so that nothing of them stays there once they are
  Anonymized.
- `src/app`: pages. They find out who is acting and call operations. Those in `(shell)` share the icon
  rail, which is a bottom bar on phones. A page that needs a permission says so in `rail.tsx`, which
  hides it from everyone else, and shows them `NotAllowed` if they open it directly. On phones, pages
  that do not fit into the bar are in its menu.
  A Server Action whose change may be refused makes it through `attempt`, which turns the refusal
  into words for the form, or through `makeChange`, which also finds out who is acting and refreshes
  the page. A form that changes several fields of something is an `EditForm`, which sends only what was
  edited. `src/app/create-form.tsx` is the form for creating something that has a page of its
  own, which it then opens.
- `src/app/list-view.ts` and `src/components/data-table.tsx`: the table for lists that grow,
  unlike those on the Staff page. The Activity Log came before it, and has its own filters and pages. `readListView`
  reads the view from the page's link and writes the links to other views; `DataTable` draws the rest,
  including the cards on phones and the loading, empty and nothing-found states. For changes to a row,
  put a `ChangeArea` around the table, which says how they went even when the row is gone. What can be
  done to several rows at once goes into `bulkActions`, as in `products/archive-form.tsx`, with the
  parts in `src/app/select-rows.tsx`. A short list without search or pages uses `Table` alone. One with too many
  columns for a tablet is `isWide`; a filter by day has `isDay`; classes that depend on whether rows are cards start with `as-table:`.
- `src/app/(shell)/orders/new`: the page for creating an Order. Its link holds the Customer and what is
  searched for, which the server looks up; the Order Lines, address and fee stay in the page until the
  Order is placed, so searching or creating a Customer never loses them.
- `src/components`: the building blocks of every page, such as cards, tab pills, buttons and menus.
  Signed in, open `/building-blocks` to see them all; add new ones there, because the accessibility
  tests check that page in every Theme Preset, in light and dark.
  They are written by hand in the manner of shadcn/ui, on Radix and with its names for colors.
- `src/app/globals.css`: the only place that sets colors and corner sizes. Tailwind's own, such as
  `bg-stone-100` and `rounded-lg`, are switched off, and ESLint refuses one-off values. The server
  puts the Staff Member's Theme Preset, Corner Radius and mode on the `html` element, and everything
  follows from there.
- `src/server`: the database, email, image storage, sign-in
  ([Better Auth](docs/adr/0001-self-hosted-better-auth.md)) and the real dependencies that operations run with.
- `src/operations/set-password.ts`: what every change to how someone signs in shares. An operation that
  asks for the current password makes its change through `requirePassword`, which also limits wrong
  guesses, because Better Auth's own limit covers only signing in.
- `src/operations/two-factor.ts`: turning two-factor sign-in on and off. Better Auth's plugin only asks
  for the codes and limits wrong ones, so what this stores is in the plugin's format.
- `src/operations/image-input.ts`: which images may be uploaded, for whatever they are of. An operation
  passes the file's content through `readImage`, then saves it with `replaceImage`, which also removes
  the one before. `src/app/image-form.tsx` is the form for it. One that keeps several uses `keepImage`
  instead, as `product-images.ts` does.
- `src/app/api/auth`: the one HTTP endpoint, besides `src/app/images`, which only serves images kept in
  a folder. Signing in, codes included, and out goes through Better Auth here, rather
  than through Server Actions, so that its limit on repeated attempts applies. Anything else Better
  Auth could serve is refused.
- `tests/operations`: nearly all tests. Each gets an empty database, and stand-ins for email, image
  storage and the clock.
- `tests/browser`: only what operation tests cannot see. They share one Store; a test that changes
  something about a Staff Member adds its own with `addStaff`. Once there is an Order, that Store's
  currency is locked, and its tax rate is what the totals are checked with, so no test changes either.

After changing `src/server/db/schema.ts`, run `pnpm db:generate` to write a migration to `drizzle/`,
and `pnpm db:migrate` to apply it.
