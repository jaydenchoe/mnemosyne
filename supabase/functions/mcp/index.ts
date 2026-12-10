import { isoDate, nonblank, object, respond, uuid } from "../_shared/http.ts";
import { InvalidChange, readMemory, writeMemory } from "../_shared/memory.ts";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const agentProperty = { type: "string", enum: ["Muse", "Duet"] };
const kindProperty = { type: "string", minLength: 1 };
const tools = [
  {
    name: "read_memory",
    description: "Read every active shared memory, optionally for one kind. memories holds confirmed user statements to follow; unconfirmed holds agent guesses that must not guide decisions. Call once before answering each request. If the memory has as_of, treat it as true on that date and re-check it with the user when it may be stale.",
    inputSchema: {
      type: "object",
      properties: { agent: agentProperty, kind: kindProperty },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "write_memory",
    description: "Store one rule or fact per memory as a complete, self-contained sentence in the user's words, after a correction or explicit adoption. Use inferred only for hypotheses, not decisions. To correct or adopt a memory, give its ID as supersedes.",
    inputSchema: {
      type: "object",
      properties: {
        agent: agentProperty,
        kind: kindProperty,
        text: { type: "string", minLength: 1 },
        provenance: {
          type: "string",
          enum: ["user_statement", "agent_inference"],
          description: "Whether the words are from the user or a hypothesis from the agent.",
        },
        scope: { type: "string", enum: ["shared", "private_to_agent"], default: "shared" },
        supersedes: { type: "string", format: "uuid" },
        as_of: {
          type: "string",
          format: "date",
          description: "YYYY-MM-DD the fact was true. Set it for facts that change over time (weight, prices, schedules) so readers can re-check stale ones.",
        },
      },
      required: ["kind", "text", "provenance"],
      additionalProperties: false,
    },
  },
];

function protocolError(id: unknown, code: number, message: string, status = 200) {
  return respond({ jsonrpc: "2.0", id, error: { code, message } }, status);
}

function toolError(message: string) {
  return { isError: true, content: [{ type: "text", text: message }] };
}

async function callTool(params: Record<string, unknown>, request: Request) {
  const { name, arguments: args = {} } = params;
  if (!object(args)) return toolError("Tool arguments must be an object.");
  const connectorAgent = new URL(request.url).searchParams.get("agent");
  if (connectorAgent !== null && connectorAgent !== "muse" && connectorAgent !== "duet") {
    return toolError("The agent URL parameter must be muse or duet.");
  }
  const agent = connectorAgent === "muse" ? "Muse" : connectorAgent === "duet" ? "Duet" :
    args.agent ?? request.headers.get("X-Agent");
  if (agent !== "Muse" && agent !== "Duet") return toolError("Set agent to Muse or Duet.");

  try {
    if (name === "read_memory") {
      if (args.kind !== undefined && !nonblank(args.kind)) return toolError("kind must be nonempty.");
      const data = await readMemory(agent, typeof args.kind === "string" ? args.kind : null);
      return { structuredContent: data, content: [{ type: "text", text: JSON.stringify(data) }] };
    }

    const { kind, text, provenance, scope = "shared", supersedes, as_of } = args;
    if (!nonblank(kind) || !nonblank(text)) return toolError("kind and text must be nonempty.");
    if (provenance !== "user_statement" && provenance !== "agent_inference") {
      return toolError("Set provenance to user_statement or agent_inference.");
    }
    if (scope !== "shared" && scope !== "private_to_agent") return toolError("Invalid scope.");
    if (supersedes !== undefined && !uuid(supersedes)) return toolError("supersedes must be a UUID.");
    if (as_of !== undefined && as_of !== null && !isoDate(as_of)) return toolError("as_of must be YYYY-MM-DD.");

    const memory = await writeMemory({
      agent,
      kind,
      text,
      source: provenance === "user_statement" ? "user_said" : "inferred",
      scope,
      supersedes: typeof supersedes === "string" ? supersedes : null,
      asOf: typeof as_of === "string" ? as_of : null,
    });
    const data = { memory };
    return { structuredContent: data, content: [{ type: "text", text: JSON.stringify(data) }] };
  } catch (error) {
    return toolError(error instanceof InvalidChange ? error.message : "The memory service is unavailable.");
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return respond(null, 204);
  if (request.method !== "POST") return respond(null, 405, { Allow: "POST, OPTIONS" });
  const protocol = request.headers.get("MCP-Protocol-Version");
  if (protocol && !versions.includes(protocol)) {
    return protocolError(null, -32600, "Unsupported MCP-Protocol-Version", 400);
  }
  const rpc: unknown = await request.json().catch(() => undefined);
  if (rpc === undefined) return protocolError(null, -32700, "Parse error", 400);
  if (
    !object(rpc) || rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string" ||
    ("id" in rpc && typeof rpc.id !== "string" && typeof rpc.id !== "number")
  ) {
    return protocolError(null, -32600, "Invalid request", 400);
  }
  if (!("id" in rpc)) return respond(null, 202);
  const params = rpc.params ?? {};
  if (!object(params)) return protocolError(rpc.id, -32602, "Invalid params");
  let result: unknown;
  switch (rpc.method) {
    case "initialize": {
      const requested = params.protocolVersion;
      if (typeof requested !== "string") return protocolError(rpc.id, -32602, "Missing protocolVersion");
      result = {
        protocolVersion: versions.includes(requested) ? requested : versions[0],
        serverInfo: { name: "mnemosyne", version: "0.1.0" },
        capabilities: { tools: {} },
      };
      break;
    }
    case "ping":
      result = {};
      break;
    case "tools/list":
      result = { tools };
      break;
    case "tools/call":
      if (!tools.some((tool) => tool.name === params.name)) {
        return protocolError(rpc.id, -32602, "Unknown tool");
      }
      result = await callTool(params, request);
      break;
    default:
      return protocolError(rpc.id, -32601, "Method not found");
  }
  return respond({ jsonrpc: "2.0", id: rpc.id, result });
});
