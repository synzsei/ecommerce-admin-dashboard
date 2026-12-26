import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Activity } from "../../operations/activity";
import { cornerRadii, initialAppearance, modes, themePresets } from "../../operations/appearance";
import type { Currency } from "../../operations/money";
import { movementReasons } from "../../operations/movement-reasons";
import { fulfillmentStatuses, paymentStatuses } from "../../operations/order-status";
import { productStatuses } from "../../operations/product-status";
import { roles } from "../../operations/roles";

const moment = () => timestamp({ withTimezone: true });

/** An amount of money in whole cents. An integer would end at 21 million. */
const cents = () => bigint({ mode: "number" });

export const themePreset = pgEnum("theme_preset", themePresets);
export const cornerRadius = pgEnum("corner_radius", cornerRadii);
export const mode = pgEnum("mode", modes);

/** The one Store of this installation. The check makes a second row impossible (ADR 0002). */
export const store = pgTable(
  "store",
  {
    id: integer().primaryKey().default(1),
    name: text().notNull(),
    /** The address of an image, as image storage gave it. */
    logo: text(),
    email: text(),
    phone: text(),
    address: text(),
    currency: text().$type<Currency>().notNull().default("USD"),
    /** Such as Europe/Berlin. */
    timeZone: text().notNull().default("UTC"),
    /** In thousandths of a percent, so 8250 is 8.25%. */
    taxRate: integer().notNull().default(0),
    shippingFee: cents().notNull().default(0),
    /** For every Variant without a threshold of its own. */
    lowStockThreshold: integer().notNull().default(5),
    /** For each calendar month. */
    salesTarget: cents().notNull().default(10_000_00),
    defaultThemePreset: themePreset().notNull().default(initialAppearance.preset),
    defaultCornerRadius: cornerRadius().notNull().default(initialAppearance.radius),
    createdAt: moment().notNull(),
  },
  (table) => [check("store_is_the_only_one", sql`${table.id} = 1`)],
);

export const role = pgEnum("role", roles);

/*
 * The next five tables belong to Better Auth (ADR 0001), which calls a Staff Member a "user".
 * Property names must match Better Auth's field names.
 */

export const staffMember = pgTable("staff_member", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: role().notNull(),
  // Without defaults here, because the Store has its own for new Staff Members.
  themePreset: themePreset().notNull(),
  cornerRadius: cornerRadius().notNull(),
  mode: mode().notNull().default(initialAppearance.mode),
  twoFactorEnabled: boolean().notNull().default(false),
  /** Since when they are Deactivated. Empty for everyone who may sign in. */
  deactivatedAt: moment(),
  createdAt: moment().notNull(),
  updatedAt: moment().notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text("staff_member_id")
      .notNull()
      .references(() => staffMember.id, { onDelete: "cascade" }),
    expiresAt: moment().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: moment().notNull(),
    updatedAt: moment().notNull(),
  },
  (table) => [index().on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    userId: text("staff_member_id")
      .notNull()
      .references(() => staffMember.id, { onDelete: "cascade" }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: moment(),
    refreshTokenExpiresAt: moment(),
    scope: text(),
    password: text(),
    createdAt: moment().notNull(),
    updatedAt: moment().notNull(),
  },
  (table) => [index().on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: moment().notNull(),
    createdAt: moment().notNull(),
    updatedAt: moment().notNull(),
  },
  (table) => [index().on(table.identifier)],
);

/** How a Staff Member who turned on two-factor sign-in proves it is them. Everyone else has no row. */
export const twoFactor = pgTable("two_factor", {
  id: text().primaryKey(),
  userId: text("staff_member_id")
    .notNull()
    .unique()
    .references(() => staffMember.id, { onDelete: "cascade" }),
  /** Both encrypted, because whoever reads this table could otherwise make codes. */
  secret: text().notNull(),
  backupCodes: text().notNull(),
  verified: boolean().notNull().default(true),
  failedVerificationCount: integer().notNull().default(0),
  lockedUntil: moment(),
});

/**
 * How often in a row someone signed in as this Staff Member entered a wrong current password, and
 * when they last did. Goes once they enter the right one.
 */
export const wrongPassword = pgTable("wrong_password", {
  staffMemberId: text()
    .primaryKey()
    .references(() => staffMember.id, { onDelete: "cascade" }),
  count: integer().notNull(),
  lastAt: moment().notNull(),
});

