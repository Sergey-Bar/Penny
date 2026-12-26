BEGIN;
ALTER TABLE "transactions" DROP CONSTRAINT IF EXISTS "chk_transactions_6";
ALTER TABLE "transactions"
  ADD CONSTRAINT "chk_transactions_6" CHECK (flow_type IN (
    'expense','income','refund','transfer_internal','transfer_external','investment','loan_drawdown','loan_repayment','fee'
  ));
COMMIT;
