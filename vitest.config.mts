import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		cloudflareTest(async () => {
			const migrations = await readD1Migrations(path.join(__dirname, "migrations"));
			return {
				wrangler: { configPath: "./wrangler.jsonc" },
				miniflare: {
					// Passed to the setup file, which applies them to env.DB before tests run.
					bindings: {
						TEST_MIGRATIONS: migrations,
						// Test-only value; not a real Paystack key.
						PAYSTACK_SECRET_KEY: "sk_test_vitest_only_secret",
					},
				},
			};
		}),
	],
	test: {
		setupFiles: ["./test/apply-migrations.ts"],
	},
});
