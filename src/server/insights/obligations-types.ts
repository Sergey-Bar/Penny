/** A direct debit from a bank account. `account` is null for hand-entered items with no account set. */
export interface BankObligation {
  date: string;
  total: number;
  name: string;
  account: string | null;
}
