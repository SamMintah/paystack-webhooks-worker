import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("D1 schema", () => {
	it("has the payments and ledger_entries tables", async () => {
		const { results } = await env.DB.prepare(
			"SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('payments', 'ledger_entries') ORDER BY name",
		).all<{ name: string }>();
		expect(results.map((r) => r.name)).toEqual(["ledger_entries", "payments"]);
	});
});
