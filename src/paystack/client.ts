// Paystack access goes through this interface so tests can inject a fake and never hit the network.

export type Currency = "GHS" | "NGN";

export interface InitializeParams {
	reference: string;
	email: string;
	/** Integer in minor units (pesewas/kobo). */
	amount: number;
	currency: Currency;
}

export interface InitializeResult {
	authorizationUrl: string;
}

export interface VerifyResult {
	reference: string;
	/** Paystack's transaction status, e.g. "success", "failed", "abandoned". */
	status: string;
	/** Integer in minor units. */
	amount: number;
	currency: string;
}

export interface PaystackClient {
	initialize(params: InitializeParams): Promise<InitializeResult>;
	verify(reference: string): Promise<VerifyResult>;
}
