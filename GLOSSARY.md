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

**Customer**:
A person who buys from the **Store**. A Customer never signs in to the dashboard, and a **Staff Member** who buys something has a separate, unlinked Customer record.
_Avoid_: User, account, client, buyer

### Catalog

**Product**:
Something the **Store** sells, as a shopper would recognise it. It is made up of one or more **Variants**.
_Avoid_: Item, listing

**Variant**:
The specific, purchasable form of a **Product**, such as "T-shirt, medium, blue". SKU, price and stock belong to the Variant, never to the Product.
_Avoid_: SKU (that is only the Variant's code), option, item

### Sales

**Order**:
A **Customer**'s purchase of one or more **Variants** from the **Store**.
_Avoid_: Sale, purchase, transaction

**Order Line**:
One **Variant** and its quantity within an **Order**.
_Avoid_: Line item, order item

### Appearance

**Theme Preset**:
A named, curated color scheme for the dashboard that has both a light and a dark form. Each **Staff Member** chooses their own; the **Store** has a default for new staff.
_Avoid_: Theme (ambiguous with light/dark mode), skin, palette
