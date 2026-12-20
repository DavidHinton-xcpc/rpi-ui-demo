/* rpi-tui 0.24.4 demo engine.
   Everything the user sees is a scripted playback; there is no backend and no model.
   Rendering rules are ported from packages/rpi-tui:
     brand.rs        — gear + "rPi" lockup, 8 rows, INSET " ", GAP "    "
     ui/welcome.rs   — header lines: tagline, key hints, Context/Tools/Skills listings
     tool_panel.rs   — padding_x 2, padding_y 1, background tint by status
     tool_execution.rs — "● name summary elapsed ▸" header, "│ output" gutter, 10-line preview
     bash_execution.rs — "$ cmd" in bash_mode color, muted output, "(exit N)" in error color
     assistant_message.rs — hidden thinking renders an italic dim "Thinking..." label
     footer.rs       — line 1 cwd (branch) • session ; line 2 ↑in ↓out R W CH% $cost pct/window (auto) + right model • thinking
*/
(() => {
  const $ = (s) => document.querySelector(s);
  const buffer = $('#buffer');
  const footer = $('#footer');
  const screen = $('#screen');

  // ---------- ANSI-256 colour names (xterm palette) ----------
  const C = {
    default: '', muted: 'fg-muted', dim: 'fg-dim', accent: 'fg-accent', error: 'fg-error', success: 'fg-success',
    warning: 'fg-warning', info: 'fg-info', heading: 'fg-heading', link: 'fg-link', linkUrl: 'fg-link-url',
    code: 'fg-code', quote: 'fg-quote', bash: 'fg-bash', output: 'fg-output', thinking: 'fg-thinking',
    customLabel: 'fg-custom-label', diffAdd: 'fg-diff-add', diffRemove: 'fg-diff-remove', diffCtx: 'fg-diff-ctx',
  };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (cls, text, extra = '') => cls ? `<span class="${cls}${extra ? ' ' + extra : ''}">${esc(text)}</span>` : esc(text);
  // Mini markdown → spans: **b**, *i*, `code`, [t](u), headings, lists, ``` blocks
  function mdInline(s) {
    let out = '', i = 0;
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*\s][^*]*\*)/g;
    let m; let last = 0;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index));
      const t = m[0];
      if (t.startsWith('**')) out += `<span class="b">${esc(t.slice(2, -2))}</span>`;
      else if (t.startsWith('`')) out += span('fg-code', t.slice(1, -1));
      else if (t.startsWith('[')) { const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t); out += span('fg-link', mm[1]) + span('fg-link-url', ` (${mm[2]})`); }
      else out += `<span class="i">${esc(t.slice(1, -1))}</span>`;
      last = m.index + t.length;
    }
    out += esc(s.slice(last));
    return out;
  }
  function mdBlock(lines, width, pad = 1) {
    // returns array of html row strings
    const out = [];
    let inCode = false, codeLang = '';
    for (const raw of lines) {
      if (raw.startsWith('```')) {
        if (!inCode) { inCode = true; codeLang = raw.slice(3).trim(); }
        else { inCode = false; }
        continue;
      }
      if (inCode) { out.push(span('', '') + span('fg-code-block', raw)); continue; }
      let l = raw;
      if (!l.trim()) { out.push(''); continue; }
      let cls = '';
      if (/^#{1,6}\s/.test(l)) { cls = 'fg-heading'; l = l.replace(/^#{1,6}\s+/, ''); out.push(span('fg-heading', '', 'b') && `<span class="fg-heading b">${esc(l)}</span>`); continue; }
      if (/^\d+\.\s/.test(l)) { out.push('  ' + span('fg-accent', l.match(/^\d+\./)[0]) + ' ' + mdInline(l.replace(/^\d+\.\s+/, ''))); continue; }
      if (/^\d+\.\s/.test(l)) { const n = l.match(/^\d+\./)[0]; out.push(span('fg-accent', n) + ' ' + mdInline(l.replace(/^\d+\.\s+/, ''))); continue; }
      if (/^[-*]\s/.test(l)) { l = l.replace(/^[-*]\s+/, '  ' + span('fg-accent', '• ') + '  '); out.push(l.replace(/^(\s*)(.*)$/, (m, a, b) => a + span('fg-accent', '•') + ' ' + mdInline(b.replace(/^\s+/, '')))); continue; }
      if (/^>\s?/.test(l)) { out.push(span('fg-quote', '│ ' + l.replace(/^>\s?/, ''))); continue; }
      if (/^---+$/.test(l)) { out.push(span('fg-quote', '─'.repeat(Math.min(width, 60)))); continue; }
      out.push(mdInline(l));
    }
    return out;
  }

  // ---------- Terminal buffer as list of "row" elements ----------
  // Each row is {html} or {text, cls}; panels are groups of rows sharing a background.
  const rows = [];
  let scrollTop = 0;
  function push(html, cls = '') {
    const el = document.createElement('div');
    el.className = 'row ' + cls;
    el.innerHTML = html || '&nbsp;';
    buffer.appendChild(el);
    rows.push(el);
    return el;
  }
  function pushText(text, cls = '') {
    return push(esc(text), cls);
  }
  function clear() { buffer.innerHTML = ''; rows.length = 0; }
  function scrollEnd() { requestAnimationFrame(() => { buffer.scrollTop = buffer.scrollHeight; }); }

  // ---------- Brand lockup (brand.rs) ----------
  const LOGO = [
    ['   ▄▄  ████  ▄▄', '          ▄▄▄▄▄▄▄▄    ▄▄▄'],
    ['  █████▀▀▀▀█████', '          ███▀▀▀▀██▄  ▀▀▀'],
    ['  ▄██ ▄▄     ██▄', '███▄▄███  ███    ███  ███'],
    ['████   ▀█▄    ████', '███▀▀     ████████▀   ███'],
    ['████  ▄█▀ ▄▄▄ ████', '███       ███         ███'],
    ['  ▀██        ██▀', '███       ███         ███'],
    ['  █████▄▄▄▄█████', ''],
    ['   ▀▀  ████  ▀▀', ''],
  ];
  const GEAR_COLS = 18, WORD_COLS = 25, GAP = '    ', INSET = ' ';
  function lockup() {
    return LOGO.map(([g, w]) => INSET + span('fg-accent', g.padEnd(GEAR_COLS)) + GAP + span('', w.padEnd(WORD_COLS)));
  }

  // ---------- Welcome header (ui/welcome.rs) ----------
  const SESSION = {
    cwd: '~/demo-project', branch: 'main', name: 'demo-session', window: 1000000,
  };
  const INVENTORY = {
    tools: ['read', 'bash', 'edit', 'write', 'docs', 'durable', 'deepseek_search', 'delegate_task', 'webfetch', 'websearch', 'workflow'],
    skills: ['pi-rust-pr', 'syncthing-ops', 'draftmux', 'draftmux-rpi', 'playwright-agentd'],
    files: ['~/demo-project/AGENTS.md'],
  };
  function listing(label, names) {
    const value = names.join(' · ');
    return ' ' + span('fg-accent', `${label} (${names.length})`) + ' ' + span('fg-muted', value);
  }
  function welcome() {
    for (const l of lockup()) push(l);
    push(span('fg-muted', 'interactive TUI · library-first agent runtime'));
    push(span('fg-dim', 'Enter send · Shift+Enter newline · Ctrl+C clear · Esc abort · /help'));
    push(' ' + span('fg-accent', `Context (${INVENTORY.files.length})`));
    for (const f of INVENTORY.files) push(span('fg-dim', '  ' + f));
    push(listing('Tools', INVENTORY.tools));
    push(listing('Skills', INVENTORY.skills));
    push(span('fg-quote', '─'.repeat(110)), 'hr');
  }

  // ---------- Tool panel (tool_panel.rs + tool_execution.rs) ----------
  // status: pending | running | completed | failed
  function spacer() { push(''); }
  function toolPanel({ name, summary, elapsed, status, output = [], expanded = false, kind = 'tool', replace = null }) {
    const wrap = document.createElement('div');
    wrap.className = 'panel ' + ({ pending: 'p-pending', running: 'p-pending', completed: 'p-success', failed: 'p-error' }[status] || 'p-pending');
    const icon = status === 'completed' ? '✓' : status === 'failed' ? '✗' : '●';
    const iconCls = status === 'completed' ? 'fg-success' : status === 'failed' ? 'fg-error' : status === 'running' ? 'fg-accent' : 'fg-muted';
    const chev = expanded ? '▾' : '▸';
    const line = (html) => { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html || '&nbsp;'; wrap.appendChild(d); };
    line(''); // padding_y top
    if (kind === 'bash') {
      line(span('fg-bash b', '$ ' + summary));
      const shown = expanded ? output : output.slice(0, 10);
      for (const o of shown) line(span('fg-muted', o));
      if (!expanded && output.length > 10) line(span('fg-muted', `... ${output.length - 10} more lines (Ctrl+O to expand)`));
      if (status === 'running') line(span('fg-accent', '●') + ' ' + span('fg-muted', 'running (Esc / Ctrl+C 中止)'));
      else if (elapsed) { line(''); line(span('fg-muted', elapsed) + (status === 'failed' ? ' ' + span('fg-error', '(exit 1)') : '')); }
    } else {
      const head = span(iconCls, icon) + ' ' + span('b', name) + (summary ? ' ' + span('fg-output', summary) : '') + (elapsed ? ' ' + span('fg-muted', elapsed) : '') + ' ' + span('fg-muted', chev);
      line(head);
      if (expanded && output.length) line(span('fg-muted', 'args:') + ' ' + span('fg-dim', '{"path":"' + summary + '"}'));
      const shown = expanded ? output : output.slice(0, 10);
      for (const o of shown) line(span('fg-dim', '│') + ' ' + span('fg-output', o));
      if (!expanded && output.length > 10) line(span('fg-muted', `... ${output.length - 10} more lines (Ctrl+O to expand)`));
    }
    line(''); // padding_y bottom
    if (replace && replace.parentNode) { replace.parentNode.insertBefore(wrap, replace); replace.remove(); const i = rows.indexOf(replace); if (i >= 0) rows[i] = wrap; }
    else { buffer.appendChild(wrap); rows.push(wrap); }
    return wrap;
  }
  function todoPanel(todos, expanded = false) {
    const done = todos.filter((t) => t[1] === 'completed').length;
    const wrap = document.createElement('div'); wrap.className = 'panel p-pending';
    const line = (html) => { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html || '&nbsp;'; wrap.appendChild(d); };
    line('');
    line(span('b', ` Tasks  ${done}/${todos.length} completed`) + (expanded ? '' : ' ' + span('fg-muted', '· Ctrl+O')));
    if (!expanded) {
      const cur = todos.find((t) => t[1] === 'in_progress') || todos.find((t) => t[1] !== 'completed');
      if (cur) line(span('fg-output', '   ' + cur[0]));
    } else {
      for (const [t, s] of todos) {
        const [mark, cls] = s === 'completed' ? ['[✓]', 'fg-muted'] : s === 'in_progress' ? ['[•]', 'fg-accent'] : ['[ ]', 'fg-output'];
        line('   ' + span(cls, mark) + ' ' + span(cls, s === 'completed' ? '' : t, s === 'completed' ? 'strike' : ''));
      }
    }
    line('');
    buffer.appendChild(wrap); rows.push(wrap); return wrap;
  }
  function skillBox(skill, content, expanded = false) {
    const wrap = document.createElement('div'); wrap.className = 'panel p-custom';
    const line = (html) => { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html || '&nbsp;'; wrap.appendChild(d); };
    line('');
    if (!expanded) line(span('fg-custom-label', '[skill]') + ' ' + span('', skill) + ' ' + span('fg-muted', '(Ctrl+O to expand)'));
    else { line(span('fg-custom-label', '[skill]') + ' ' + span('b', skill)); for (const l of content) line(span('fg-custom-label', '') + mdInline(l)); }
    line('');
    buffer.appendChild(wrap); rows.push(wrap); return wrap;
  }

  // ---------- User message (user_message.rs: Box with surface bg, pad 1) ----------
  function userMessage(text) {
    const wrap = document.createElement('div'); wrap.className = 'panel bg-surface';
    const lines = text.split('\n');
    const line = (html) => { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html || '&nbsp;'; wrap.appendChild(d); };
    line('');
    for (const l of lines) line(mdInline(l));
    line('');
    buffer.appendChild(wrap); rows.push(wrap); return wrap;
  }
  function thinking(expanded = false) {
    if (!expanded) return push(span('fg-thinking i', 'Thinking...'));
    const t = ['The user wants me to look at the login flow. Let me first read the', 'auth module to see how sessions are created, then check the handler.'];
    for (const l of t) push(span('fg-thinking i', l));
  }
  function assistantText(md, width = 110) {
    const html = mdBlock(md.split('\n'), width);
    const wrap = document.createElement('div'); wrap.className = 'amsg';
    for (const h of html) { const d = document.createElement('div'); d.className = 'pl'; d.style.paddingLeft = '2px'; d.style.paddingRight = '2px'; d.innerHTML = h || '&nbsp;'; wrap.appendChild(d); }
    const sp = document.createElement('div'); sp.className = 'pl'; sp.innerHTML = '&nbsp;'; wrap.appendChild(sp);
    buffer.appendChild(wrap); rows.push(wrap); return wrap;
  }

  // ---------- Footer (footer.rs) ----------
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, hit: null, ctxTokens: 0 };
  function fmtTokens(n) {
    if (n < 1000) return String(n);
    if (n < 10000) return (n / 1000).toFixed(1) + 'k';
    if (n < 1e6) return Math.round(n / 1000) + 'k';
    return (n / 1e6).toFixed(1) + 'M';
  }
  const state = { model: '(zcode) glm-4.6', thinking: 'medium', status: '', running: false, expandedAll: false };
  function renderFooter() {
    const parts = [];
    if (usage.input > 0) parts.push('↑' + fmtTokens(usage.input));
    if (usage.output > 0) parts.push('↓' + fmtTokens(usage.output));
    if (usage.cacheRead > 0) parts.push('R' + fmtTokens(usage.cacheRead));
    if (usage.cacheWrite > 0) parts.push('W' + fmtTokens(usage.cacheWrite));
    if ((usage.cacheRead > 0 || usage.cacheWrite > 0) && usage.hit != null) parts.push(`CH${usage.hit.toFixed(1)}%`);
    if (usage.cost > 0) parts.push('$' + usage.cost.toFixed(3));
    let left = parts.join(' ');
    if (state.running) left = span('fg-accent', '● ') + (state.status || 'Working…');
    else if (usage.ctxTokens > 0) {
      const pct = (usage.ctxTokens / SESSION.window * 100);
      const cls = pct > 80 ? 'fg-error' : pct > 60 ? 'fg-warning' : '';
      left += (left ? '  ' : '') + span(cls, `${pct.toFixed(1)}%`) + '/' + fmtTokens(SESSION.window) + ' (auto)';
    }
    footer.innerHTML = `<div class="frow">${esc(SESSION.cwd)} <span class="fg-muted">(${esc(SESSION.branch)})</span> <span class="fg-dim">•</span> ${esc(SESSION.name)}</div>
      <div class="frow">${left || span('fg-dim', 'Enter send · Esc abort · /hotkeys')}<span class="fright">${esc(state.model)} <span class="fg-dim">•</span> ${esc(state.thinking)}</span></div>`;
  }

  // ---------- Editor (editor.rs: full-width top/bottom border, working indicator inside top border) ----------
  const editor = { el: null, text: '', cursor: 0 };
  function renderEditor() {
    if (editor.el) editor.el.remove();
    const wrap = document.createElement('div'); wrap.className = 'editor';
    const top = state.running
      ? `<span class="eworking"><span class="spin">◐</span> Working… 2.1s <span class="fg-dim">(esc to interrupt)</span></span>`
      : '';
    const rule = '<span style="display:block;height:0;border-top:1px solid var(--t-border);overflow:hidden">' + '─'.repeat(110) + '</span>';
    wrap.innerHTML = `<div class="eline" style="height:auto;min-height:0;padding:0 6px">${top}</div>
      <div class="etext empty" contenteditable="true" spellcheck="false" data-ph="Type a message, / for commands"></div>`;
    document.getElementById('dock').appendChild(wrap); editor.el = wrap; editor.textEl = wrap.querySelector('.etext');
    editor.textEl.addEventListener('keydown', onEditorKey);
    editor.textEl.addEventListener('input', () => { editor.textEl.classList.toggle('empty', !editor.textEl.textContent); });
    scrollEnd();
  }
  function setEditorWorking(on) {
    state.running = on; renderEditor(); renderFooter();
  }
  // The live editor is pinned after the transcript; everything streaming goes above it.
  function pinEditor() { scrollEnd(); }

  // ---------- Slash commands (ui/help.rs command list + app.rs handlers) ----------
  const COMMANDS = [
    ['/model <provider/model or name>', 'switch model'],
    ['/thinking <level>', 'set thinking level'],
    ['/tools', 'review and toggle the active tool set'],
    ['/compact [instructions]', 'summarize the conversation to shrink the context'],
    ['/continue', 'resume the run that recovery left interrupted'],
    ['/abort', 'stop the current run'],
    ['/new', 'start a fresh session'],
    ['/help', 'list the commands this host supports'],
    ['/hotkeys', 'show keyboard shortcuts'],
    ['/theme <dark|light|monochrome>', 'switch the color theme'],
    ['/changelog', 'show release notes'],
    ['/export', 'export the session'],
    ['/find', 'search the transcript'],
    ['/session', 'show session info'],
    ['/settings', 'open settings'],
    ['/usage', 'show usage totals'],
    ['/queue', 'list queued messages'],
    ['/skills', 'list skills'],
  ];
  function showHelp(all = false) {
    push(span('fg-heading b', '⌨️  Keyboard Shortcuts') && `<span class="fg-heading b">⌨️  Keyboard Shortcuts</span>`);
    push('');
    const K = [
      ['Enter', 'Send message'], ['Shift+Enter', 'New line'], ['Tab', 'Accept autocomplete suggestion'],
      ['Ctrl+A / Ctrl+E', 'Line start / end'], ['Ctrl+K / Ctrl+U', 'Kill to end / start of line (Ctrl+Y yanks)'],
      ['Ctrl+- / Ctrl+R', 'Undo / redo'], ['Ctrl+Y / Alt+Y', 'Yank / yank-pop'], ['Alt+Backspace', 'Kill previous word'],
      ['Ctrl+C', 'Clear the editor (press twice quickly to exit)'], ['Ctrl+G', 'Copy the mouse/editor selection or the last reply'],
      ['Esc', 'Abort a running prompt'], ['Ctrl+L', 'Open model selector'], ['Ctrl+T', 'Cycle to the next model (live)'],
      ['Ctrl+O', 'Expand/collapse all tool output'], ['Ctrl+H', 'Show/hide reasoning blocks'], ['PageUp/Down', 'Scroll transcript by one page'],
      ['Home / End', 'Jump to transcript start / latest output'], ['Alt+Enter', 'Queue a follow-up'], ['Alt+Backspace (twice)', 'Recall queued drafts'],
    ];
    const W = 32;
    for (const [k, d] of K) push('  ' + span('fg-accent', k.padEnd(W)) + '  ' + span('fg-dim', '—') + '  ' + span('fg-muted', d));
    push('');
    push(span('fg-heading b', 'Slash commands') && `<span class="fg-heading b">Slash commands</span>`);
    push('');
    for (const [c, d] of COMMANDS) push('  ' + span('fg-accent', c.padEnd(36)) + '  ' + span('fg-dim', '—') + '  ' + span('fg-muted', d));
    push(span('fg-dim', `  ${COMMANDS.length} commands · type / to filter`));
    push('');
    renderEditor(); scrollEnd();
  }
  function showCommands(filter = '') {
    push(span('fg-heading b', 'Commands') && `<span class="fg-heading b">Commands</span>`);
    push('');
    for (const [c, d] of COMMANDS.filter(([c]) => c.includes(filter))) push('  ' + span('fg-accent', c.padEnd(36)) + '  ' + span('fg-dim', '—') + '  ' + span('fg-muted', d));
    push('');
  }
  function showVersion() {
    push(`<span class="fg-heading b">📦 Version Information</span>`);
    push('  ' + span('fg-muted', 'rpi-cli') + ' ' + span('', 'v1.4.0'));
    push('  ' + span('fg-dim', 'Rust implementation of pi coding agent TUI'));
    push('  ' + span('fg-muted', 'rpi-tui') + ' ' + span('', 'v0.24.4'));
    push('  ' + span('fg-dim', 'Terminal frontend for native rpi RPC sessions'));
    push('');
  }
  function showUsage() {
    push(`<span class="fg-heading b">Usage</span>`);
    const kv = [['Input', fmtTokens(usage.input)], ['Output', fmtTokens(usage.output)], ['Cache read', fmtTokens(usage.cacheRead)], ['Cache write', fmtTokens(usage.cacheWrite)], ['Cache hit', usage.hit == null ? '—' : usage.hit.toFixed(1) + '%'], ['Cost', '$' + usage.cost.toFixed(3)], ['Context', `${fmtTokens(usage.ctxTokens)} / ${fmtTokens(SESSION.window)} (${(usage.ctxTokens / SESSION.window * 100).toFixed(1)}%)`], ['Model', state.model], ['Thinking', state.thinking]];
    for (const [k, v] of kv) push('  ' + span('fg-accent', k.padEnd(14)) + span('fg-muted', v));
    push('');
  }
  function showThemeMenu() {
    push(`<span class="fg-heading b">Theme</span>`);
    push('');
    const cur = document.documentElement.dataset.theme || 'dark';
    for (const t of ['dark', 'light', 'monochrome']) {
      const sel = (t === 'mono' ? 'monochrome' : t) === cur || (t === 'dark' && cur === '');
      push('  ' + span(sel ? 'fg-accent' : 'fg-muted', (sel ? '❯ ' : '  ') + t.padEnd(14)) + span('fg-dim', sel ? 'current' : ''));
    }
    push('  ' + span('fg-dim', 'Use /theme dark, /theme light or /theme monochrome'));
    push('');
  }

  // ---------- Scripts ----------
  const SCRIPTS = {
    debug: {
      prompt: 'The login page returns 401 for every user since this morning. Find the cause and fix it.',
      steps: [
        { t: 'think' },
        { t: 'tool', name: 'read', summary: 'src/auth/login.rs', elapsed: '0.2s', output: ['use crate::session::{Session, SessionStore};', '', 'pub async fn login(req: LoginRequest, store: &SessionStore) -> Result<Session, AuthError> {', '    let user = store.find_user(&req.email).await?;', '    verify_password(&user, &req.password)?;', '    let session = Session::new(user.id, SESSION_TTL);', '    store.put(session).await', '}'] },
        { t: 'tool', name: 'bash', summary: 'git log --oneline -8 -- src/auth', elapsed: '0.1s', output: ['a1f3c9d auth: rotate refresh tokens on login', '7be02aa session: shorten TTL to 15m', 'c0d41e2 auth: add rate limiter', '...'] },
        { t: 'tool', name: 'edit', summary: 'src/auth/login.rs', elapsed: '0.1s', output: ['@@ -41,7 +41,9 @@', '-    let session = Session::new(user.id, SESSION_TTL);', '+    let session = Session::new(user.id, REFRESH_TTL);', '+    session.rotate_refresh(store).await?;'] },
        { t: 'tool', name: 'bash', summary: 'cargo test -p auth login', elapsed: '12.4s', output: ['running 14 tests', 'test auth::login::rejects_expired_token ... ok', 'test auth::login::rotates_refresh_on_login ... ok', 'test result: ok. 14 passed; 0 failed'] },
        { t: 'say', md: ['**Root cause:** commit `7be02aa` shortened `SESSION_TTL` to 15 minutes but the refresh-token rotation added in `a1f3c9d` still reads the old constant, so every refresh looks expired and the middleware answers 401.', '', 'Fixed in `src/auth/login.rs`: sessions are now created with `REFRESH_TTL` and the refresh token is rotated on login. `cargo test -p auth` passes (14/14).'] },
      ],
    },
    refactor: {
      prompt: 'Split `tool_registry.rs` into one file per tool group without changing the public API.',
      steps: [
        { t: 'think' },
        { t: 'todo', todos: [['Read tool_registry.rs and map the public API', 'completed'], ['Create fs/, shell/, web/ modules', 'in_progress'], ['Move implementations and re-export from lib.rs', 'pending'], ['Run cargo check and the tool tests', 'pending']] },
        { t: 'tool', name: 'read', summary: 'src/tools/tool_registry.rs', elapsed: '0.3s', output: ['pub struct ToolRegistry { inner: Vec<Box<dyn Tool>> }', 'impl ToolRegistry {', '    pub fn register(&mut self, tool: Box<dyn Tool>) { … }', '    pub fn names(&self) -> Vec<&str> { … }', '    pub fn dispatch(&self, name: &str, args: Value) -> BoxFuture<Result> { … }', '}'] },
        { t: 'tool', name: 'write', summary: 'src/tools/fs/mod.rs', elapsed: '0.1s', output: ['pub mod read; pub mod write; pub mod edit;', 'pub use read::ReadTool; pub use write::WriteTool;'] },
        { t: 'tool', name: 'write', summary: 'src/tools/shell/mod.rs', elapsed: '0.1s', output: ['pub mod bash; pub use bash::BashTool;'] },
        { t: 'tool', name: 'bash', summary: 'cargo check -p rpi-tools 2>&1 | tail -3', elapsed: '9.8s', output: ['Finished `dev` profile [unoptimized] target(s) in 9.78s'] },
        { t: 'todo', todos: [['Read tool_registry.rs and map the public API', 'completed'], ['Create fs/, shell/, web/ modules', 'completed'], ['Move implementations and re-export from lib.rs', 'completed'], ['Run cargo check and the tool tests', 'completed']] },
        { t: 'say', md: ['Done. `tool_registry.rs` is now a thin facade:', '', '- `fs/` — `read`, `write`, `edit`', '- `shell/` — `bash`', '- `web/` — `webfetch`, `websearch`', '', '`ToolRegistry` and its three methods are unchanged, so callers compile without edits. `cargo check -p rpi-tools` is clean.'] },
      ],
    },
    review: {
      prompt: 'Review my uncommitted changes and list anything risky before I commit.',
      steps: [
        { t: 'tool', name: 'bash', summary: 'git status --short', elapsed: '0.1s', output: [' M crates/rpi-tui/src/editor.rs', ' M crates/rpi-tui/src/theme.rs', '?? crates/rpi-tui/src/undo_stack.rs'] },
        { t: 'tool', name: 'bash', summary: 'git diff --stat', elapsed: '0.1s', output: [' crates/rpi-tui/src/editor.rs  | 48 ++++++++------', ' crates/rpi-tui/src/theme.rs   |  6 +-', ' 2 files changed, 34 insertions(+), 22 deletions(-)'] },
        { t: 'tool', name: 'read', summary: 'crates/rpi-tui/src/undo_stack.rs', elapsed: '0.1s', output: ['pub struct UndoStack<T> { entries: Vec<T>, cursor: usize, limit: usize }', 'impl<T: Clone> UndoStack<T> {', '    pub fn push(&mut self, item: T) { self.entries.truncate(self.cursor); self.entries.push(item);', '        if self.entries.len() > self.limit { self.entries.remove(0); self.cursor -= 1; }', '        self.cursor = self.entries.len();', '    }'] },
        { t: 'say', md: ['Two things to look at before committing:', '', '1. **`undo_stack.rs:9`** — when the limit is hit, `cursor` is decremented *after* `remove(0)`. If `cursor` was already 0 this underflows in debug builds. Clamp with `saturating_sub(1)`.', '2. **`editor.rs`** — `Ctrl+-` now calls `undo()` even while `working()` is `Some`, which lets a running stream be rewound. Gate it on `self.working().is_none()` like the other edit paths.', '', 'The `theme.rs` change is a pure colour tweak and is safe.'] },
      ],
    },
    skill: {
      prompt: 'Use the pi-rust-pr skill to open a PR for this branch.',
      steps: [
        { t: 'skill', skill: 'pi-rust-pr', content: ['# pi-rust PR loop', '', 'One working directory + one reply draft per round.', 'CI is judged only from `commits/<sha>/check-runs`.'] },
        { t: 'tool', name: 'bash', summary: 'git log --oneline main..HEAD', elapsed: '0.1s', output: ['e41b7c2 fix(tui): clamp undo cursor at the stack limit'] },
        { t: 'tool', name: 'bash', summary: 'cargo fmt --check && cargo clippy -p rpi-tui -- -D warnings', elapsed: '21.7s', output: ['Finished `dev` profile in 21.66s'] },
        { t: 'say', md: ['Following the skill checklist:', '', '- Working tree has exactly one change (`e41b7c2`).', '- `cargo fmt --check` and `clippy -D warnings` pass.', '- Next step: push the branch to the fork and open the PR against `bigfish1913/pi-rust`. I will wait for `commits/e41b7c2/check-runs` before replying to review.'] },
      ],
    },
  };

  let playing = null;
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  async function playScript(key) {
    if (playing) return;
    const s = SCRIPTS[key] || SCRIPTS.debug;
    const token = {}; playing = token;
    userMessage(s.prompt); spacer();
    usage.input += 1840; usage.cacheRead += 21300; usage.cacheWrite += 900; usage.hit = 92.1; usage.cost += 0.0121; usage.ctxTokens = 23140;
    renderEditor(); renderFooter(); scrollEnd();
    await sleep(650); if (playing !== token) return;
    setEditorWorking(true);
    for (const step of s.steps) {
      if (playing !== token) return;
      if (step.t === 'think') {
        thinking(state.showThinking); spacer();
        await sleep(1100);
      } else if (step.t === 'tool') {
        const kind = step.name === 'bash' ? 'bash' : 'tool';
        const p = toolPanel({ name: step.name, summary: step.summary, elapsed: '', status: 'running', output: [], kind });
        scrollEnd();
        await sleep(kind === 'bash' ? 1400 : 700); if (playing !== token) return;
        toolPanel({ name: step.name, summary: step.summary, elapsed: step.elapsed, status: 'completed', output: step.output, kind, expanded: state.expandedAll, replace: p });
        usage.output += 120; usage.ctxTokens += 560; usage.cost += 0.0031;
        spacer();
        renderFooter(); scrollEnd(); pinEditor();
        await sleep(420);
      } else if (step.t === 'todo') {
        todoPanel(step.todos, state.expandedAll); spacer(); scrollEnd(); pinEditor(); await sleep(500);
      } else if (step.t === 'skill') {
        skillBox(step.skill, step.content, state.expandedAll); spacer(); scrollEnd(); pinEditor(); await sleep(500);
      } else if (step.t === 'say') {
        setEditorWorking(false);
        const a = assistantText(step.md.join('\n'));
        // stream the reply in chunks for a realistic cadence
        const full = a.innerHTML; a.innerHTML = '';
        const chunks = full.split(/(?=<div)/).filter(Boolean);
        for (const c of chunks) { a.innerHTML += c; usage.output += 64; renderFooter(); scrollEnd(); pinEditor(); await sleep(160); if (playing !== token) return; }
        usage.ctxTokens += 2400; usage.cost += 0.0082; usage.hit = 94.6;
      }
    }
    setEditorWorking(false); playing = null; renderFooter(); scrollEnd(); editor.textEl && editor.textEl.focus();
  }

  // ---------- Input handling ----------
  function onEditorKey(e) {
    const el = editor.textEl;
    const text = el.textContent;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const cmd = text.trim();
      el.textContent = ''; el.classList.add('empty');
      if (!cmd) return;
      if (cmd.startsWith('/')) runCommand(cmd);
      else { // free text → run the default script with the user's prompt shown
        const s = SCRIPTS[$('#script').value];
        s.prompt = cmd; playScript($('#script').value);
      }
      return;
    }
    if (e.key === 'Escape') { if (playing) { playing = null; setEditorWorking(false); push(span('fg-warning', '❌ Operation aborted')); renderEditor(); scrollEnd(); } return; }
    if (e.key === 'Tab') { e.preventDefault(); el.textContent = 'Review my uncommitted changes'; el.classList.remove('empty'); return; }
    if (e.ctrlKey && e.key === 'o') { e.preventDefault(); state.expandedAll = !state.expandedAll; toggleAll(); return; }
    if (e.ctrlKey && e.key === 'h') { e.preventDefault(); state.showThinking = !state.showThinking; return; }
    if (e.ctrlKey && e.key === 'c') { e.preventDefault(); el.textContent = ''; el.classList.add('empty'); return; }
  }
  function toggleAll() {
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('expanded', state.expandedAll));
  }
  function runCommand(cmd) {
    push(span('fg-accent', cmd));
    const [c, ...args] = cmd.slice(1).split(/\s+/);
    switch (c) {
      case 'help': case 'commands': showCommands(); break;
      case 'hotkeys': showHelp(true); break;
      case 'version': case 'v': showVersion(); break;
      case 'usage': showUsage(); break;
      case 'theme': {
        const t = args[0]; if (t && ['dark', 'light', 'monochrome', 'mono'].includes(t)) { document.documentElement.dataset.theme = t === 'mono' ? 'mono' : t; push(span('fg-success', `✓ Theme set to ${t}`)); }
        else showThemeMenu(); break;
      }
      case 'new': newSession(); return;
      case 'clear': clear(); welcome(); renderEditor(); return;
      case 'model': push('  ' + span('fg-accent', '❯ (zcode) glm-4.6') + '   ' + span('fg-muted', '(teleai) Xing4.1-Preview   (workbuddy) hy4free')); push('  ' + span('fg-dim', 'Use /model <name> to switch')); break;
      case 'thinking': state.thinking = args[0] || 'medium'; push('  ' + span('fg-success', `✓ Thinking level: ${state.thinking}`)); break;
      case 'tools': push('  ' + INVENTORY.tools.map((t) => span('fg-success', '✓ ' + t)).join('   ')); break;
      case 'skills': push('  ' + INVENTORY.skills.map((t) => span('fg-accent', t)).join('   ')); break;
      case 'compact': push(span('fg-muted', 'Compacting… ') + span('fg-success', 'done') + span('fg-dim', '  23.1k → 4.2k tokens')); usage.ctxTokens = 4200; break;
      case 'abort': push(span('fg-warning', '❌ Operation aborted')); break;
      case 'export': push(span('fg-success', '✓ Exported to ~/demo-project/demo-session.html')); break;
      case 'session': push('  ' + span('fg-accent', 'Session'.padEnd(12)) + span('fg-muted', SESSION.name)); push('  ' + span('fg-accent', 'Branch'.padEnd(12)) + span('fg-muted', SESSION.branch)); break;
      case 'settings': push('  ' + span('fg-accent', 'editorPaddingX'.padEnd(18)) + span('fg-muted', '1')); push('  ' + span('fg-accent', 'autocompleteItems'.padEnd(18)) + span('fg-muted', '5')); push('  ' + span('fg-accent', 'doubleEscape'.padEnd(18)) + span('fg-muted', 'tree')); break;
      case 'changelog': push(`<span class="fg-heading b">What's New</span>`); push('  ' + span('fg-muted', 'rpi-tui 0.24.4')); push('  ' + span('fg-dim', '• Footer context badge now reads from the settled usage snapshot.')); push('  ' + span('fg-dim', '• Tool panels keep their live card until settlement.')); break;
      case 'find': push('  ' + span('fg-dim', 'Type to search the visible transcript (Esc to close)')); break;
      case 'queue': push('  ' + span('fg-dim', 'Queue is empty')); break;
      default: push(span('fg-error', `Unknown command: ${cmd}`)); push(span('fg-dim', 'Type /help for the list of commands.'));
    }
    push(''); renderEditor(); scrollEnd(); editor.textEl && editor.textEl.focus();
  }
  function newSession() {
    clear(); Object.assign(usage, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, hit: null, ctxTokens: 0 });
    playing = null; state.running = false;
    welcome(); renderEditor(); renderFooter(); scrollEnd();
  }

  // ---------- Demo bar wiring ----------
  $('#play').onclick = () => { if (playing) { playing = null; setEditorWorking(false); $('#play').textContent = '播放'; return; } $('#play').textContent = '停止'; playScript($('#script').value).finally(() => { $('#play').textContent = '播放'; }); };
  $('#script').onchange = () => { newSession(); };
  document.querySelectorAll('.tb-btn').forEach((b) => b.onclick = () => { const m = b.dataset.tbm; if (m === 'new') newSession(); if (m === 'theme') { const cur = document.documentElement.dataset.theme || 'dark'; document.documentElement.dataset.theme = cur === 'dark' ? 'light' : cur === 'light' ? 'mono' : 'dark'; } if (m === 'help') { push(span('fg-accent', '/hotkeys')); showHelp(true); } });

  // ---------- Boot ----------
  newSession();
  editor.textEl && editor.textEl.focus();
  window.addEventListener('resize', () => scrollEnd());
})();
