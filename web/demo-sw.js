/* rpi Web demo — scripted stand-in for the rpi-web service, running in a Service Worker.
 *
 * The page that talks to this worker is the unmodified rpi-web frontend build
 * (see tools/build-web.mjs). Everything here is placeholder data: projects,
 * sessions, models, providers, tool output and replies are invented for the
 * demo. No request ever leaves the browser.
 *
 * Response shapes mirror the service: recorded from the real API and cross-
 * checked against the frontend's own e2e fixtures in packages/rpi-web/frontend/e2e.
 */
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const PREFIX = `${BASE}/api/v1`;

const now = Date.now();
const MIN = 60_000;
const ENTRY = (n) => `e-${String(n).padStart(12, "0")}`;

// ---------------------------------------------------------------- catalog (all fictional)
const PROVIDER = "sample-provider";
const MODELS = [
  { id: "sample/reasoner", name: "sample/reasoner", api: "openai-completions", provider: PROVIDER, baseUrl: "http://127.0.0.1:9999/v1", reasoning: true, input: ["text"], contextWindow: 200000, maxTokens: 32000 },
  { id: "sample/reasoner-mini", name: "sample/reasoner-mini", api: "openai-completions", provider: PROVIDER, baseUrl: "http://127.0.0.1:9999/v1", reasoning: true, input: ["text"], contextWindow: 128000, maxTokens: 16000 },
  { id: "sample/fast", name: "sample/fast", api: "openai-completions", provider: PROVIDER, baseUrl: "http://127.0.0.1:9999/v1", reasoning: false, input: ["text"], contextWindow: 64000, maxTokens: 8000 },
  { id: "sample/vision", name: "sample/vision", api: "openai-completions", provider: "other-provider", baseUrl: "http://127.0.0.1:9998/v1", reasoning: false, input: ["text", "image"], contextWindow: 100000, maxTokens: 8000 },
];
const LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh"];
const TOOLS = ["read", "bash", "edit", "write", "grep", "find", "ls", "docs", "websearch", "webfetch", "delegate_task", "todo", "durable", "workflow", "compact", "sessions", "github", "notes", "ask", "plan", "spreadsheet", "speech", "nodes", "goals", "codegraph", "skills", "memory", "timer", "branch", "diff", "test", "lint", "translate", "summarize", "diagram", "calc", "cron", "search"];
const ACTIVE_TOOLS = ["read", "bash", "edit", "write", "grep", "find", "ls", "docs", "websearch", "delegate_task", "todo", "compact", "notes", "ask"];
const COMMANDS = ["get_state", "get_context_files", "get_context_inventory", "get_durable_state", "durable_mutate", "get_durable_request", "get_durable_runs", "get_session_display", "set_session_display", "get_changelog", "set_session_name", "get_commands", "list_package_commands", "execute_command", "get_tool_program_branch", "get_messages", "get_message_summaries", "get_message_window", "get_tool_program_children", "get_history", "get_session_tree", "get_session_branch", "append_entry", "get_stats", "get_branch_overview", "get_queue", "queue_message", "cancel_queued", "clear_queue", "get_reclaimed_draft", "release_session_export", "start_session_export", "read_session_export"];
const ACTIONS = ["history", "queue", "queue_status", "fork", "clone", "stats", "history_mutation", "provider_auth", "session_metadata", "session_bulk_metadata", "projects", "create_project", "session_organization", "files", "git_diff"];
const CAPABILITIES = {
  protocol: "rpi", version: "demo", hostVersion: "demo", piCompatibilityTarget: "demo",
  supportedCommands: [...COMMANDS, "prompt", "abort", "stop_run", "compact", "set_model", "set_thinking_level", "set_active_tools", "get_available_models", "get_available_thinking_levels", "get_available_tools", "get_auth_status", "set_api_key", "navigate", "set_session_name"],
  supportedActions: ACTIONS, optionalCommands: [], optionalActions: [],
  autoName: false, parityComplete: true, sessionWebSocket: false, sessionPush: false, sessionIdleTimeoutSeconds: null, semantics: {}, limits: {},
};
const PROJECTS = [
  { id: "project-api", name: "demo-api", path: "/workspace/demo-api", archived: false, worktrees: [], readRoots: ["/workspace"] },
  { id: "project-app", name: "demo-app", path: "/workspace/demo-app", archived: false, worktrees: ["/workspace/.worktrees/demo-app-ui"], readRoots: ["/workspace"] },
  { id: "project-docs", name: "demo-docs", path: "/workspace/demo-docs", archived: false, worktrees: [], readRoots: ["/workspace"] },
];

// ---------------------------------------------------------------- transcript authoring
const usage = (input, output, cacheRead = 0) => ({
  input, output, cacheRead, cacheWrite: 0, reasoning: Math.round(output * 0.4),
  totalTokens: input + output + cacheRead,
  cost: { input: +(input * 3e-7).toFixed(8), output: +(output * 9e-7).toFixed(8), cacheRead: +(cacheRead * 3e-8).toFixed(8), cacheWrite: 0, total: +((input * 3e-7) + (output * 9e-7) + (cacheRead * 3e-8)).toFixed(8) },
});
const text = (t) => ({ type: "text", text: t });
const think = (t) => ({ type: "thinking", thinking: t });
const call = (id, name, args, ms) => ({ type: "toolCall", id, name, arguments: args, webTiming: { elapsedMs: ms, running: false } });
const say = (id, blocks, stop = "stop", u = usage(4200, 310, 18000)) => ({ kind: "assistant", role: "assistant", content: blocks, api: "openai-completions", provider: PROVIDER, model: MODELS[0].id, responseModel: MODELS[0].id, responseId: `r-${id}`, usage: u, stopReason: stop, rawStopReason: stop === "stop" ? "stop" : "tool_calls", timestamp: now - 52 * MIN });
const tool = (callId, name, out, ms, isError = false, details) => ({ kind: "tool_result", role: "toolResult", toolCallId: callId, toolName: name, content: [{ type: "text", text: out }], ...(details ? { details } : {}), isError, timestamp: now - 52 * MIN, webTiming: { elapsedMs: ms, running: false } });
const user = (t) => ({ role: "user", content: [text(t)], timestamp: now - 53 * MIN });

