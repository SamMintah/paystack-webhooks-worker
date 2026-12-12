-- Migration number: 0001 	 2026-12-12T14:53:06.330Z

-- One row per Paystack transaction we initialise. `reference` is the Paystack reference.
-- `amount` is an integer in minor units (pesewas/kobo); never a float.
CREATE TABLE payments (
	reference TEXT PRIMARY KEY,
	account_id TEXT NOT NULL,
	amount INTEGER NOT NULL CHECK (amount > 0),
	currency TEXT NOT NULL,
	status TEXT NOT NULL CHECK (status IN ('pending', 'success', 'failed')),
	created_at TEXT,
	updated_at TEXT
);

-- For finding stale pending payments to reconcile against Paystack's verify API.
CREATE INDEX idx_payments_status_created_at ON payments (status, created_at);

-- Credits to accounts. UNIQUE(payment_reference) guarantees at most one credit per payment.
CREATE TABLE ledger_entries (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	account_id TEXT NOT NULL,
	payment_reference TEXT NOT NULL UNIQUE REFERENCES payments (reference),
	amount INTEGER NOT NULL,
	created_at TEXT
);
