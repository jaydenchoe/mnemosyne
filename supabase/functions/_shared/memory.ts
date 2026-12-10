export interface Memory {
  id: string;
  kind: string;
  text: string;
  source: "user_said" | "inferred";
  scope: "shared" | "private_to_agent";
  status: "confirmed" | "proposed" | "dropped";
  author_agent: string;
  created_at: string;
  updated_at: string;
  supersedes: string | null;
  as_of: string | null;
}

interface Change {
  agent: string;
  kind: string;
  text: string;
  source: Memory["source"];
  scope: Memory["scope"];
  supersedes: string | null;
  asOf?: string | null;
}

export class InvalidChange extends Error {}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Database is not configured");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (error?.code === "22023") throw new InvalidChange(error.message);
    throw new Error("Database request failed");
  }
  return await response.json() as T;
}

export async function readMemory(agent: string, kind: string | null) {
  const rows = await rpc<Memory[]>("read_memory", { p_agent: agent, p_kind: kind });
  return {
    memories: rows.filter((row) => row.status === "confirmed"),
    unconfirmed: rows.filter((row) => row.status === "proposed"),
  };
}

export function writeMemory(change: Change) {
  return rpc<Memory>("apply_memory_change", {
    p_agent: change.agent,
    p_kind: change.kind,
    p_text: change.text,
    p_source: change.source,
    p_scope: change.scope,
    p_supersedes: change.supersedes,
    p_as_of: change.asOf ?? null,
  });
}

export function dropMemory(agent: string, memoryId: string) {
  return rpc<Memory>("drop_memory", { p_agent: agent, p_memory_id: memoryId });
}
