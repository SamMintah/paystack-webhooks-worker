// Paystack signs each webhook with a hex HMAC-SHA512 of the raw request body, keyed by the
// account's secret key, and sends it in the x-paystack-signature header.

const SHA512_BYTES = 64;

function hexToBytes(hex: string): Uint8Array | null {
	if (hex.length !== SHA512_BYTES * 2 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
	const bytes = new Uint8Array(SHA512_BYTES);
	for (let i = 0; i < SHA512_BYTES; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return bytes;
}

async function hmacSha512(secret: string, body: string): Promise<ArrayBuffer> {
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		enc.encode(secret),
		{ name: "HMAC", hash: "SHA-512" },
		false,
		["sign"],
	);
	return crypto.subtle.sign("HMAC", key, enc.encode(body));
}

/**
 * True only if `signature` is the HMAC-SHA512 of `rawBody` under `secret`.
 * Pass the body exactly as received, before any JSON parsing.
 */
export async function verifyPaystackSignature(
	rawBody: string,
	signature: string | null | undefined,
	secret: string,
): Promise<boolean> {
	if (!signature || !secret) return false;
	const provided = hexToBytes(signature);
	// Length is fixed and public (64 bytes), so rejecting a malformed header early leaks nothing.
	if (!provided) return false;
	const expected = await hmacSha512(secret, rawBody);
	return crypto.subtle.timingSafeEqual(expected, provided);
}
