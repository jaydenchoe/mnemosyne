# Mnemosyne MCP tools

This is a new, stateless Streamable HTTP MCP server. The deployed entry point lives in [`supabase/functions/mcp/index.ts`](../supabase/functions/mcp/index.ts) so the Supabase CLI can bundle it and its shared RPC code. [`smoke.test.mjs`](./smoke.test.mjs) exercises the public protocol against a running local stack.

Send `Authorization: Bearer <MCP_TOKEN>` with every request. Use `?agent=muse` or `?agent=duet` to identify a connector. If the URL has no agent parameter, use `agent: "Muse"` or `agent: "Duet"` in tool arguments, or the equivalent `X-Agent` header. The query parameter sets identity only; the bearer token is still required. This server does not implement OAuth. See [paste-ready agent instructions](AGENT_INSTRUCTIONS.md).

| Tool | Arguments | Behavior |
| --- | --- | --- |
| `read_memory` | `agent` (or header), optional `kind` | Returns the most recent eligible memory for that kind, or `null`; logs the returned ID or a zero-result read. Omit kind to read the most recent eligible memory across kinds. |
| `write_memory` | `agent` (or header), `kind`, exact `text`, `provenance`; optional `scope` and `supersedes` | The server maps `user_statement` to confirmed `user_said` and `agent_inference` to proposed `inferred`. Set `supersedes` to correct or adopt an existing memory in the same scope. |

Configure the host workflow to dispatch `read_memory` once before handing each request to the model, then pass any returned memory into the turn. When the user explicitly corrects or adopts a memory, dispatch `write_memory` with their exact words immediately, using the relevant record ID. Do not rely on the model to decide whether to read or when to persist a user correction. This repo provides the tools, not the Muse or Duet host wiring.
