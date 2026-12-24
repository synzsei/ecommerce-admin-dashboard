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

**Invitation**:
An emailed, time-limited offer to become a **Staff Member** with a given **Role**. It is the only way to join.
_Avoid_: Sign-up, registration

**Deactivated**:
Describes a **Staff Member** who can no longer sign in but whose past actions still carry their name. Staff Members are never deleted.
_Avoid_: Deleted, banned, suspended, disabled

**Customer**:
A person who buys from the **Store**. A Customer never signs in to the dashboard, and a **Staff Member** who buys something has a separate, unlinked Customer record. Every Customer has a name and an email address or phone number.
_Avoid_: User, account, client, buyer

**Anonymized**:
Describes a **Customer** whose name, contact details and addresses have been permanently erased, including from past **Orders**, while the Orders themselves remain.
_Avoid_: Deleted, archived, redacted

### Catalog

**Product**:
Something the **Store** sells, as a shopper would recognise it. It is made up of one or more **Variants**.
_Avoid_: Item, listing

**Product Status**:
Whether a **Product** is being prepared (Draft), on sale (Active) or withdrawn (Archived). A Product that has ever been ordered can be archived but never deleted.
_Avoid_: Visibility, published, deleted

**Category**:
The single group a **Product** belongs to. Categories form one flat list.
_Avoid_: Collection, tag, department, type

**Variant**:
The specific, purchasable form of a **Product**, such as "T-shirt, medium, blue". SKU, price and stock belong to the Variant, never to the Product. A Variant is sold only while its Product is Active, and can be taken off sale by itself, and one that has ever been ordered can only be taken off sale, never deleted.
_Avoid_: SKU (that is only the Variant's code), item

**Option**:
A way in which a **Product**'s **Variants** differ, such as size or color. Each Variant has one value for every Option of its Product.
_Avoid_: Attribute, property, variant

**Stock Movement**:
A single recorded change to a **Variant**'s stock, with its quantity, reason and cause. A Variant's stock is the sum of its Stock Movements.
_Avoid_: Stock edit, inventory transaction, adjustment (that is only one kind of movement)

**Low Stock**:
Describes a **Variant** whose stock is at or below its threshold.
_Avoid_: Running out, critical stock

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
The final mark on an **Order** that was called off before it shipped. It is separate from both **Payment Status** and **Fulfillment Status**; a paid Order that is Cancelled is also refunded in full.
_Avoid_: Voided, deleted, refunded

**Refund**:
A record that the **Store** returned some or all of an **Order**'s money, for chosen quantities of its **Order Lines** and optionally its shipping. Whether the goods go back into stock is decided separately.
_Avoid_: Return (that is the goods, not the money), chargeback, reversal

**Discount**:
A rule that lowers what a **Customer** pays for an **Order**. It applies automatically while active, unless it has a **Coupon Code**. An Order has at most one Discount.
_Avoid_: Coupon, promotion, voucher, offer

**Coupon Code**:
The text that must be entered for a particular **Discount** to apply.
_Avoid_: Coupon, promo code, voucher

### Measures

**Gross Sales**:
Line prices times quantities on paid **Orders**, before **Discounts**, counted on the day of payment.
_Avoid_: Revenue, turnover

**Net Sales**:
**Gross Sales** minus **Discounts** and **Refunds**, excluding tax and shipping. Refunds count on the day they are made.
_Avoid_: Revenue, income, earnings, profit

**Average Order Value**:
**Gross Sales** minus **Discounts**, divided by the number of paid **Orders**.
_Avoid_: Basket size, average sale

**Sales Target**:
The **Net Sales** the **Store** aims to reach in a calendar month.
_Avoid_: Goal, quota, budget

### Awareness

**Activity Log**:
The permanent, uneditable record of which **Staff Member** changed what, and when.
_Avoid_: Audit trail, history, notifications

**Notification**:
A personal alert to one **Staff Member** about something that may need attention, which they can mark as read.
_Avoid_: Alert, message, activity

### Appearance

**Theme Preset**:
A named, curated color scheme for the dashboard that has both a light and a dark form. Each **Staff Member** chooses their own; the **Store** has a default for new staff.
_Avoid_: Theme (ambiguous with light/dark mode), skin, palette

**Corner Radius**:
How rounded the dashboard's cards and controls are. Each **Staff Member** sets their own, independently of their **Theme Preset**.
_Avoid_: Border radius, roundness, shape