/** An Invitation is pending until it is accepted, revoked or past its expiry. */
export const invitation = pgTable(
  "invitation",
  {
    id: text().primaryKey(),
    email: text().notNull(),
    role: role().notNull(),
    /** Only the emailed link holds the token itself, so reading this table lets nobody in. */
    tokenHash: text().notNull().unique("invitation_token_hash_unique"),
    invitedBy: text()
      .notNull()
      .references(() => staffMember.id),
    sentAt: moment().notNull(),
    expiresAt: moment().notNull(),
    acceptedAt: moment(),
    revokedAt: moment(),
  },
  (table) => [
    // Also holds for two people inviting the same address at the same moment.
    uniqueIndex("invitation_one_per_email")
      .on(table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
  ],
);

/** A link with which a Staff Member can choose a new password. All of theirs go once they have one. */
export const passwordReset = pgTable(
  "password_reset",
  {
    /** Only the emailed link holds the token itself, as with Invitations. */
    tokenHash: text().primaryKey(),
    staffMemberId: text()
      .notNull()
      .references(() => staffMember.id, { onDelete: "cascade" }),
    sentAt: moment().notNull(),
    expiresAt: moment().notNull(),
  },
  (table) => [index().on(table.staffMemberId)],
);

export const category = pgTable(
  "category",
  {
    id: text().primaryKey(),
    name: text().notNull(),
  },
  // Also holds for two people adding the same name at the same moment.
  (table) => [uniqueIndex("category_name_unique").on(sql`lower(${table.name})`)],
);

export const productStatus = pgEnum("product_status", productStatuses);

export const product = pgTable(
  "product",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    description: text().notNull().default(""),
    status: productStatus().notNull().default("draft"),
    categoryId: text()
      .notNull()
      .references(() => category.id),
  },
  (table) => [index().on(table.categoryId)],
);

/** An image of a Product. The one with the lowest position is its main image. */
export const productImage = pgTable(
  "product_image",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    url: text().notNull(),
    /** For whoever cannot see it. */
    description: text().notNull().default(""),
    position: integer().notNull(),
  },
  (table) => [index().on(table.productId, table.position)],
);

/** A way in which the Variants of a Product differ. Its place among the others starts at 0. */
export const productOption = pgTable(
  "product_option",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: integer().notNull(),
  },
  (table) => [index().on(table.productId)],
);

export const optionValue = pgTable(
  "option_value",
  {
    id: text().primaryKey(),
    optionId: text()
      .notNull()
      .references(() => productOption.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: integer().notNull(),
  },
  // Only so that variant_value can refer to both.
  (table) => [unique("option_value_of_option").on(table.optionId, table.id)],
);

/** What can be bought of a Product. Every Product has at least one, and without Options only one. */
export const variant = pgTable(
  "variant",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    sku: text().notNull(),
    price: cents().notNull(),
    /** What it cost before, or would elsewhere. */
    compareAtPrice: cents(),
    /** Whether it is sold while its Product is Active. Always, for a Product without Options. */
    isOnSale: boolean().notNull().default(true),
    /** One of its Product's images. Without one, it shows the main one. */
    imageId: text().references(() => productImage.id, { onDelete: "set null" }),
    /** Without one, the Store's applies. */
    lowStockThreshold: integer(),
  },
  (table) => [
    index().on(table.productId),
    index().on(table.imageId),
    // Also holds for two people using the same SKU at the same moment.
    uniqueIndex("variant_sku_unique").on(sql`lower(${table.sku})`),
    check("variant_compare_at_price_is_higher", sql`${table.compareAtPrice} > ${table.price}`),
  ],
);

/** The one value that a Variant has for each Option of its Product. */
export const variantValue = pgTable(
  "variant_value",
  {
    variantId: text()
      .notNull()
      .references(() => variant.id, { onDelete: "cascade" }),
    optionId: text().notNull(),
    valueId: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.optionId] }),
    foreignKey({
      name: "variant_value_is_of_option",
      columns: [table.optionId, table.valueId],
      foreignColumns: [optionValue.optionId, optionValue.id],
    }).onDelete("cascade"),
    index().on(table.optionId, table.valueId),
  ],
);

