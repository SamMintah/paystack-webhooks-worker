// Applies a payment outcome reported by Paystack (a signed webhook, or later the verify API)
// to our records. Never call this with a client-reported status.

export interface PaymentResult {
	reference: string;
	/** Only "success" is handled so far. */
	status: "success";
	/** Integer in minor units, as reported by Paystack. */
	amount: number;
	currency: string;
	/** Where the result came from, for logs. */
	source: "webhook" | "verify";
}

export type ApplyOutcome = "credited" | "unknown_reference" | "not_pending";

export async function applyPaymentResult(db: D1Database, result: PaymentResult): Promise<ApplyOutcome> {
	const payment = await db
		.prepare("SELECT reference FROM payments WHERE reference = ?")
		.bind(result.reference)
		.first();
	if (!payment) return "unknown_reference";

	const now = new Date().toISOString();
	// One transaction. The status change is conditional on the payment still being pending,
	// and the ledger insert only runs if that update changed a row (changes() = 1), so the
	// account is credited only when this call is the one that moved pending -> success.
	// The credited amount and account come from our payments row, not from the webhook.
	const [, insert] = await db.batch([
		db
			.prepare(
				"UPDATE payments SET status = 'success', updated_at = ? WHERE reference = ? AND status = 'pending'",
			)
			.bind(now, result.reference),
		db
			.prepare(
				`INSERT INTO ledger_entries (account_id, payment_reference, amount, created_at)
				 SELECT account_id, reference, amount, ? FROM payments
				 WHERE reference = ? AND changes() = 1`,
			)
			.bind(now, result.reference),
	]);

	return insert.meta.changes === 1 ? "credited" : "not_pending";
}
