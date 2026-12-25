/** A tax rate, kept in thousandths of a percent, as it is typed, such as "8.25". */
export const writeTaxRate = (taxRate: number) => String(taxRate / 1000);