/** Who buys from the Store. Never signs in, so nothing here leads to a Staff Member. */
export const customer = pgTable(
  "customer",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    /** In lowercase. */
    email: text(),
    phone: text(),
    address: text(),
  },
  (table) => [
    // Also holds for two people adding the same Customer at the same moment.
    uniqueIndex("customer_email_unique").on(table.email),
    check("customer_can_be_reached", sql`${table.email} is not null or ${table.phone} is not null`),
  ],
);

export const paymentStatus = pgEnum("payment_status", paymentStatuses);
export const fulfillmentStatus = pgEnum("fulfillment_status", fulfillmentStatuses);

/** Keeps what it was worked out with, so that later changes to Store Settings leave it alone. */
export const order = pgTable(
  "order",
  {
    /** Goes up by itself, and one that was given out is never given out again. */
    number: integer().primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
    customerId: text()
      .notNull()
      .references(() => customer.id),
    placedAt: moment().notNull(),
    /** Who created it. */
    staffMemberId: text()
      .notNull()
      .references(() => staffMember.id),
    /** Where it goes, which is not always where the Customer lives. */
    address: text(),
    paymentStatus: paymentStatus().notNull().default("unpaid"),
    /** When its payment was recorded, from which it counts towards Gross Sales. Stays after a Refund. */
    paidAt: moment(),
    fulfillmentStatus: fulfillmentStatus().notNull().default("unfulfilled"),
    /** Who delivers it, and what they call it. Known at the earliest once it is shipped. */
    carrier: text(),
    trackingNumber: text(),
    /** For Staff Members only. */
    notes: text(),
    /** In thousandths of a percent, as in the Store. */
    taxRate: integer().notNull(),
    tax: cents().notNull(),
    shippingFee: cents().notNull(),
    /** Which draft it was placed from, if that has an id, so that it is only placed once. */
    draftId: text().unique(),
  },
  (table) => [
    index().on(table.customerId),
    index().on(table.placedAt),
    check(
      "order_has_its_day_of_payment",
      sql`(${table.paymentStatus} = 'unpaid') = (${table.paidAt} is null)`,
    ),
  ],
);

/** What was ordered of a Variant, which is why that can never be deleted. */
export const orderLine = pgTable(
  "order_line",
  {
    id: text().primaryKey(),
    orderNumber: integer()
      .notNull()
      .references(() => order.number),
    /** Its place among the others, from 0. */
    position: integer().notNull(),
    variantId: text()
      .notNull()
      .references(() => variant.id),
    /** As they were when the Order was placed. The name is in full, such as "T-shirt, M, Blue". */
    name: text().notNull(),
    sku: text().notNull(),
    price: cents().notNull(),
    quantity: integer().notNull(),
  },
  (table) => [
    index().on(table.variantId),
    unique("order_line_one_per_variant").on(table.orderNumber, table.variantId),
    check("order_line_orders_something", sql`${table.quantity} > 0`),
  ],
);

export const movementReason = pgEnum("movement_reason", movementReasons);

/**
 * The Stock Movements, of which the sum is a Variant's stock (ADR 0003). A trigger, which only its
 * migration shows, makes the database refuse to change one, or to delete it before its Variant.
 */
export const stockMovement = pgTable(
  "stock_movement",
  {
    /** Those of one Variant are in the order they were made. */
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    variantId: text()
      .notNull()
      .references(() => variant.id, { onDelete: "cascade" }),
    /** How many came in, or below 0, how many went. */
    quantity: integer().notNull(),
    reason: movementReason().notNull(),
    at: moment().notNull(),
    /** The cause: who recorded it, and the Order that it was for, if any. */
    staffMemberId: text()
      .notNull()
      .references(() => staffMember.id),
    orderNumber: integer().references(() => order.number),
  },
  (table) => [
    index().on(table.variantId, table.id),
    check("stock_movement_moves_something", sql`${table.quantity} <> 0`),
    check(
      "stock_movement_has_its_order",
      sql`(${table.reason} in ('order', 'cancellation')) = (${table.orderNumber} is not null)`,
    ),
  ],
);

/**
 * The Activity Log. A trigger, which only its migration shows, makes the database refuse to change
 * or delete a row.
 */
export const activity = pgTable(
  "activity",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    at: moment().notNull(),
    staffMemberId: text()
      .notNull()
      .references(() => staffMember.id),
    what: jsonb().$type<Activity>().notNull(),
  },
  (table) => [
    index().on(table.at),
    // For what happened to one Order.
    index("activity_order_number_index").on(sql`(${table.what} ->> 'number')`),
  ],
);
