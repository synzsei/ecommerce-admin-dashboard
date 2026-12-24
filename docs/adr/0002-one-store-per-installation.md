# One Store per installation, with no tenant column

The product is described as serving "store owners", which suggests multi-tenancy, but each installation serves exactly one Store and no table carries a store or tenant ID. The project is a portfolio-grade product rather than a SaaS, and tenant scoping would add cost and leak risk to every query for no benefit. Serving a second Store means a second installation; true multi-tenancy would touch every table and query.
