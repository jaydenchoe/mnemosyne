import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

const byId = (id) => document.getElementById(id);
const [scope, status, kind] = ["scope", "status", "kind"].map(byId);
const dialog = byId("edit-dialog");
const replacement = byId("replacement");
const token = byId("token");
const save = byId("save");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const feedLimit = 40;
let memories = [];
let activity = new Map();
let editing;

function node(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function notice(id, text) {
  const element = byId(id);
  element.textContent = text;
  element.hidden = !text;
}

function connection(text, state) {
  byId("connection").textContent = text;
  byId("connection").dataset.state = state;
}

function setKinds() {
  const selected = kind.value;
  const kinds = [...new Set(memories.map((row) => row.kind))].sort();
  kind.replaceChildren(new Option("All kinds", ""), ...kinds.map((value) => new Option(value, value)));
  if (kinds.includes(selected)) kind.value = selected;
}

function memoryRow(memory) {
  const row = node("li", "");
  const heading = node("div", "", "row-head");
  const badge = node("span", memory.status, "badge");
  badge.dataset.state = memory.status;
  heading.append(node("strong", memory.kind), badge);
  row.append(heading, node("p", memory.text, "memory-text"));
  row.append(node("span", `${memory.scope} · ${memory.source} · ${memory.author_agent}`, "metadata"));
  row.append(node("span", `ID: ${memory.id}`, "metadata"));
  if (memory.supersedes) row.append(node("span", `Replaces: ${memory.supersedes}`, "metadata"));
  if (memory.status !== "dropped") {
    const button = node("button", memory.status === "proposed" ? "Adopt as owner" : "Edit as owner", "memory-actions");
    button.type = "button";
    button.addEventListener("click", () => {
      editing = memory;
      replacement.value = memory.text;
      dialog.showModal();
    });
    row.append(button);
  }
  return row;
}

function renderMemories() {
  const rows = memories.filter((row) =>
    (!scope.value || row.scope === scope.value) &&
    (!status.value || row.status === status.value) &&
    (!kind.value || row.kind === kind.value)
  );
  byId("memories").replaceChildren(...rows.map(memoryRow));
  notice("memory-state", rows.length ? "" : "No visible memories match these filters.");
}

function activityRow(event) {
  const row = node("li", "");
  const heading = node("div", "", "row-head");
  heading.append(node("strong", event.agent), node("span", event.operation, "badge"));
  const time = node("time", dateFormat.format(new Date(event.accessed_at)), "metadata");
  time.dateTime = event.accessed_at;
  row.append(heading, time);
  row.append(node("span", `${event.result_count} result${event.result_count === 1 ? "" : "s"}`, "metadata"));
  if (event.memory_id) row.append(node("span", `Memory: ${event.memory_id}`, "metadata"));
  return row;
}

function addActivity(events) {
  for (const event of events) activity.set(event.id, event);
  const rows = [...activity.values()].sort((a, b) => b.id - a.id).slice(0, feedLimit);
  activity = new Map(rows.map((event) => [event.id, event]));
  byId("feed").replaceChildren(...rows.map(activityRow));
  notice("feed-state", rows.length ? "" : "No activity yet. Agent reads and writes will appear here.");
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Dashboards need a Supabase URL and public anon key. See the setup steps in the README.");
  let createClient;
  try {
    ({ createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm"));
  } catch {
    throw new Error("Could not load the Supabase client. Check your connection and reload.");
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  let memoryRequest = 0;
  async function loadMemories() {
    const request = ++memoryRequest;
    const { data, error } = await supabase.from("memories").select("*").order("created_at", { ascending: false });
    if (request !== memoryRequest) return;
    if (error) {
      notice("memory-state", "Could not load memories.");
      return;
    }
    memories = data;
    setKinds();
    renderMemories();
  }

  async function loadActivity() {
    const { data, error } = await supabase.from("access_log").select("*").order("id", { ascending: false }).limit(feedLimit);
    if (error) {
      notice("feed-state", "Could not load activity.");
      return;
    }
    addActivity(data);
  }

  for (const select of [scope, status, kind]) select.addEventListener("change", renderMemories);
  byId("cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    editing = undefined;
    token.value = "";
    notice("edit-state", "");
  });
  byId("edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!editing || save.disabled) return;
    save.disabled = true;
    notice("edit-state", "Saving…");
    try {
      const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/owner-edit`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/json" },
        body: JSON.stringify({ memory_id: editing.id, kind: editing.kind, text: replacement.value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save the correction.");
      dialog.close();
      void loadMemories();
    } catch (error) {
      notice("edit-state", error.message);
    } finally {
      save.disabled = false;
    }
  });

  supabase.channel("mnemosyne-dashboard")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "memories" }, loadMemories)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "memories" }, loadMemories)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "access_log" }, ({ new: event }) => addActivity([event]))
    .on("system", { event: "*" }, ({ extension, status }) => {
      if (extension !== "postgres_changes") return;
      if (status === "ok") {
        connection("Live", "live");
        void loadMemories();
        void loadActivity();
      } else {
        connection("Offline", "offline");
      }
    })
    .subscribe((state) => {
      if (state === "SUBSCRIBED") {
        connection("Connecting", "connecting");
      } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(state)) {
        connection("Offline", "offline");
      }
    });
  void loadMemories();
  void loadActivity();
}

main().catch((error) => {
  connection("Offline", "offline");
  notice("setup", error.message);
  notice("memory-state", "Memories are unavailable.");
  notice("feed-state", "Activity is unavailable.");
});
