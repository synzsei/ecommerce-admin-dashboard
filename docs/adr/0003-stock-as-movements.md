# Stock is a history of movements, not an editable number

Staff cannot set a Variant's stock directly; every change is a Stock Movement with a quantity, a reason (order, cancellation, restock, correction, damage), a time and a cause. An editable count would be simpler, but it cannot explain how it reached its value, and history that was never recorded cannot be recovered later.

## Consequences

Any code path that changes stock must record a movement, including Orders and cancellations. A stocktake is entered as a correction for the difference, not as a new total.
