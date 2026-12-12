import { Hono } from "hono";
import type { Currency, PaystackClient } from "./paystack/client";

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

	return app;
}
