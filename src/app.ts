import { Hono } from "hono";
import type { Currency, PaystackClient } from "./paystack/client";
import { verifyPaystackSignature } from "./paystack/signature";
import { applyPaymentResult } from "./payments/apply";

const CURRENCIES: readonly Currency[] = ["GHS", "NGN"];

interface CreatePaymentInput {
	accountId: string;
	amount: number;
	currency: Currency;
	email: string;
}

function parseCreatePayment(body: unknown): CreatePaymentInput | string {
	if (typeof body !== "object" || body === null) return "body must be a JSON object";
	const { accountId, amount, currency, email } = body as Record<string, unknown>;
	if (typeof accountId !== "string" || accountId.trim() === "") return "accountId must be a non-empty string";
	if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0)
		return "amount must be a positive integer in minor units";
	if (typeof currency !== "string" || !CURRENCIES.includes(currency as Currency))
		return `currency must be one of ${CURRENCIES.join(", ")}`;
	if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email)) return "email must be a valid email address";
	return { accountId, amount, currency: currency as Currency, email };
}

export function createApp(getPaystack: (env: Env) => PaystackClient) {
	const app = new Hono<{ Bindings: Env }>();

	app.get("/health", (c) => c.json({ ok: true }));

	app.post("/payments", async (c) => {
		const body = await c.req.json().catch(() => undefined);
		const input = parseCreatePayment(body);
		if (typeof input === "string") return c.json({ error: input }, 400);

		const reference = crypto.randomUUID();
		const now = new Date().toISOString();
		await c.env.DB.prepare(
			`INSERT INTO payments (reference, account_id, amount, currency, status, created_at, updated_at)
			 VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
		)
			.bind(reference, input.accountId, input.amount, input.currency, now, now)
			.run();

		let authorizationUrl: string;
		try {
			({ authorizationUrl } = await getPaystack(c.env).initialize({
				reference,
				email: input.email,
				amount: input.amount,
				currency: input.currency,
			}));
		} catch (err) {
			// The payment row stays 'pending'; it can be reconciled later via verify.
			console.error("Paystack initialize failed", { reference, error: String(err) });
			return c.json({ error: "payment provider unavailable", reference }, 502);
		}

		return c.json({ reference, authorizationUrl }, 201);
	});

	app.post("/webhooks/paystack", async (c) => {
		// Verify the signature over the raw bytes before parsing anything.
		const rawBody = await c.req.text();
		const signature = c.req.header("x-paystack-signature");
		if (!(await verifyPaystackSignature(rawBody, signature, c.env.PAYSTACK_SECRET_KEY))) {
			return c.json({ error: "invalid signature" }, 401);
		}

		let event: { event?: unknown; data?: Record<string, unknown> };
		try {
			event = JSON.parse(rawBody);
		} catch {
			return c.json({ error: "invalid JSON" }, 400);
		}

		// Other event types are acknowledged and ignored.
		if (event.event !== "charge.success") return c.json({ ok: true }, 200);

		const { reference, amount, currency } = event.data ?? {};
		if (typeof reference !== "string" || typeof amount !== "number" || typeof currency !== "string") {
			console.error("charge.success webhook missing fields", { reference });
			return c.json({ ok: true }, 200);
		}

		const outcome = await applyPaymentResult(c.env.DB, {
			reference,
			status: "success",
			amount,
			currency,
			source: "webhook",
		});
		if (outcome === "unknown_reference") {
			// Acknowledge so Paystack doesn't retry a reference we will never know about.
			console.warn("charge.success for unknown payment reference", { reference });
		}
		return c.json({ ok: true }, 200);
	});

	return app;
}
