-- Prompt 80: Multi-Tenant RLS for expense_receipts and Financial Ledger Integrity
-- Protects expense_receipts through parent expense university isolation.
-- Enforces database-level idempotency on settled financial transactions.

-- 1. EXPENSE RECEIPTS RLS
ALTER TABLE public.expense_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_receipts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.expense_receipts;
DROP POLICY IF EXISTS expense_receipt_tenant ON public.expense_receipts;

CREATE POLICY expense_receipt_tenant ON public.expense_receipts
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_receipts.expense_id
      AND e.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = expense_receipts.expense_id
      AND e.university_id = app.current_university_id()
  )
);

-- 2. FINANCIAL TRANSACTIONS SINGLE-SETTLEMENT IDEMPOTENCY
-- Prevents duplicate COMPLETED debits for the same source expense
CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_tx_source_debit
ON public.financial_transactions (university_id, source_type, source_id, transaction_type)
WHERE status = 'COMPLETED' AND source_id IS NOT NULL;

-- 3. FINANCIAL TRANSACTIONS REFERENCE UNIQUENESS
-- Prevents reusing external payment reference numbers within a university
CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_tx_reference
ON public.financial_transactions (university_id, reference_number)
WHERE status = 'COMPLETED' AND reference_number IS NOT NULL;

-- 4. DML GRANTS ON FINANCE TABLES FOR eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_requests TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_receipts TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_transactions TO eventflow_app;
