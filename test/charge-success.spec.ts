import { env, SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { signPaystackPayload } from "./sign";

async function insertPendingPayment(reference: string, accountId: string, amount: number) {
	const now = new Date().toISOString();
	await env.DB.prepare(
		`INSERT INTO payments (reference, account_id, amount, currency, status, created_at, updated_at)
		 VALUES (?, ?, ?, 'GHS', 'pending', ?, ?)`,
	)
		.bind(reference, accountId, amount, now, now)
		.run();
}

async function sendWebhook(event: unknown) {
	const body = JSON.stringify(event);
	return SELF.fetch("https://example.com/webhooks/paystack", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"x-paystack-signature": await signPaystackPayload(body, env.PAYSTACK_SECRET_KEY),
		},
		body,
	});
}

describe("charge.success webhook", () => {
	it("marks a pending payment success and credits its account once", async () => {
		const reference = "ref_charge_success_happy";
		await insertPendingPayment(reference, "acct_credit", 7500);

		const res = await sendWebhook({
			event: "charge.success",
			data: { reference, status: "success", amount: 7500, currency: "GHS" },
		});

		expect(res.status).toBe(200);

		const payment = await env.DB.prepare("SELECT status FROM payments WHERE reference = ?")
			.bind(reference)
			.first<{ status: string }>();
		expect(payment?.status).toBe("success");

		const { results: entries } = await env.DB.prepare(
			"SELECT account_id, amount FROM ledger_entries WHERE payment_reference = ?",
		)
			.bind(reference)
			.all();
		expect(entries).toEqual([{ account_id: "acct_credit", amount: 7500 }]);
	});
});
