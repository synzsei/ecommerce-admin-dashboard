# E-Commerce Admin Dashboard

The back office of a single online store: where its staff manage what it sells, who buys it, and how it performs.

## Language

### People

**Store**:
The one business this dashboard runs. There is exactly one per installation.
_Avoid_: Shop, tenant, organization, workspace

**Staff Member**:
A person who signs in to the dashboard to work on the **Store**.
_Avoid_: User, account, admin user, employee

**Role**:
The fixed set of permissions a **Staff Member** holds: Owner, Admin, Manager or Support. Every Staff Member has exactly one, and the **Store** always has at least one Owner.
_Avoid_: Group, access level, position

**Customer**:
A person who buys from the **Store**. A Customer never signs in to the dashboard, and a **Staff Member** who buys something has a separate, unlinked Customer record. Every Customer has a name and an email address or phone number.
_Avoid_: User, account, client, buyer

### Catalog

**Product**:
Something the **Store** sells, as a shopper would recognise it. It is made up of one or more **Variants**.
_Avoid_: Item, listing

**Product Status**:
Whether a **Product** is being prepared (Draft), on sale (Active) or withdrawn (Archived). A Product that has ever been ordered can be archived but never deleted.
_Avoid_: Visibility, published, deleted

**Variant**:
The specific, purchasable form of a **Product**, such as "T-shirt, medium, blue". SKU, price and stock belong to the Variant, never to the Product.
_Avoid_: SKU (that is only the Variant's code), option, item

**Stock Movement**:
A single recorded change to a **Variant**'s stock, with its quantity, reason and cause. A Variant's stock is the sum of its Stock Movements.
_Avoid_: Stock edit, inventory transaction, adjustment (that is only one kind of movement)

**Review**:
A **Customer**'s star rating of a **Product** they have ordered, with optional text. There is at most one per Customer per Product.
_Avoid_: Rating (that is only the star value), comment, feedback, testimonial

**Review Status**:
Whether a **Review** is awaiting moderation (Pending), accepted (Published) or refused (Rejected). Only Published Reviews count towards a **Product**'s average rating.
_Avoid_: Approved, hidden, spam

**Review Reply**:
The **Store**'s single public answer to a **Review**.
_Avoid_: Comment, response

### Sales

**Order**:
A **Customer**'s purchase of one or more **Variants** from the **Store**. Every Order has a Customer.
_Avoid_: Sale, purchase, transaction

**Order Line**:
One **Variant** and its quantity within an **Order**, keeping the name, SKU and price as they were when the Order was placed.
_Avoid_: Line item, order item

**Payment Status**:
How much of an **Order**'s money the **Store** holds: Unpaid, Paid, Partially Refunded or Refunded. It is independent of **Fulfillment Status**.
_Avoid_: Order status, status (unqualified)

**Fulfillment Status**:
How far an **Order** has travelled to its **Customer**: Unfulfilled, Shipped or Delivered. An Order ships as a whole.
_Avoid_: Order status, shipping status, delivery status

**Cancelled**:
The final mark on an **Order** that was called off before it shipped. It is separate from both **Payment Status** and **Fulfillment Status**.
_Avoid_: Voided, deleted, refunded

**Discount**:
A rule that lowers what a **Customer** pays for an **Order**. It applies automatically while active, unless it has a **Coupon Code**.
_Avoid_: Coupon, promotion, voucher, offer

**Coupon Code**:
The text that must be entered for a particular **Discount** to apply.
_Avoid_: Coupon, promo code, voucher

### Appearance

**Theme Preset**:
A named, curated color scheme for the dashboard that has both a light and a dark form. Each **Staff Member** chooses their own; the **Store** has a default for new staff.
_Avoid_: Theme (ambiguous with light/dark mode), skin, palette
