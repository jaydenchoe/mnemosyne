import { authorized, nonblank, object, respond, uuid } from "../_shared/http.ts";
import { InvalidChange, writeMemory } from "../_shared/memory.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return respond(null, 204);
  if (request.method !== "POST") return respond(null, 405, { Allow: "POST, OPTIONS" });
  if (!authorized(request, "OWNER_TOKEN")) return respond({ error: "Unauthorized" }, 401);

  const body: unknown = await request.json().catch(() => null);
  if (!object(body) || !uuid(body.memory_id) || !nonblank(body.kind) || !nonblank(body.text)) {
    return respond({ error: "Provide memory_id, kind and replacement text." }, 400);
  }
  try {
    const memory = await writeMemory({
      agent: "owner",
      kind: body.kind,
      text: body.text,
      source: "user_said",
      scope: "shared",
      supersedes: body.memory_id,
    });
    return respond({ memory });
  } catch (error) {
    if (error instanceof InvalidChange) return respond({ error: error.message }, 400);
    return respond({ error: "The memory service is unavailable." }, 500);
  }
});