// Each script: [user prompt, assistant, tool results, assistant, ...]
const TURNS = {
  login: [
    "The login page returns 401 for every user since this morning. Find the cause and fix it.",
    say("a1", [think("The login page started failing this morning, so the regression is in a recent change. I'll read the auth handler, check what changed in it, then reproduce the failure with the test suite before editing anything."), call("c1", "read", { path: "src/auth/login.rs" }, 12)], "toolCall", usage(5100, 96, 21000)),
    tool("c1", "read", "use crate::session::{Session, SessionStore};\n\npub async fn login(req: LoginRequest, store: &SessionStore) -> Result<Session, AuthError> {\n    let user = store.find_user(&req.email).await?;\n    verify_password(&user, &req.password)?;\n    let session = Session::new(&user.id, SESSION_TTL);\n    store.put(session).await\n}", 18),
    say("a2", [call("c2", "bash", { command: "git log --oneline -8 -- src/auth/login.rs" }, 9)], "toolCall", usage(8800, 44, 24000)),
    tool("c2", "bash", "a1f2c3d auth: rotate refresh tokens on login\n9e8d7c6 session: shorten TTL to 15m\nc0ddba9 auth: add rate limiter", 310, false, { exit_code: 0 }),
    say("a3", [call("c3", "bash", { command: "cargo test -p demo-api auth" }, 11)], "toolCall", usage(9100, 38, 25000)),
    tool("c3", "bash", "test auth::login::rejects_wrong_password ... ok\ntest auth::login::rejects_expired_token ... ok\ntest auth::login::issues_session_for_valid_user ... FAILED\n\n---- issues_session_for_valid_user stdout ----\npanicked at 'called `Result::unwrap()` on an `Err` value: Expired'\n\nfailures:\n    auth::login::issues_session_for_valid_user\n\ntest result: FAILED. 2 passed; 1 failed; 0 ignored", 2400, true, { exit_code: 101 }),
    say("a4", [think("The test fails with `Expired` while issuing a brand-new session. `SESSION_TTL` was shortened to 15 minutes in 9e8d7c6, but the TTL constant is still expressed in seconds, so the session is already expired at creation. I'll correct the unit and keep the 15 minute intent."), call("c4", "edit", { path: "src/auth/login.rs", old_string: "const SESSION_TTL: Duration = Duration::from_secs(15 * MINUTES);", new_string: "const SESSION_TTL: Duration = Duration::from_mins(15);" }, 7)], "toolCall", usage(13200, 61, 31000)),
    tool("c4", "edit", "The file src/auth/login.rs has been updated.", 6),
    say("a5", [call("c5", "bash", { command: "cargo test -p demo-api auth" }, 14)], "toolCall", usage(14000, 33, 32000)),
    tool("c5", "bash", "test auth::login::rejects_wrong_password ... ok\ntest auth::login::rejects_expired_token ... ok\ntest auth::login::issues_session_for_valid_user ... ok\n\ntest result: ok. 3 passed; 0 failed; 0 ignored", 2600, false, { exit_code: 0 }),
    say("a6", [text("**Root cause.** Commit `9e8d7c6` shortened `SESSION_TTL` to 15 minutes but left the value in **seconds**, so every freshly issued session was born expired and the login call looked like a 401.\n\n**Change.** `src/auth/login.rs` now builds the TTL with `Duration::from_mins(15)`, which keeps the intended 15 minute lifetime.\n\n| Check | Result |\n| --- | --- |\n| `cargo test -p demo-api auth` | 3 passed |\n| `cargo clippy -p demo-api -- -D warnings` | clean |\n\nNo other code path depends on the old value; refresh tokens are unaffected because they carry their own TTL.")], "stop", usage(16800, 214, 34000)),
  ],
  review: [
    "Review the working tree changes and tell me what you'd fix before merging.",
    say("b1", [call("d1", "bash", { command: "git status --short && git diff --stat" }, 16)], "toolCall", usage(3900, 52, 12000)),
    tool("d1", "bash", " M src/http/router.rs\n M src/http/router_test.rs\n?? docs/rate-limit.md\n\n src/http/router.rs      | 41 +++++++++++++++++++++++++----\n src/http/router_test.rs |  9 +++++++\n 2 files changed, 50 insertions(+), 3 deletions(-)", 48, false, { exit_code: 0 }),
    say("b2", [call("d2", "bash", { command: "git diff -- src/http/router.rs" }, 12)], "toolCall", usage(4600, 40, 13000)),
    tool("d2", "bash", "@@ -88,6 +88,21 @@ pub fn router(state: AppState) -> Router {\n+    let limiter = RateLimiter::new(100);\n+    router.route_layer(middleware::from_fn_with_state(\n+        limiter,\n+        limit_requests,\n+    ))\n+    .route_layer(middleware::from_fn(limit_requests))\n@@ -140,7 +155,7 @@\n-    let handler = state.pool.acquire().await?;\n+    let handler = state.pool.acquire().await.unwrap();", 55, false, { exit_code: 0 }),
    say("b3", [text("Two changes are worth fixing before merge:\n\n- **Duplicate rate-limit layer** — `router.rs:92` registers `limit_requests` twice (once with the limiter state, once without). The second layer runs with a default limiter, so the configured limit of 100 is never applied. Remove the bare `.route_layer(...)` call.\n- **`unwrap()` on pool acquire** — `router.rs:158` turns a transient pool exhaustion into a process panic. Return the error instead, as the surrounding handlers do.\n\nThe rest reads well: the test in `router_test.rs` covers the 429 path, and `docs/rate-limit.md` documents the limit. Once those two lines are fixed this is ready to merge.")], "stop", usage(6100, 240, 15000)),
  ],
  refactor: [
    "Refactor the retry helper so callers don't have to build the backoff policy by hand.",
    say("f1", [call("g1", "grep", { pattern: "RetryPolicy::new", path: "src" }, 20)], "toolCall", usage(3500, 35, 9000)),
    tool("g1", "grep", "src/jobs/worker.rs:44:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));\nsrc/mail/sender.rs:19:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));\nsrc/webhooks/dispatch.rs:71:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));\n\n3 matches in 3 files", 34),
    say("f2", [call("g2", "read", { path: "src/retry.rs" }, 8)], "toolCall", usage(4100, 30, 10000)),
    tool("g2", "read", "pub struct RetryPolicy {\n    pub attempts: u32,\n    pub backoff: Backoff,\n}\n\nimpl RetryPolicy {\n    pub fn new(attempts: u32, backoff: Backoff) -> Self {\n        Self { attempts, backoff }\n    }\n}", 11),
    say("f3", [call("g3", "edit", { path: "src/retry.rs", old_string: "    pub fn new(attempts: u32, backoff: Backoff) -> Self {\n        Self { attempts, backoff }\n    }", new_string: "    pub fn new(attempts: u32, backoff: Backoff) -> Self {\n        Self { attempts, backoff }\n    }\n\n    /// Three attempts with a 250 ms exponential backoff: the policy every\n    /// outbound call in this crate used to build by hand.\n    pub fn standard() -> Self {\n        Self::new(3, Backoff::Exponential(250))\n    }" }, 9), call("g4", "edit", { path: "src/jobs/worker.rs", old_string: "RetryPolicy::new(3, Backoff::Exponential(250))", new_string: "RetryPolicy::standard()" }, 5), call("g5", "edit", { path: "src/mail/sender.rs", old_string: "RetryPolicy::new(3, Backoff::Exponential(250))", new_string: "RetryPolicy::standard()" }, 5), call("g6", "edit", { path: "src/webhooks/dispatch.rs", old_string: "RetryPolicy::new(3, Backoff::Exponential(250))", new_string: "RetryPolicy::standard()" }, 5)], "toolCall", usage(5900, 150, 12000)),
    tool("g3", "edit", "The file src/retry.rs has been updated.", 4),
    tool("g4", "edit", "The file src/jobs/worker.rs has been updated.", 4),
    tool("g5", "edit", "The file src/mail/sender.rs has been updated.", 4),
    tool("g6", "edit", "The file src/webhooks/dispatch.rs has been updated.", 4),
    say("f4", [call("g7", "bash", { command: "cargo clippy --workspace -- -D warnings && cargo test -p demo-api retry" }, 40)], "toolCall", usage(7400, 44, 14000)),
    tool("g7", "bash", "    Checking demo-api v0.4.2 (/workspace/demo-api)\n    Finished `dev` profile [unoptimized] in 4.1s\n\nrunning 6 tests\ntest retry::policy::standard_matches_previous_defaults ... ok\ntest retry::policy::honours_attempt_limit ... ok\n...\ntest result: ok. 6 passed; 0 failed; 0 ignored", 5200, false, { exit_code: 0 }),
    say("f5", [text("Done. `RetryPolicy::standard()` is the single definition of the 3 × 250 ms exponential policy, and the three call sites (`jobs/worker.rs`, `mail/sender.rs`, `webhooks/dispatch.rs`) use it.\n\n```rust\npub fn standard() -> Self {\n    Self::new(3, Backoff::Exponential(250))\n}\n```\n\n`cargo clippy --workspace -- -D warnings` is clean and the 6 retry tests pass, including a new one that pins the policy to the previous literal values.")], "stop", usage(8200, 190, 16000)),
  ],
  skill: [
    "Use the release-notes skill to draft notes for the latest tag.",
    say("k1", [call("h1", "bash", { command: "rpi skill run release-notes -- --from v0.4.1 --to v0.4.2" }, 30)], "toolCall", usage(2900, 48, 6000)),
    tool("h1", "bash", "Loaded skill release-notes (revision 3)\nCollecting commits v0.4.1..v0.4.2: 18 commits\nReading CHANGELOG.md … 3 unreleased sections\nDraft written to .rpi/out/release-notes-0.4.2.md", 1400, false, { exit_code: 0 }),
    say("k2", [call("h2", "read", { path: ".rpi/out/release-notes-0.4.2.md" }, 10)], "toolCall", usage(3600, 36, 7000)),
    tool("h2", "read", "## v0.4.2\n\n### Added\n- Rate limiting for the public HTTP API (`RATE_LIMIT_PER_MINUTE`)\n- `--dry-run` flag for the migration command\n\n### Fixed\n- Login no longer fails when the session TTL is shorter than one hour\n\n### Changed\n- Retry policy for outbound calls is now defined in one place", 13),
    say("k3", [text("Here is the draft from the `release-notes` skill, grouped from the 18 commits between `v0.4.1` and `v0.4.2`:\n\n### Added\n- Rate limiting for the public HTTP API, configurable with `RATE_LIMIT_PER_MINUTE`\n- `--dry-run` flag for the migration command\n\n### Fixed\n- Login no longer fails when the session TTL is shorter than one hour\n\n### Changed\n- The retry policy for outbound calls is now defined in one place\n\nIt is saved at `.rpi/out/release-notes-0.4.2.md`. The three commits that only touch CI configuration were left out; tell me if you want an \"Internal\" section for them.")], "stop", usage(4300, 170, 8000)),
  ],
};

