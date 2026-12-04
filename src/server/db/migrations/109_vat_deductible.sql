-- Input VAT is claimable only for business expenses whose category carries input VAT.
-- Default to deductible for existing and new categories, then turn off the common
-- categories that do not generate deductible input VAT (property tax, insurance,
-- taxes, and financial movements). The user can adjust the flag per category.
ALTER TABLE categories ADD COLUMN vat_deductible INTEGER NOT NULL DEFAULT 1
  CHECK (vat_deductible IN (0, 1));

UPDATE categories SET vat_deductible = 0
WHERE kind = 'expense' AND name IN (
  'Arnona',
  'Insurance',
  'Car Insurance',
  'Health Insurance',
  'Life Insurance',
  'Health Fund',
  'Fees & Taxes',
  'Income Tax',
  'National Insurance',
  'Bank Fees',
  'Interest',
  'Mortgage',
  'Loans',
  'Savings',
  'Investments',
  'Donations'
);
