# Payments and Refunds are recorded, not processed

The dashboard has no payment gateway and no storefront: staff create Orders by hand, and marking an Order paid or refunding it records a fact without moving money. A gateway needs a checkout to be meaningful, and building both would double the project while adding nothing to the back office it exists to demonstrate.

## Consequences

Order creation goes through a single code path, so an external storefront can post to it later. The interface must say plainly that recording a Refund does not send money.
