import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

const byId = (id) => document.getElementById(id);
const [scope, status, kind] = ["scope", "status", "kind"].map(byId);
const dialog = byId("edit-dialog");
const replacement = byId("replacement");
const save = byId("save");
const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "medium" });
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
  kind.replaceChildren(new Option("전체", ""), ...kinds.map((value) => new Option(value, value)));
  if (kinds.includes(selected)) kind.value = selected;
}

const KO = { confirmed: "확정", proposed: "제안", dropped: "폐기", shared: "공유", private_to_agent: "에이전트 전용", user_said: "사용자가 말함", inferred: "추론", read: "읽음", write: "기록", delete: "삭제", owner: "사용자" };
const ko = (value) => KO[value] ?? value;

function memoryRow(memory) {
  const row = node("li", "");
  const heading = node("div", "", "row-head");
  const badge = node("span", ko(memory.status), "badge");
  badge.dataset.state = memory.status;
  heading.append(node("strong", memory.kind), badge);
  row.append(heading, node("p", memory.text, "memory-text"));
  if (memory.as_of) row.append(node("span", `기준 날짜: ${memory.as_of}`, "metadata as-of"));
  const meta = node("span", `${ko(memory.scope)} · ${ko(memory.source)} · `, "metadata");
  const memoryById = new Map(memories.map((row) => [row.id, row]));
  let origin = memory;
  const seen = new Set();
  while (origin.supersedes && memoryById.has(origin.supersedes) && !seen.has(origin.id)) {
    seen.add(origin.id);
    origin = memoryById.get(origin.supersedes);
  }
  const isOwner = String(memory.author_agent).toLowerCase() === "owner";
  const fromAgent = isOwner && String(origin.author_agent).toLowerCase() !== "owner";
  const writer = fromAgent ? origin.author_agent : memory.author_agent;
  const author = node("span", fromAgent ? `${writer} 작성` : ko(writer), "who");
  author.dataset.agent = String(writer ?? "").toLowerCase();
  meta.append(author);
  if (fromAgent) {
    const previous = memoryById.get(memory.supersedes);
    meta.append(` · 사용자 ${previous?.source === "inferred" ? "확정" : "수정"}`);
  }
  row.append(meta);
  row.append(node("span", `ID: ${memory.id}`, "metadata"));
  if (memory.supersedes) row.append(node("span", `이전 기억: ${memory.supersedes}`, "metadata"));
  if (memory.status !== "dropped") {
    const button = node("button", memory.status === "proposed" ? "확정" : "수정", "memory-actions");
    button.type = "button";
    button.addEventListener("click", () => {
      editing = memory;
      replacement.value = memory.text;
      byId("as-of").value = memory.as_of ?? "";
      dialog.showModal();
    });
    const remove = node("button", "삭제", "memory-actions danger");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (!confirm("이 기억을 삭제할까요? 에이전트가 더 이상 이 기억을 쓰지 않습니다.")) return;
      remove.disabled = true;
      try {
        const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/owner-edit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", memory_id: memory.id }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "삭제하지 못했습니다.");
        memories = memories.map((row) => row.id === memory.id ? { ...row, status: "dropped" } : row);
        renderMemories();
      } catch (error) {
        alert(error.message);
        remove.disabled = false;
      }
    });
    const actions = node("div", "", "row-actions");
    actions.append(button, remove);
    row.append(actions);
  }
  return row;
}

function matchesSearch(row) {
  const query = byId("search").value.trim().toLowerCase();
  return !query || `${row.kind} ${row.text} ${row.author_agent}`.toLowerCase().includes(query);
}

function renderMemories() {
  const rows = memories.filter((row) =>
    (!scope.value || row.scope === scope.value) &&
    (status.value ? row.status === status.value : row.status !== "dropped") &&
    (!kind.value || row.kind === kind.value) &&
    matchesSearch(row)
  );
  byId("memories").replaceChildren(...rows.map(memoryRow));
  notice("memory-state", rows.length ? "" : "조건에 맞는 기억이 없어요.");
}

function activityRow(event) {
  const row = node("li", "");
  const heading = node("div", "", "row-head");
  const isOwner = String(event.agent ?? "").toLowerCase() === "owner";
  const who = node("strong", isOwner && event.operation === "write" ? "사용자가 수정" : isOwner && event.operation === "delete" ? "사용자가 삭제" : ko(event.agent), "who");
  who.dataset.agent = String(event.agent ?? "").toLowerCase();
  const op = node("span", ko(event.operation), "badge");
  op.dataset.state = event.operation;
  heading.append(who, op);
  const time = node("time", dateFormat.format(new Date(event.accessed_at)), "metadata");
  time.dateTime = event.accessed_at;
  row.append(heading, time);
  row.append(node("span", `결과 ${event.result_count}건`, "metadata"));
  if (event.memory_id) row.append(node("span", `기억: ${event.memory_id}`, "metadata"));
  return row;
}

function addActivity(events) {
  for (const event of events) activity.set(event.id, event);
  const rows = [...activity.values()].sort((a, b) => b.id - a.id).slice(0, feedLimit);
  activity = new Map(rows.map((event) => [event.id, event]));
  byId("feed").replaceChildren(...rows.map(activityRow));
  notice("feed-state", rows.length ? "" : "아직 기록이 없어요. 에이전트가 기억을 읽거나 쓰면 여기에 바로 나타납니다.");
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
      notice("memory-state", "기억을 불러오지 못했습니다.");
      return;
    }
    memories = data;
    setKinds();
    renderMemories();
  }

  async function loadActivity() {
    const { data, error } = await supabase.from("access_log").select("*").order("id", { ascending: false }).limit(feedLimit);
    if (error) {
      notice("feed-state", "활동을 불러오지 못했습니다.");
      return;
    }
    addActivity(data);
  }

  for (const select of [scope, status, kind]) select.addEventListener("change", renderMemories);
  byId("search").addEventListener("input", renderMemories);
  byId("cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    editing = undefined;
    notice("edit-state", "");
  });
  byId("edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!editing || save.disabled) return;
    save.disabled = true;
    notice("edit-state", "저장 중…");
    try {
      const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/owner-edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memory_id: editing.id, kind: editing.kind, text: replacement.value, as_of: byId("as-of").value || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "저장하지 못했습니다.");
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
        connection("실시간", "live");
        void loadMemories();
        void loadActivity();
      } else {
        connection("오프라인", "offline");
      }
    })
    .subscribe((state) => {
      if (state === "SUBSCRIBED") {
        connection("연결 중", "connecting");
      } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(state)) {
        connection("오프라인", "offline");
      }
    });
  void loadMemories();
  void loadActivity();
}

main().catch((error) => {
  connection("오프라인", "offline");
  notice("setup", error.message);
  notice("memory-state", "기억을 볼 수 없습니다.");
  notice("feed-state", "활동을 볼 수 없습니다.");
});
