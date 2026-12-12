import type {
	InitializeParams,
	InitializeResult,
	PaystackClient,
	VerifyResult,
} from "./client";

const BASE_URL = "https://api.paystack.co";

interface PaystackEnvelope<T> {
	status: boolean;
	message: string;
	data: T;
}

/** Real Paystack client. The secret key is only ever sent in the Authorization header. */
export class HttpPaystackClient implements PaystackClient {
	constructor(private readonly secretKey: string) {}

	async initialize(params: InitializeParams): Promise<InitializeResult> {
		const data = await this.request<{ authorization_url: string }>(
			"POST",
			"/transaction/initialize",
			{
				reference: params.reference,
				email: params.email,
				amount: params.amount,
				currency: params.currency,
			},
		);
		return { authorizationUrl: data.authorization_url };
	}

	async verify(reference: string): Promise<VerifyResult> {
		const data = await this.request<{
			reference: string;
			status: string;
			amount: number;
			currency: string;
		}>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
		return {
			reference: data.reference,
			status: data.status,
			amount: data.amount,
			currency: data.currency,
		};
	}

	private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
		const res = await fetch(`${BASE_URL}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${this.secretKey}`,
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		const json = (await res.json().catch(() => null)) as PaystackEnvelope<T> | null;
		if (!res.ok || !json?.status) {
			throw new Error(`Paystack ${method} ${path} failed: HTTP ${res.status} ${json?.message ?? ""}`.trim());
		}
		return json.data;
	}
}
