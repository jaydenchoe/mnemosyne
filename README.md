# Mnemosyne

Muse and Duet share synthetic, long-term memories through two MCP tools. Corrections create a new confirmed record rather than rewriting history. The public dashboard shows shared records and streams an audit feed without memory text.

```text
Muse / Duet  →  MCP Edge Function ──────┐
Owner web UI →  owner-edit Edge Function ├→ Postgres RPCs → memories + access_log
Public web UI ←──────────────────────────┴─ SELECT + Realtime (read-only)
```

## Run locally

Requires the Supabase CLI, Docker, Deno, and Node.js 22 or later.

1. Run `supabase start` to apply migrations and seed the fictional Moonberry demo. Run `supabase test db` for the database tests.
2. Create a private, untracked `.env.local` with two different values:

   ```dotenv
   MCP_TOKEN=replace-with-a-random-local-token
   OWNER_TOKEN=replace-with-a-different-random-local-token
   ```

   Run `supabase functions serve --env-file .env.local`. The CLI injects the database URL and service-role key. Check the functions with `deno check supabase/functions/mcp/index.ts supabase/functions/owner-edit/index.ts`.
3. Copy the API URL and **public anon key** from `supabase status` into `SUPABASE_URL` and `SUPABASE_ANON_KEY` in your shell, then run:

   ```sh
   node web/build.mjs
   python3 -m http.server 4173 --directory web/dist
   ```

   Open <http://localhost:4173>. Alternatively, populate `web/config.js` and serve `web/` directly. Never put an owner token, connector token, or service-role key in the web configuration.
4. With `MCP_TOKEN` exported to the shell, run `node --test mcp-tools/smoke.test.mjs` to check initialization, tool discovery, and an audited write/read/correction/read sequence using synthetic records.

## Publish

1. Create a Supabase project, run `supabase link --project-ref YOUR_PROJECT_REF`, then apply the migration with `supabase db push --remote`. To include the synthetic starter records on a fresh demo project, use `supabase db push --remote --include-seed` for that initial push.
2. Set distinct, random `MCP_TOKEN` and `OWNER_TOKEN` values as Supabase Edge Function secrets, not repository or web build variables. Deploy with `supabase functions deploy mcp` and `supabase functions deploy owner-edit`. Neither uses user JWTs; each checks its own bearer secret before calling the database with the injected service-role credential.
3. Import the repo on Vercel, set the root directory to `web`, and set `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the project URL and public anon key. The static build uses `web/vercel.json`. The dashboard does not keep the owner token in browser storage.
4. Configure Muse and the Duet custom connector with `https://YOUR_PROJECT_REF.supabase.co/functions/v1/mcp` and bearer authentication. See [MCP tools and host wiring](mcp-tools/README.md). Use synthetic data only: shared rows and log metadata are intentionally public.

For a clean demo reset, run [`supabase/reset_demo.sql`](supabase/reset_demo.sql) as a database administrator. It replaces the recognized demo fixtures and removes their audit entries and any `smoke-*` fixtures. It refuses to replace unfamiliar `demo-writing` records.

## Five-step demo

1. Tell **Muse**: “For the fictional Moonberry project, use a warm, playful tone.” Have its host write the exact wording with kind `demo-writing`.
2. In a **new Duet session**, ask “What tone should I use for Moonberry?” Duet reads `demo-writing` before answering. The feed should show a Duet read of the original ID.
3. In the dashboard, select **Edit as owner** on that confirmed record and replace it with “For the fictional Moonberry project, use a short, direct tone.” Enter the owner token and save. The old record becomes dropped, the replacement references it, and an owner write appears in the feed.
4. In another **new Duet session**, ask the exact same question without mentioning the correction. Check that the answer uses the direct tone and the Duet read in the feed names the replacement ID.
5. If time permits, repeat the question in a **new Muse session** and confirm it reads the same replacement ID.
