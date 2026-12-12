import type {
	InitializeParams,
	InitializeResult,
	PaystackClient,
	VerifyResult,
} from "../src/paystack/client";

/** In-memory stand-in for Paystack. Records calls; never touches the network. */
export class FakePaystackClient implements PaystackClient {
	initializeCalls: InitializeParams[] = [];
	verifyResults = new Map<string, VerifyResult>();

	async initialize(params: InitializeParams): Promise<InitializeResult> {
		this.initializeCalls.push(params);
		return { authorizationUrl: `https://checkout.paystack.test/${params.reference}` };
	}

	async verify(reference: string): Promise<VerifyResult> {
		const result = this.verifyResults.get(reference);
		if (!result) throw new Error(`FakePaystackClient: no verify result for ${reference}`);
		return result;
	}
}