// ---------------------------------------------------------------- sessions
const SESSIONS = [
  { sessionId: "session-login", projectId: "project-api", title: "Look at the login flow and find bugs", pinned: true, archived: false, tags: ["bug"], script: "login", createdAt: now - 53 * MIN, updatedAt: now - 51 * MIN, lastTurnEndedAt: now - 51 * MIN, lastSeq: 4 },
  { sessionId: "session-review", projectId: "project-api", title: "Review working tree changes", pinned: false, archived: false, tags: ["review"], script: "review", createdAt: now - 190 * MIN, updatedAt: now - 186 * MIN, lastTurnEndedAt: now - 186 * MIN, lastSeq: 7 },
  { sessionId: "session-retry", projectId: "project-api", title: "Simplify the retry helper", pinned: false, archived: false, tags: ["refactor"], script: "refactor", createdAt: now - 26 * 60 * MIN, updatedAt: now - 25 * 60 * MIN, lastTurnEndedAt: now - 25 * 60 * MIN, lastSeq: 14 },
  { sessionId: "session-notes", projectId: "project-docs", title: "Draft release notes for v0.4.2", pinned: false, archived: false, tags: [], script: "skill", createdAt: now - 2 * 864e5, updatedAt: now - 2 * 864e5 + 40 * MIN, lastTurnEndedAt: now - 2 * 864e5 + 40 * MIN, lastSeq: 5 },
  { sessionId: "session-empty", projectId: "project-app", title: null, pinned: false, archived: false, tags: [], script: null, createdAt: now - 3 * MIN, updatedAt: now - 3 * MIN, lastTurnEndedAt: null, lastSeq: 0 },
  { sessionId: "session-archived", projectId: "project-docs", title: "Outline the getting-started guide", pinned: false, archived: true, tags: ["docs"], script: null, createdAt: now - 9 * 864e5, updatedAt: now - 9 * 864e5, lastTurnEndedAt: now - 9 * 864e5, lastSeq: 3 },
].map((s) => ({ deleting: false, error: null, parentSessionId: null, forkEntryId: null, relation: null, latestSettlement: null, status: "ready", ...s }));

