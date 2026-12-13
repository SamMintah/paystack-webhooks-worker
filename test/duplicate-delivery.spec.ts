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

/** Builds one signed delivery; send() can be called repeatedly with identical bytes and signature. */
async function signedChargeSuccess(reference: string, amount: number) {
	const body = JSON.stringify({
		event: "charge.success",
		data: { reference, status: "success", amount, currency: "GHS" },
	});
	const signature = await signPaystackPayload(body, env.PAYSTACK_SECRET_KEY);
	return () =>
		SELF.fetch("https://example.com/webhooks/paystack", {
			method: "POST",
			headers: { "Content-Type": "application/json", "x-paystack-signature": signature },
			body,
		});
}

async function expectCreditedOnce(reference: string, accountId: string, amount: number) {
	const payment = await env.DB.prepare("SELECT status FROM payments WHERE reference = ?")
		.bind(reference)
		.first<{ status: string }>();
	expect(payment?.status).toBe("success");

	const { results } = await env.DB.prepare(
		"SELECT account_id, amount FROM ledger_entries WHERE payment_reference = ?",
	)
		.bind(reference)
		.all();
	expect(results).toEqual([{ account_id: accountId, amount }]);
}

describe("duplicate charge.success delivery", () => {
	it("credits once when the same webhook arrives 5 times in a row", async () => {
		const reference = "ref_dup_sequential";
		await insertPendingPayment(reference, "acct_dup_seq", 4200);
		const send = await signedChargeSuccess(reference, 4200);

		const statuses: number[] = [];
		for (let i = 0; i < 5; i++) statuses.push((await send()).status);

		expect(statuses).toEqual([200, 200, 200, 200, 200]);
		await expectCreditedOnce(reference, "acct_dup_seq", 4200);
	});

	it("credits once when the same webhook arrives 10 times concurrently", async () => {
		const reference = "ref_dup_concurrent";
		await insertPendingPayment(reference, "acct_dup_conc", 9900);
		const send = await signedChargeSuccess(reference, 9900);

		const responses = await Promise.all(Array.from({ length: 10 }, () => send()));

		expect(responses.map((r) => r.status)).toEqual(Array(10).fill(200));
		await expectCreditedOnce(reference, "acct_dup_conc", 9900);
	});
});
