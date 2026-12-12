# Working rules for this repo

## What this is

A Cloudflare Worker that accepts Paystack payments and credits an account exactly once per real payment.

## Commands

- Tests: `npm test`
- Typecheck: `npx tsc --noEmit`
- Local DB migrations: `npx wrangler d1 migrations apply paystack-webhooks-db --local`

## Rules

- Money is always an integer in minor units (pesewas/kobo). Never floats.
- Every payment status change is a conditional update (`WHERE status = <expected>`). Never read-then-write.
- Status change + ledger credit happen in one `db.batch()`.
- Verify the Paystack signature on the raw request body before parsing JSON.
- Never trust client-reported payment status. Only signed webhooks or Paystack's verify API.
- Behaviour changes start with a failing test.
- No in-memory state for correctness: Workers isolates don't share memory.
- Never print or log secrets. Secrets live in `.dev.vars` locally and `wrangler secret` in production.
- Don't commit. Stop after each task and summarise what changed and how you tested it.
- Keep diffs small and focused on the task asked.