const shortId = (id) => id.replace(/^session-/, "").replace(/^./, (c) => c.toUpperCase());
function entriesOf(s) {
  if (!s?.script || !TURNS[s.script]) return [];
  const turn = TURNS[s.script]; const out = []; let n = 100;
  for (const item of turn) out.push(typeof item === "string" ? { ...user(item), entryId: ENTRY(n++) } : { ...item, entryId: ENTRY(n++) });
  return out;
}

// ---------------------------------------------------------------- live state
const run = { seq: 1000, active: {}, timers: new Set(), log: [] };
const state = { activeTools: [...ACTIVE_TOOLS], perSession: {} };
for (const s of SESSIONS) state.perSession[s.sessionId] = { model: MODELS[0].id, thinking: "medium", tokens: s.script ? 24000 : 0 };
const readSession = (id) => state.perSession[id] ?? (state.perSession[id] = { model: MODELS[0].id, thinking: "medium", tokens: 0 });
const queue = {}; for (const s of SESSIONS) queue[s.sessionId] = [];
const extra = {};
const log = (line) => { run.log.push(line); if (run.log.length > 400) run.log.shift(); };

// ---------------------------------------------------------------- helpers
const ok = (data, command) => ({ type: "response", command, success: true, data });
const err = (command, error) => ({ type: "response", command, success: false, error });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const contextOf = (tokens) => { const window = 200000; return { tokens, window, threshold: Math.round(window * 0.85), percent: +((100 * tokens) / window).toFixed(1), reserveTokens: 20000, keepRecentTokens: 12000, compactionEnabled: true, estimated: false, trailingTokens: 0 }; };
function fullEntries(id) { const s = SESSIONS.find((x) => x.sessionId === id); return [...entriesOf(s), ...(extra[id] ?? [])]; }
function statsOf(id) {
  const entries = fullEntries(id);
  let input = 0, output = 0, cacheRead = 0, cost = 0;
  for (const e of entries) if (e.usage) { input += e.usage.input; output += e.usage.output; cacheRead += e.usage.cacheRead; cost += e.usage.cost.total; }
  return { messageCount: entries.filter((e) => e.role === "user" || e.role === "assistant").length, operationCount: entries.filter((e) => e.role === "user").length, retryCount: 0, compactionCount: 0, resumeCount: 0, operationCounts: { compaction: 0, operation_finished: 1, retry_pending: 0, run: 1 }, provider: PROVIDER, modelId: readSession(id).model, cachedTokens: cacheRead, uncachedTokens: input, totalTokens: input + output + cacheRead, costTotal: +cost.toFixed(6), cacheHitRatio: cacheRead ? +(cacheRead / (cacheRead + input)).toFixed(3) : null, input, output, cacheRead, cacheWrite: 0, cost: +cost.toFixed(6) };
}
function summary(s) { const { script, ...rest } = s; return { ...rest, status: run.active[s.sessionId] ? "running" : "ready" }; }
const frame = (name, data, id) => `${id !== undefined ? `id: ${id}\n` : ""}event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

// ---------------------------------------------------------------- streams
const streams = new Map(); // sessionId -> controller
function openStream(id) {
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) { streams.set(id, controller); controller.enqueue(enc.encode(": connected\n\n")); },
    cancel() { if (streams.get(id)) streams.delete(id); },
  }), { status: 200, headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
let liveController = null;
function openLive() {
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) { liveController = controller; controller.enqueue(enc.encode(": live\n\n")); },
    cancel() { liveController = null; },
  }), { status: 200, headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
function announceSessions() { try { liveController?.enqueue(new TextEncoder().encode(frame("sessions_changed", { type: "sessions_changed" }))); } catch {} }
function emit(id, name, data) {
  const c = streams.get(id); if (!c) return false;
  run.seq += 1; try { c.enqueue(new TextEncoder().encode(frame(name, data, run.seq))); return true; } catch { streams.delete(id); return false; }
}
function later(ms, fn) { const t = setTimeout(() => { run.timers.delete(t); fn(); }, ms); run.timers.add(t); return t; }

// ---------------------------------------------------------------- scripted turn
function startTurn(id, message) {
  const s = SESSIONS.find((x) => x.sessionId === id);
  const key = message.trim();
  const script = Object.keys(TURNS).find((k) => TURNS[k][0] === key) ?? s?.script ?? "login";
  const turn = TURNS[script];
  const list = [];
  const userEntry = { ...user(key), entryId: `live-${Date.now()}`, timestamp: Date.now() };
  list.push(["agent_start", { type: "agent_start" }, 300]);
  list.push(["message_start", { type: "message_start", messageId: userEntry.entryId, message: { role: "user", content: [text(key)] } }, 60]);
  list.push(["message_end", { type: "message_end", messageId: userEntry.entryId, message: userEntry }, 60]);
  const pending = [];
  for (const item of turn.slice(1)) {
    if (item.role === "assistant") {
      const aid = item.entryId; const thinkB = item.content.find((b) => b.type === "thinking"); const rest = item.content.filter((b) => b.type !== "thinking");
      list.push(["message_start", { type: "message_start", messageId: aid, message: { role: "assistant", content: [] } }, 650]);
      if (thinkB) {
        const w = thinkB.thinking.split(" ");
        for (let n = 4; n < w.length; n += 8) list.push(["message_update", { type: "message_update", messageId: aid, message: { role: "assistant", content: [{ type: "thinking", thinking: w.slice(0, n).join(" ") }] } }, 220]);
        list.push(["message_update", { type: "message_update", messageId: aid, message: { role: "assistant", content: [thinkB] } }, 300]);
      }
      for (const b of rest) if (b.type === "text") {
        const w = b.text.split(" ");
        for (let n = 6; n < w.length; n += 12) list.push(["message_update", { type: "message_update", messageId: aid, message: { role: "assistant", content: [thinkB, { type: "text", text: w.slice(0, n).join(" ") }] } }, 75]);
      }
      list.push(["message_end", { type: "message_end", messageId: aid, message: { ...item, timestamp: Date.now() } }, 200]);
      for (const b of rest) if (b.type === "toolCall") pending.push({ call: b, result: turn.find((r) => r.toolCallId === b.id) });
    } else if (item.role === "toolResult") {
      const p = pending.shift(); if (!p) continue;
      list.push(["tool_execution_start", { type: "tool_execution_start", toolCallId: p.call.id, toolName: p.call.name, args: p.call.arguments, webTiming: { elapsedMs: 0, running: true } }, 140]);
      list.push(["tool_execution_end", { type: "tool_execution_end", toolCallId: p.call.id, toolName: p.call.name, isError: !!item.isError, result: { content: item.content, details: item.details }, webTiming: { elapsedMs: item.webTiming.elapsedMs, running: false } }, p.call.name === "bash" ? 1200 : 700]);
      list.push(["__append", { entry: { ...item, timestamp: Date.now() } }, 0]);
    }
  }
  list.push(["__append", { user: userEntry }, 0]);
  list.push(["agent_settled", { type: "agent_settled", outcome: "completed", runId: `run-${Date.now()}` }, 500]);
  return list;
}
function scheduleTurn(id, message) {
  const list = startTurn(id, message); const token = (run.active[id] = {}); let t = 150;
  for (const [name, data, delay] of list) {
    t += delay;
    later(t, () => {
      if (run.active[id] !== token) return;
      if (name === "__append") { if (data.user) (extra[id] ??= []).push(data.user); if (data.entry) (extra[id] ??= []).push(data.entry); readSession(id).tokens += 500; return; }
      emit(id, name, data);
    });
  }
  later(t + 80, () => { if (run.active[id] === token) { delete run.active[id]; log(`${shortId(id)} settled`); } });
}
function abortTurn(id) {
  if (!run.active[id]) return false;
  delete run.active[id]; for (const t of run.timers) clearTimeout(t); run.timers.clear();
  emit(id, "agent_settled", { type: "agent_settled", outcome: "aborted", aborted: true, runId: `run-${Date.now()}` });
  log(`${shortId(id)} aborted`); return true;
}

// ---------------------------------------------------------------- auth
const auth = { required: true, authenticated: false };

// ---------------------------------------------------------------- router
function route(method, path, params, body) {
  const seg = path.split("/").filter(Boolean); // ["sessions", id, rest...]
  const sid = seg[0] === "sessions" ? seg[1] : undefined;

  if (path === "/auth") {
    if (method === "POST") { if (String(body?.password ?? "").trim()) { auth.authenticated = true; log("signed in"); return json(200, auth); } log("sign-in rejected"); return json(401, { error: "Enter any password", code: "unauthorized" }); }
    if (method === "DELETE") { auth.authenticated = false; log("signed out"); return json(200, auth); }
    return json(200, auth);
  }
  if (!auth.authenticated) return json(401, { error: "Not authenticated", code: "unauthorized" });

  if (path === "/capabilities") return json(200, CAPABILITIES);
  if (path === "/projects" && method === "GET") return json(200, { projects: PROJECTS, defaultProjectId: "project-api", projectsRoot: "/workspace" });
  if (path === "/projects" && method === "POST") {
    const name = String(body?.name ?? "project").trim() || "project";
    const p = { id: `project-${Math.random().toString(36).slice(2, 8)}`, name, path: body?.path || `/workspace/${name}`, archived: false, worktrees: [], readRoots: ["/workspace"] };
    PROJECTS.unshift(p); log(`project created: ${name}`); return json(201, { project: p });
  }
  if (path === "/project-folders") return json(200, { root: "/workspace", path: params.get("path") ?? "", folders: PROJECTS.map((p) => ({ name: p.name, path: p.path })) });
  if (path === "/sessions" && method === "GET") {
    let list = SESSIONS.map(summary);
    if (params.get("projectId")) list = list.filter((s) => s.projectId === params.get("projectId"));
    if (params.get("tag")) list = list.filter((s) => s.tags.includes(params.get("tag")));
    if (params.get("status")) list = list.filter((s) => s.status === params.get("status"));
    for (const k of ["archived", "pinned"]) { const v = params.get(k); if (v !== null && v !== "") list = list.filter((s) => String(s[k]) === v); }
    if (params.get("q")) { const n = params.get("q").toLowerCase(); list = list.filter((s) => (s.title ?? "").toLowerCase().includes(n)); }
    return json(200, { sessions: list });
  }
  if (path === "/sessions" && method === "POST") {
    const id = `session-${Math.random().toString(36).slice(2, 8)}`;
    SESSIONS.unshift({ sessionId: id, projectId: body?.projectId ?? "project-api", title: null, status: "ready", createdAt: Date.now(), updatedAt: Date.now(), pinned: false, archived: false, tags: [], lastSeq: 0, error: null, parentSessionId: null, forkEntryId: null, relation: null, latestSettlement: null, lastTurnEndedAt: null, deleting: false });
    state.perSession[id] = { model: MODELS[0].id, thinking: "medium", tokens: 0 }; queue[id] = [];
    log("session created"); return json(201, { sessionId: id, status: "ready" });
  }
  if (path === "/sessions/metadata/batch" && method === "POST") {
    const updated = [], updatedSessions = [], skipped = [];
    for (const id of body?.sessionIds ?? []) {
      const s = SESSIONS.find((x) => x.sessionId === id);
      if (!s) { skipped.push({ sessionId: id, code: "not_found", error: "missing" }); continue; }
      Object.assign(s, body.patch ?? {}); if (body.patch?.archived === false) s.updatedAt = Date.now();
      updated.push(id); updatedSessions.push({ sessionId: id, pinned: !!s.pinned, archived: !!s.archived, tags: s.tags });
    }
    return json(200, { updated, updatedSessions, skipped });
  }
  if (path === "/live/events") return openLive();
  if (path === "/tts") return json(501, { error: "Speech is not part of this demo" });

  if (seg[0] === "projects" && seg[1]) {
    const project = PROJECTS.find((p) => p.id === seg[1]); const rest = seg.slice(2).join("/"); const pid = seg[1];
    if (rest === "rename") { if (project) project.name = body?.name; return json(200, { project }); }
    if (rest === "metadata") { if (project) project.archived = !!body?.archived; return json(200, { project }); }
    if (rest === "git/status") return json(200, { isRepository: true, branch: pid === "project-app" ? "feature/rate-limit" : "main", isDetached: false, repositoryRoot: project?.path ?? "/workspace/x", isWorktree: false, worktreePath: null, files: [{ path: "src/http/router.rs", status: " M", staged: false, unstaged: true }, { path: "docs/rate-limit.md", status: "??", staged: false, unstaged: true }] });
    if (rest === "git/diff") return json(200, { path: params.get("path"), patch: `--- a/${params.get("path")}\n+++ b/${params.get("path")}\n@@ -1,3 +1,4 @@\n context line\n-removed line\n+added line\n+another added line\n` });
    if (rest === "files") {
      const dir = params.get("path") ?? "";
      const entries = dir === "src" ? [
        { name: "auth", path: "src/auth", kind: "directory", size: 0 },
        { name: "http", path: "src/http", kind: "directory", size: 0 },
        { name: "main.rs", path: "src/main.rs", kind: "file", size: 980 },
      ] : dir === "docs" ? [
        { name: "rate-limit.md", path: "docs/rate-limit.md", kind: "file", size: 2048 },
      ] : [
        { name: "src", path: "src", kind: "directory", size: 0 },
        { name: "docs", path: "docs", kind: "directory", size: 0 },
        { name: "README.md", path: "README.md", kind: "file", size: 1420 },
        { name: "Cargo.toml", path: "Cargo.toml", kind: "file", size: 310 },
      ];
      return json(200, { path: dir, entries });
    }
    if (rest === "file") {
      const p = params.get("path") ?? "";
      const content = p.endsWith(".toml")
        ? "[package]\nname = \"demo-api\"\nversion = \"0.4.2\"\n\n[dependencies]\ntokio = \"1\"\n"
        : p.endsWith(".rs")
          ? "fn main() {\n    // Entry point for the fictional demo-api service.\n    println!(\"demo-api ready\");\n}\n"
          : p.endsWith(".md")
            ? `# ${p}\n\nThis is a placeholder document in the rpi Web demo.\n`
            : `# ${project?.name ?? "demo"}\n\nA sample project used by the rpi web demo.\n`;
      return json(200, { path: p, content });
    }
    if (rest === "resources") return json(200, { version: 1, success: true, operation: "list", scope: params.get("scope") ?? "global", kind: null, name: null, data: { outcome: "observed", resources: [] } });
    if (rest === "upload") return json(201, { name: "notes.txt", path: ".rpi/uploads/notes.txt", size: 5 });
    return json(200, ok({}, "noop"));
  }
  if (seg[0] !== "sessions" || !sid) return json(200, ok({}, "noop"));

  const s = SESSIONS.find((x) => x.sessionId === sid);
  const rest = seg.slice(2).join("/");
  if (rest === "open" && method === "POST") return s ? json(200, summary(s)) : json(404, { error: "unknown session" });
  if (!s) return json(404, { error: "No live host for this session", code: "host_missing" });

  if (!rest) {
    if (method === "DELETE") { SESSIONS.splice(SESSIONS.indexOf(s), 1); log("session deleted"); return new Response(null, { status: 204 }); }
    return json(200, summary(s));
  }
  if (rest === "metadata") { Object.assign(s, body ?? {}); return json(200, { sessionId: sid, pinned: !!s.pinned, archived: !!s.archived, tags: s.tags ?? [] }); }
  if (rest === "rename") { s.title = body?.title ?? s.title; return json(200, { sessionId: sid, title: s.title ?? "" }); }
  if (rest === "snapshot") {
    const m = fullEntries(sid); const last = m.at(-1);
    return json(200, { sessionId: sid, supportedCommands: CAPABILITIES.supportedCommands, promptStreamingBehavior: "v1", status: run.active[sid] ? "running" : "ready", latestSettlement: null, pendingDialog: null, pendingDialogs: [],
      history: { records: last ? [{ id: `op-${sid}`, type: "operation_finished", seq: 4, runId: `run-${sid}`, outcome: "completed", timestamp: s.lastTurnEndedAt ?? now, result: { leafId: last.entryId, finalEntryId: last.entryId, assistantEntryId: last.entryId } }] : [], total: last ? 1 : 0, limit: 100, afterSeq: null, beforeSeq: null, firstSeq: 4, lastSeq: 4, hasMore: false, leafId: last?.entryId ?? null, openOperations: [] },
      lastSeq: run.seq, events: [], messages: m, total: m.length, truncated: false, firstId: m[0]?.entryId ?? null, lastId: last?.entryId ?? null, hasMore: false, leafId: last?.entryId ?? null, pendingResume: false, eventEpoch: `epoch-${sid}` });
  }
  if (rest === "events") return openStream(sid);
  if (rest === "socket") return json(501, { error: "websocket not available" });
  if (rest === "message-window") { const m = fullEntries(sid); return json(200, { messages: m, firstId: m[0]?.entryId ?? null, lastId: m.at(-1)?.entryId ?? null, nextBeforeId: null, nextAfterId: null, hasMoreBefore: false, hasMoreAfter: false, leafId: m.at(-1)?.entryId ?? null }); }
  if (rest === "message-summaries") {
    const users = fullEntries(sid).filter((e) => e.role === "user").map((e) => ({ entryId: e.entryId, role: "user", preview: e.content[0].text, timestamp: e.timestamp, hasImages: false }));
    return json(200, { filtered: true, role: "user", messages: users, firstId: users[0]?.entryId ?? null, lastId: users.at(-1)?.entryId ?? null, nextBeforeId: null, hasMore: false, leafId: users.at(-1)?.entryId ?? null });
  }
  if (rest === "run-timings/query") return json(200, { entries: [], page: { nextCursor: null, hasMore: false }, leafId: null });
  if (rest.startsWith("tool-program/")) return rest === "tool-program/events" ? new Response("", { headers: { "content-type": "text/event-stream" } }) : json(200, rest.endsWith("snapshot") ? { branches: [] } : { phases: [], children: [], nextCursor: null, hasMore: false });
  if (rest === "prompt") {
    const message = String(body?.message ?? "").trim();
    if (run.active[sid]) return json(409, { error: "A run is already active", code: "busy" });
    scheduleTurn(sid, message); log(`${shortId(sid)} → ${message.slice(0, 60)}`);
    return json(200, { type: "response", command: "prompt", success: true, data: { disposition: "started" } });
  }
  if (rest === "commands" && method === "POST") return command(s, body ?? {});
  return json(200, ok({}, "noop"));
}

