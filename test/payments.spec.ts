import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { createApp } from "../src/app";
import { FakePaystackClient } from "./fake-paystack";

function setup() {
	const paystack = new FakePaystackClient();
	const app = createApp(() => paystack);
	const post = (body: unknown) =>
		app.request(
			"/payments",
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			},
			env,
		);
	return { paystack, post };
}

async function paymentsFor(accountId: string) {
	const { results } = await env.DB.prepare("SELECT * FROM payments WHERE account_id = ?")
		.bind(accountId)
		.all<Record<string, unknown>>();
	return results;
}

const valid = {
	accountId: "acct_valid",
	amount: 5000,
	currency: "GHS",
	email: "customer@example.com",
};

describe("POST /payments", () => {
	it("creates a pending payment, initialises it with Paystack and returns 201", async () => {
		const { paystack, post } = setup();

		const res = await post(valid);

		expect(res.status).toBe(201);
		const body = (await res.json()) as { reference: string; authorizationUrl: string };
		expect(body.reference).toMatch(/^[0-9a-f-]{36}$/);
		expect(body.authorizationUrl).toBe(`https://checkout.paystack.test/${body.reference}`);

		const rows = await paymentsFor(valid.accountId);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			reference: body.reference,
			account_id: valid.accountId,
			amount: 5000,
			currency: "GHS",
			status: "pending",
		});
		expect(rows[0].created_at).toEqual(expect.any(String));
		expect(rows[0].updated_at).toEqual(expect.any(String));

		expect(paystack.initializeCalls).toEqual([
			{ reference: body.reference, email: valid.email, amount: 5000, currency: "GHS" },
		]);
	});

	it.each([
		["zero", 0],
		["negative", -100],
		["fractional", 10.5],
		["a string", "5000"],
		["missing", undefined],
	])("rejects an amount that is %s with 400 and inserts nothing", async (_label, amount) => {
		const { paystack, post } = setup();
		const accountId = `acct_bad_amount_${_label}`;

		const res = await post({ ...valid, accountId, amount });

		expect(res.status).toBe(400);
		expect(await paymentsFor(accountId)).toHaveLength(0);
		expect(paystack.initializeCalls).toHaveLength(0);
	});

	it.each([
		["unsupported", "USD"],
		["lowercase", "ghs"],
		["missing", undefined],
	])("rejects a currency that is %s with 400 and inserts nothing", async (_label, currency) => {
		const { paystack, post } = setup();
		const accountId = `acct_bad_currency_${_label}`;

		const res = await post({ ...valid, accountId, currency });

		expect(res.status).toBe(400);
		expect(await paymentsFor(accountId)).toHaveLength(0);
		expect(paystack.initializeCalls).toHaveLength(0);
	});
});
