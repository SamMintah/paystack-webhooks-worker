import { env, SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { signPaystackPayload } from "./sign";

const URL = "https://example.com/webhooks/paystack";
const body = JSON.stringify({ event: "charge.success", data: { reference: "ref_123", amount: 5000 } });

function post(payload: string, signature?: string) {
	const headers: Record<string, string> = { "Content-Type": "application/json" };
	if (signature !== undefined) headers["x-paystack-signature"] = signature;
	return SELF.fetch(URL, { method: "POST", headers, body: payload });
}

describe("POST /webhooks/paystack", () => {
	it("accepts a correctly signed body with 200", async () => {
		const signature = await signPaystackPayload(body, env.PAYSTACK_SECRET_KEY);
		const res = await post(body, signature);
		expect(res.status).toBe(200);
	});

	it("rejects a body changed after signing with 401", async () => {
		const signature = await signPaystackPayload(body, env.PAYSTACK_SECRET_KEY);
		const tampered = body.replace("5000", "500000");
		const res = await post(tampered, signature);
		expect(res.status).toBe(401);
	});

	it("rejects a request without the signature header with 401", async () => {
		const res = await post(body);
		expect(res.status).toBe(401);
	});

	it("rejects a body signed with a different secret with 401", async () => {
		const signature = await signPaystackPayload(body, "sk_test_not_the_real_secret");
		const res = await post(body, signature);
		expect(res.status).toBe(401);
	});

	it("rejects a signed body that is not valid JSON only after verifying, without a 500", async () => {
		const notJson = "{not json";
		const signature = await signPaystackPayload(notJson, env.PAYSTACK_SECRET_KEY);
		const res = await post(notJson, signature);
		expect(res.status).toBe(400);
	});
});