function command(s, body) {
  const id = s.sessionId, per = readSession(id), type = body.type ?? "noop";
  switch (type) {
    case "get_state": return json(200, ok({ modelId: per.model, model: MODELS.find((m) => m.id === per.model)?.name ?? per.model, provider: PROVIDER, thinkingLevel: per.thinking, activeTools: state.activeTools, leafId: fullEntries(id).at(-1)?.entryId ?? null, context: contextOf(per.tokens), sessionId: id, sessionName: s.title, rpiVersion: "demo", activeOperation: run.active[id] ? { kind: "run" } : null, queue: { steering: [], followUp: [], steeringCount: 0, followUpCount: queue[id]?.length ?? 0, draftRecovery: 0 }, stats: statsOf(id) }, type));
    case "get_available_models": return json(200, ok({ models: MODELS }, type));
    case "get_available_thinking_levels": return json(200, ok({ levels: LEVELS }, type));
    case "get_available_tools": return json(200, ok({ tools: TOOLS, activeTools: state.activeTools, effectiveActiveTools: state.activeTools, toolsEditable: true }, type));
    case "get_auth_status": return json(200, ok({ providers: [{ provider: PROVIDER, ready: true, source: "env", status: "ready", oauth: false, oauthAvailable: false, saved: true }, { provider: "other-provider", ready: false, source: null, status: "missing_key", oauth: true, oauthAvailable: true, saved: false }] }, type));
    case "get_queue": return json(200, ok({ items: (queue[id] ?? []).filter((q) => body.includeCompleted || q.status === "queued"), count: (queue[id] ?? []).length, includeCompleted: !!body.includeCompleted }, type));
    case "get_stats": return json(200, ok(statsOf(id), type));
    case "get_branch_overview": { const st = statsOf(id); return json(200, ok({ messageCount: st.messageCount, thinkingLevel: per.thinking, model: [per.model], activeToolNames: state.activeTools, input: st.input, output: st.output, cacheRead: st.cacheRead, cacheWrite: 0, costTotal: st.costTotal, cacheHitRate: st.cacheHitRatio, contextTokens: per.tokens }, type)); }
    case "get_messages": { const m = fullEntries(id); return json(200, ok({ messages: m, total: m.length, truncated: false, limit: body.limit ?? m.length, firstId: m[0]?.entryId ?? null, lastId: m.at(-1)?.entryId ?? null, hasMore: false, beforeId: null, leafId: m.at(-1)?.entryId ?? null, pendingResume: false }, type)); }
    case "get_message_window": {
      const m = fullEntries(id);
      return json(200, ok({ messages: m, firstId: m[0]?.entryId ?? null, lastId: m.at(-1)?.entryId ?? null, nextBeforeId: null, nextAfterId: null, hasMoreBefore: false, hasMoreAfter: false, leafId: m.at(-1)?.entryId ?? null }, type));
    }
    case "get_message_summaries": {
      const users = fullEntries(id).filter((e) => e.role === "user").map((e) => ({ entryId: e.entryId, role: "user", preview: e.content[0].text, timestamp: e.timestamp, hasImages: false }));
      return json(200, ok({ filtered: true, role: "user", messages: users, firstId: users[0]?.entryId ?? null, lastId: users.at(-1)?.entryId ?? null, nextBeforeId: null, hasMore: false, leafId: users.at(-1)?.entryId ?? null }, type));
    }
    case "get_history": { const m = fullEntries(id); return json(200, ok({ records: m.length ? [{ id: `op-${id}`, type: "operation_finished", seq: 4, runId: `run-${id}`, outcome: "completed", timestamp: s.lastTurnEndedAt ?? now }] : [], total: m.length ? 1 : 0, limit: 100, hasMore: false, firstSeq: 4, lastSeq: 4, openOperations: [] }, type)); }
    case "get_session_branch": return json(200, ok({ leafId: fullEntries(id).at(-1)?.entryId ?? null, entries: [] }, type));
    case "get_session_tree": return json(200, ok({ roots: [], leafId: null }, type));
    case "get_context_files": return json(200, ok({ files: [{ path: "AGENTS.md", scope: "project", tokens: 812 }], agents: "AGENTS.md", skills: [] }, type));
    case "get_context_inventory": return json(200, ok({ files: [{ path: "AGENTS.md", kind: "agents", scope: "project", tokens: 812 }] }, type));
    case "get_resource_state": case "get_durable_state": case "get_durable_runs": case "get_durable_request": return json(200, ok({ runs: [], requests: [], items: [] }, type));
    case "get_session_display": return json(200, ok({ name: s.title }, type));
    case "set_session_display": case "set_session_name": s.title = body.name ?? body.title ?? s.title; log(`session renamed: ${s.title}`); return json(200, ok({ sessionId: id, title: s.title }, type));
    case "get_changelog": return json(200, ok({ entries: [] }, type));
    case "get_commands": case "list_package_commands": return json(200, ok({ commands: [] }, type));
    case "set_model": per.model = body.model ?? body.modelId ?? per.model; log(`${shortId(id)} model → ${per.model}`); return json(200, ok({ model: per.model }, type));
    case "set_thinking_level": per.thinking = body.level ?? body.thinkingLevel ?? per.thinking; log(`${shortId(id)} thinking → ${per.thinking}`); return json(200, ok({ thinkingLevel: per.thinking }, type));
    case "set_active_tools": if (Array.isArray(body.tools ?? body.activeTools)) state.activeTools = body.tools ?? body.activeTools; log(`${shortId(id)} tools → ${state.activeTools.length}`); return json(200, ok({ activeTools: state.activeTools }, type));
    case "set_api_key": case "set_provider_config": case "delete_provider_config": case "refresh_auth": return json(200, ok({ provider: body.provider ?? PROVIDER, ready: true, refreshed: true, requiresRestart: false }, type));
    case "get_provider_models": return json(200, ok({ models: MODELS.filter((m) => m.provider === (body.provider ?? PROVIDER)).map((m) => ({ id: m.id, name: m.name })) }, type));
    case "test_provider_config": return json(200, ok({ ok: false, error: "Providers are not contacted in this demo" }, type));
    case "abort": case "stop_run": return json(200, abortTurn(id) ? ok({ aborted: true }, type) : ok({ aborted: false }, type));
    case "navigate": case "fork": case "clone": case "append_entry": return json(200, err(type, "Editing history is not part of this demo"));
    case "queue_message": { const q = { entryId: `q-${Date.now()}`, queue: body.deliverAs === "steering" ? "steering" : "followUp", status: "queued", text: body.message }; (queue[id] ??= []).push(q); log(`${shortId(id)} queued a message`); return json(200, ok({ accepted: true, entryId: q.entryId, queue: q.queue }, type)); }
    case "cancel_queued": { const q = (queue[id] ?? []).find((x) => x.entryId === body.entryId); if (q) q.status = "cancelled"; return json(200, ok({ entryId: body.entryId, outcome: q ? "cancelled" : "missing" }, type)); }
    case "clear_queue": queue[id] = []; return json(200, ok({ cleared: 0 }, type));
    case "start_session_export": case "read_session_export": return json(200, err(type, "Export is not part of this demo"));
    case "compact": {
      // A scripted compaction: settles as "compacted" a moment later and trims the context meter.
      const token = (run.active[id] = {});
      emit(id, "operation_accepted", { type: "operation_accepted", command: "compact" });
      later(1400, () => {
        if (run.active[id] !== token) return;
        delete run.active[id]; readSession(id).tokens = Math.round(readSession(id).tokens * 0.35);
        emit(id, "agent_settled", { type: "agent_settled", outcome: "compacted", runId: `run-${Date.now()}` });
        log(`${shortId(id)} compacted`);
      });
      return json(200, ok({ accepted: true }, type));
    }
    case "prompt": return route("POST", `/sessions/${id}/prompt`, new URLSearchParams(), body);
    default: log(`command not scripted: ${type}`); return json(200, ok({}, type));
  }
}

// ---------------------------------------------------------------- fetch hook
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const req = event.request; const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(`${PREFIX}/`) && url.pathname !== PREFIX) return; // static files: untouched
  event.respondWith((async () => {
    let body = null;
    try { if (req.method !== "GET" && req.method !== "HEAD") body = await req.clone().json(); } catch {}
    if (req.method !== "GET") later(0, announceSessions);
    return route(req.method, url.pathname.slice(PREFIX.length) || "/", url.searchParams, body);
  })());
});
// demo controls (used by the demo page's script bar)
self.addEventListener("message", (event) => {
  const m = event.data ?? {};
  if (m.type === "rpi-demo-log") event.source?.postMessage({ type: "rpi-demo-log", lines: run.log });
  if (m.type === "rpi-demo-stop") { for (const t of run.timers) clearTimeout(t); run.timers.clear(); Object.keys(run.active).forEach(abortTurn); }
});
