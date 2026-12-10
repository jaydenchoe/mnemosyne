import assert from "node:assert/strict";
import test from "node:test";

const endpoint = process.env.MCP_URL ?? "http://127.0.0.1:54321/functions/v1/mcp";
const token = process.env.MCP_TOKEN;
const version = "2025-06-18";
const connector = (agent) => {
  const url = new URL(endpoint);
  url.searchParams.set("agent", agent);
  return url;
};

test("Muse writes, Duet reads and sees a correction through Streamable HTTP", async () => {
  assert.ok(token, "Set MCP_TOKEN to the configured connector secret");
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  };
  let counter = 0;
  async function rpc(method, params, url = endpoint) {
    const request = { jsonrpc: "2.0", id: ++counter, method, params };
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(request) });
    assert.equal(response.status, 200, `${method}: unexpected HTTP status`);
    const data = await response.json();
    assert.equal(data.id, request.id);
    assert.equal(data.error, undefined, data.error?.message);
    return data.result;
  }
  async function call(name, args, url) {
    const result = await rpc("tools/call", { name, arguments: args }, url);
    assert.ok(!result.isError, result.content[0].text);
    return result.structuredContent.memory;
  }

  assert.equal((await fetch(endpoint, { method: "POST" })).status, 401);
  const init = await rpc("initialize", { protocolVersion: version, clientInfo: { name: "smoke", version: "1" }, capabilities: {} });
  assert.equal(init.protocolVersion, version);
  headers["MCP-Protocol-Version"] = init.protocolVersion;
  const initialized = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  assert.equal(initialized.status, 202);
  assert.deepEqual((await rpc("tools/list")).tools.map(({ name }) => name), ["read_memory", "write_memory"]);

  const kind = `smoke-${crypto.randomUUID()}`;
  const original = await call("write_memory", {
    agent: "Muse", kind, text: "Keep the synthetic demo tone playful.  ", provenance: "user_statement",
  });
  assert.equal(original.text, "Keep the synthetic demo tone playful.  ");
  assert.equal(original.author_agent, "Muse");
  assert.equal(original.status, "confirmed");
  const proposed = await call("write_memory", {
    kind, text: "Maybe use a formal tone.", provenance: "agent_inference",
  }, connector("muse"));
  assert.equal(proposed.status, "proposed");
  assert.equal(proposed.author_agent, "Muse");
  assert.equal((await call("read_memory", { agent: "Duet", kind })).id, original.id);
  const correction = await call("write_memory", {
    agent: "Muse", kind, text: "Use a plain, direct tone instead.", provenance: "user_statement", supersedes: original.id,
  });
  assert.notEqual(correction.id, original.id);
  assert.equal(correction.supersedes, original.id);
  assert.equal((await call("read_memory", { kind }, connector("duet"))).id, correction.id);
});
