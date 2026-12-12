import { applyD1Migrations, env } from "cloudflare:test";

// Runs before each test file. applyD1Migrations skips migrations already applied,
// so this is safe to call repeatedly.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
