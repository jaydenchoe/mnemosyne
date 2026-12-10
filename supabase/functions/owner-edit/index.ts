import { isoDate, nonblank, object, respond, uuid } from "../_shared/http.ts";
import { dropMemory, InvalidChange, writeMemory } from "../_shared/memory.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return respond(null, 204);
  if (request.method !== "POST") return respond(null, 405, { Allow: "POST, OPTIONS" });

  const body: unknown = await request.json().catch(() => null);
  if (object(body) && body.action === "delete") {
    if (!uuid(body.memory_id)) return respond({ error: "Provide memory_id." }, 400);
    try {
      return respond({ memory: await dropMemory("owner", body.memory_id) });
    } catch (error) {
      if (error instanceof InvalidChange) return respond({ error: error.message }, 400);
      return respond({ error: "The memory service is unavailable." }, 500);
    }
  }
  if (!object(body) || !uuid(body.memory_id) || !nonblank(body.kind) || !nonblank(body.text)) {
    return respond({ error: "Provide memory_id, kind and replacement text." }, 400);
  }
  if (body.as_of !== undefined && body.as_of !== null && body.as_of !== "" && !isoDate(body.as_of)) {
    return respond({ error: "as_of must be YYYY-MM-DD." }, 400);
  }
  try {
    const memory = await writeMemory({
      agent: "owner",
      kind: body.kind,
      text: body.text,
      source: "user_said",
      scope: "shared",
      supersedes: body.memory_id,
      asOf: isoDate(body.as_of) ? body.as_of : null,
    });
    return respond({ memory });
  } catch (error) {
    if (error instanceof InvalidChange) return respond({ error: error.message }, 400);
    return respond({ error: "The memory service is unavailable." }, 500);
  }
});
