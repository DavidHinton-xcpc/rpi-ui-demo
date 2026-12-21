/* rpi-tui 0.24.5-preview demo engine.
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
  const zh = () => window.rpiDemoLang ? window.rpiDemoLang() === 'zh' : true;
  const tr = (cn, en) => (zh() ? cn : en);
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
      if (/^---+$/.test(l)) { out.push(span('fg-hr', '─'.repeat(Math.min(width, 60)))); continue; }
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
    tools: ['read', 'bash', 'edit', 'write', 'docs', 'durable'],
    skills: [],
    files: ['~/demo-project/AGENTS.md'],
  };
  function listing(label, names) {
    // welcome.rs: an empty inventory prints "none" after the count.
    const value = names.length ? names.join(' · ') : 'none';
    return ' ' + span('fg-accent', `${label} (${names.length})`) + ' ' + span('fg-muted', value);
  }
  function welcome() {
    for (const l of lockup()) push(l);
    push(span('fg-muted', 'interactive TUI · library-first agent runtime'));
    push(span('fg-dim', tr('Enter 发送 · Shift+Enter 换行 · Ctrl+C 清空 · Esc 中止 · /help', 'Enter send · Shift+Enter newline · Ctrl+C clear · Esc abort · /help')));
    push(' ' + span('fg-accent', `Context (${INVENTORY.files.length})`));
    for (const f of INVENTORY.files) push(span('fg-dim', '  ' + f));
    push(listing('Tools', INVENTORY.tools));
    push(listing('Skills', INVENTORY.skills));
    push(span('fg-hr', '─'.repeat(110)), 'hr');
  }

  // ---------- Tool panel (tool_panel.rs + tool_execution.rs) ----------
  // status: pending | running | completed | failed
  function spacer() { push(''); }
  // tool_execution.rs / bash_execution.rs: a full-width panel (padding_x = 2, padding_y = 1)
  // tinted by status. Previews show 12 (tool) / 20 (bash) lines; elapsed is "0.1s" / "1m5s".
  const OUTPUT_PREVIEW_LINES = 12, PREVIEW_LINES = 20;
  // Scripts carry the already formatted value ("0.1s", "1m5s"); numbers are formatted here.
  function fmtElapsed(v) { if (typeof v === 'string') return v; return v < 60 ? v.toFixed(1) + 's' : `${Math.floor(v / 60)}m${Math.floor(v % 60)}s`; }
  function toolPanel({ name, summary, elapsed, status, output = [], expanded = false, kind = 'tool', exit = null, replace = null }) {
    const wrap = document.createElement('div');
    wrap.className = 'panel ' + ({ pending: 'p-pending', running: 'p-pending', completed: 'p-success', failed: 'p-error' }[status] || 'p-pending');
    const icon = status === 'completed' ? '✓' : status === 'failed' ? '✗' : '●';
    const iconCls = status === 'running' ? 'fg-accent' : status === 'completed' ? 'fg-success' : status === 'failed' ? 'fg-error' : 'fg-muted';
    const chev = expanded ? '▾' : '▸';
    const line = (html) => { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html || '&nbsp;'; wrap.appendChild(d); };
    line(''); // padding_y top
    if (kind === 'bash') {
      line(span('fg-bash b', '$ ' + summary));
      const shown = expanded ? output : output.slice(0, PREVIEW_LINES);
      if (shown.length) line(''); // the output block starts on a fresh line
      for (const o of shown) line(span('fg-muted', o));
      const hidden = output.length - shown.length;
      const tail = [];
      if (elapsed && status !== 'running') tail.push(span('fg-muted', fmtElapsed(elapsed)));
      if (hidden > 0) tail.push(span('fg-muted', expanded ? '(Ctrl+O to collapse)' : `... ${hidden} more lines (Ctrl+O to expand)`));
      if (status === 'failed') tail.push(span('fg-error', `(exit ${exit ?? 1})`));
      if (status === 'cancelled') tail.push(span('fg-warning', '(cancelled)'));
      if (status === 'running') tail.push(span('fg-accent', '●') + ' ' + span('fg-muted', 'running (Esc / Ctrl+C 中止)'));
      if (tail.length) line(tail.join(' '));
    } else {
      const head = [span(iconCls, icon), span('fg-title b', name)];
      if (summary) head.push(span('fg-output', summary));
      if (elapsed && status !== 'running') head.push(span('fg-muted', fmtElapsed(elapsed)));
      head.push(span('fg-muted', chev));
      line(head.join(' '));
      if (expanded && summary) line(span('fg-muted', 'args:') + ' ' + span('fg-dim', `{"${name === 'read' ? 'path' : name === 'bash' ? 'command' : 'input'}":"${summary}"}`));
      const shown = expanded ? output : output.slice(0, OUTPUT_PREVIEW_LINES);
      for (const o of shown) line(span('fg-dim', '│') + ' ' + span('fg-output', o));
      const hidden = output.length - shown.length;
      if (hidden > 0) line(span('fg-muted', `… ${hidden} more lines (Ctrl+O to expand)`));
      else if (expanded && output.length > OUTPUT_PREVIEW_LINES) line(span('fg-muted', 'Ctrl+O to collapse'));
    }
    line(''); // padding_y bottom
    wrap.__spec = { name, summary, elapsed, status, output, kind, exit, expanded };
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
    if (!state.showThinking) return;
    if (!expanded) return push(span('fg-thinking i thinking-row', 'Thinking...'));
    for (const l of ['The user wants me to look at the login flow. Let me first read the', 'auth module to see how sessions are created, then check the handler.']) push(span('fg-thinking i thinking-row', l));
  }
  function assistantText(md, width = 110) {
    const html = mdBlock(md.split('\n'), width);
    const wrap = document.createElement('div'); wrap.className = 'amsg md-row';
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
  const state = { model: '(sample-provider) reasoner', thinking: 'medium', status: '', running: false, expandedAll: false };
  function renderFooter() {
    const parts = [];
    if (usage.input > 0) parts.push('↑' + fmtTokens(usage.input));
    if (usage.output > 0) parts.push('↓' + fmtTokens(usage.output));
    if (usage.cacheRead > 0) parts.push('R' + fmtTokens(usage.cacheRead));
    if (usage.cacheWrite > 0) parts.push('W' + fmtTokens(usage.cacheWrite));
    if ((usage.cacheRead > 0 || usage.cacheWrite > 0) && usage.hit != null) parts.push(`CH${usage.hit.toFixed(1)}%`);
    // stats_line(): ↑input ↓output RcacheRead WcacheWrite CHhit% $cost, then the
    // context readout (muted; warning above 70%, error above 90%) with the (auto) suffix.
    if (usage.cost > 0) parts.push('$' + usage.cost.toFixed(3));
    let left = parts.join(' ');
    const pct = usage.ctxTokens > 0 ? (usage.ctxTokens / SESSION.window * 100) : 0;
    const ctxCls = pct > 90 ? 'fg-error' : pct > 70 ? 'fg-warning' : 'fg-muted';
    const ctxReadout = span(ctxCls, `${pct.toFixed(1)}%`) + '/' + fmtTokens(SESSION.window) + ' (auto)';
    if (left) left += ' ' + ctxReadout; else left = ctxReadout;
    if (state.running) left += ' ' + span('fg-accent', tr('工作中…', 'Working…'));
    // Line 1 (render_context): home-relative cwd (branch) • session, all dimmed.
    footer.innerHTML = `<div class="frow fg-dim">${esc(SESSION.cwd)} (${esc(SESSION.branch)}) • ${esc(SESSION.name)}</div>
      <div class="frow">${left}<span class="fright fg-dim">${esc(state.model)} • ${esc(state.thinking)}</span></div>`;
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
    editor.textEl.addEventListener('input', () => { editor.textEl.classList.toggle('empty', !editor.textEl.textContent); refreshMenu(); });
    scrollEnd();
  }
  function setEditorWorking(on) {
    state.running = on; renderEditor(); renderFooter();
  }
  // The live editor is pinned after the transcript; everything streaming goes above it.
  function pinEditor() { scrollEnd(); }

  // ---------- Slash commands ----------
  // Two-column rows as in rendering.rs::add_two_column_rows: "  <label>  —  <description>"
  // with labels padded to the longest label in the list (label accent, rule dim, text muted).
  function twoColumn(rows) {
    const longest = Math.max(...rows.map(([l]) => l.length));
    for (const [label, desc] of rows) push('  ' + span('fg-accent', label.padEnd(longest)) + '  ' + span('fg-dim', '—') + '  ' + span('fg-muted', desc));
  }
  // rendering.rs::add_hotkeys_message — the 17 default shortcuts, nothing else.
  const HOTKEYS = [
    ["Enter", "Send message"], ["Shift+Enter", "New line"], ["Tab", "Accept autocomplete suggestion"],
    ["Ctrl+A / Ctrl+E", "Line start / end"], ["Ctrl+K / Ctrl+U", "Kill to end / start of line (Ctrl+Y yanks)"],
    ["Ctrl+- / Ctrl+R", "Undo / redo"], ["Ctrl+Y / Alt+Y", "Yank / yank-pop"], ["Alt+Backspace", "Kill previous word"],
    ["Ctrl+C", "Clear the editor (press twice quickly to exit)"], ["Ctrl+X", "Copy the mouse/editor selection or the last reply"],
    ["Esc", "Abort a running prompt"], ["Ctrl+L", "Open model selector"], ["Ctrl+P", "Cycle to the next model (live)"],
    ["Ctrl+O", "Expand/collapse all tool output"], ["Ctrl+T", "Show/hide reasoning blocks"],
    ["PageUp/Down", "Scroll transcript by one page"], ["Home / End", "Jump to transcript start / latest output"],
  ];
  function showHelp() {
    push('<span class="fg-heading b">📚 Available Commands</span>'); push('');
    twoColumn(SLASH); push('');
    renderEditor(); scrollEnd();
  }
  function showHotkeys() {
    push('<span class="fg-heading b">⌨️  Keyboard Shortcuts</span>'); push('');
    twoColumn(HOTKEYS); push('');
    renderEditor(); scrollEnd();
  }
  function showCommands(filter = '') {
    push('<span class="fg-heading b">📚 Available Commands</span>'); push('');
    twoColumn(SLASH.filter(([c]) => c.includes(filter))); push('');
    renderEditor(); scrollEnd();
  }
  function showVersion() {
    push(`<span class="fg-heading b">📦 Version Information</span>`);
    push('  ' + span('fg-muted', 'rpi-cli') + ' ' + span('', 'v1.4.0'));
    push('  ' + span('fg-dim', 'Rust implementation of pi coding agent TUI'));
    push('  ' + span('fg-muted', 'rpi-tui') + ' ' + span('', 'v0.24.5-preview'));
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
  // Same placeholder scenarios as the rpi Web and WorkrPi demos (the fictional demo-api project).
  const SCRIPTS = {
    debug: {
      prompt: 'The login page returns 401 for every user since this morning. Find the cause and fix it.',
      steps: [
        { t: 'think' },
        { t: 'tool', name: 'read', summary: 'src/auth/login.rs', elapsed: '0.1s', output: ['use crate::session::{Session, SessionStore};', '', 'pub async fn login(req: LoginRequest, store: &SessionStore) -> Result<Session, AuthError> {', '    let user = store.find_user(&req.email).await?;', '    verify_password(&user, &req.password)?;', '    let session = Session::new(&user.id, SESSION_TTL);', '    store.put(session).await', '}'] },
        { t: 'tool', name: 'bash', summary: 'git log --oneline -8 -- src/auth/login.rs', elapsed: '0.1s', output: ['a1f2c3d auth: rotate refresh tokens on login', '9e8d7c6 session: shorten TTL to 15m', 'c0ddba9 auth: add rate limiter'] },
        { t: 'tool', name: 'bash', summary: 'cargo test -p demo-api auth', elapsed: '12.4s', failed: true, exit: 101, output: ['test auth::login::rejects_wrong_password ... ok', 'test auth::login::rejects_expired_token ... ok', 'test auth::login::issues_session_for_valid_user ... FAILED', '', '---- issues_session_for_valid_user stdout ----', 'panicked at \'called `Result::unwrap()` on an `Err` value: Expired\'', '', 'failures:', '    auth::login::issues_session_for_valid_user', '', 'test result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.84s', '', 'error: test failed, to rerun pass `-p demo-api --lib auth`', '    Finished `test` profile [unoptimized] target(s) in 12.40s', '     Running unittests src/lib.rs (target/debug/deps/demo_api-7f3c2a1d9e4b)', '     Running tests/integration.rs (target/debug/deps/integration-2b9c8d7e6f1a)', '     Running doc-tests demo-api (target/debug/deps/demo_api-docs)', '   Doc-tests summary: 0 passed; 0 failed; 0 ignored', '      Doc-tests: 0 passed; 0 failed; 0 ignored; 0 measured; finished in 0.00s', '', 'warning: `demo-api` (lib test) generated 1 warning (run `cargo fix --lib -p demo-api --tests` to apply)'] },
        { t: 'tool', name: 'edit', summary: 'src/auth/login.rs', elapsed: '0.1s', output: ['@@ -41,7 +41,9 @@', '-    let session = Session::new(user.id, SESSION_TTL);', '+    // SESSION_TTL must be built in minutes, not seconds (9e8d7c6).', '+    let session = Session::new(user.id, SESSION_TTL);', '     store.put(session).await'] },
        { t: 'tool', name: 'bash', summary: 'cargo test -p demo-api auth', elapsed: '11.9s', output: ['test auth::login::rejects_wrong_password ... ok', 'test auth::login::rejects_expired_token ... ok', 'test auth::login::issues_session_for_valid_user ... ok', '', 'test result: ok. 3 passed; 0 failed; 0 ignored'] },
        { t: 'say', md: ['**Root cause.** Commit `9e8d7c6` shortened `SESSION_TTL` to 15 minutes but left the value in **seconds**, so every freshly issued session was born expired and the login call looked like a 401.', '', '**Change.** `src/auth/login.rs` now builds the TTL with `Duration::from_mins(15)`, which keeps the intended 15 minute lifetime.', '', '| Check | Result |', '| --- | --- |', '| `cargo test -p demo-api auth` | 3 passed |', '| `cargo clippy -p demo-api -- -D warnings` | clean |', '', 'No other code path depends on the old value; refresh tokens are unaffected because they carry their own TTL.'] },
      ],
    },
    review: {
      prompt: 'Review the working tree changes and tell me what you\'d fix before merging.',
      steps: [
        { t: 'tool', name: 'bash', summary: 'git status --short && git diff --stat', elapsed: '0.1s', output: [' M src/http/router.rs', ' M src/http/router_test.rs', '?? docs/rate-limit.md', '', ' src/http/router.rs      | 41 +++++++++++++++++++++++++----', ' src/http/router_test.rs |  9 +++++++', ' 2 files changed, 50 insertions(+), 3 deletions(-)'] },
        { t: 'tool', name: 'bash', summary: 'git diff -- src/http/router.rs', elapsed: '0.1s', output: ['@@ -88,6 +88,21 @@ pub fn router(state: AppState) -> Router {', '+    let limiter = RateLimiter::new(100);', '+    router.route_layer(middleware::from_fn_with_state(', '+        limiter,', '+        limit_requests,', '+    ))', '+    .route_layer(middleware::from_fn(limit_requests))', '@@ -140,7 +155,7 @@', '-    let handler = state.pool.acquire().await?;', '+    let handler = state.pool.acquire().await.unwrap();'] },
        { t: 'tool', name: 'read', summary: 'src/http/router.rs', elapsed: '0.1s', output: [' 84  pub fn router(state: AppState) -> Router {', ' 85      let limiter = RateLimiter::new(100);', ' 86      router.route_layer(middleware::from_fn_with_state(', ' 87          limiter,', ' 88          limit_requests,', ' 89      ))', ' 90      .route_layer(middleware::from_fn(limit_requests))', ' 91      .route("/login", post(login))', ' 92      .route("/logout", post(logout))', ' 93      .route("/me", get(me))', ' 94      .route("/health", get(health))', ' 95      .route("/metrics", get(metrics))', ' 96      .with_state(state)', ' 97  }'] },
        { t: 'say', md: ['Two changes are worth fixing before merge:', '', '- **Duplicate rate-limit layer** — `router.rs:92` registers `limit_requests` twice (once with the limiter state, once without). The second layer runs with a default limiter, so the configured limit of 100 is never applied. Remove the bare `.route_layer(...)` call.', '- **`unwrap()` on pool acquire** — `router.rs:158` turns a transient pool exhaustion into a process panic. Return the error instead, as the surrounding handlers do.', '', 'The rest reads well: the test in `router_test.rs` covers the 429 path, and `docs/rate-limit.md` documents the limit.'] },
      ],
    },
    refactor: {
      prompt: 'Refactor the retry helper so callers don\'t have to build the backoff policy by hand.',
      steps: [
        { t: 'think' },
        { t: 'tool', name: 'grep', summary: 'RetryPolicy::new in src', elapsed: '0.1s', output: ['src/jobs/worker.rs:44:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));', 'src/mail/sender.rs:19:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));', 'src/webhooks/dispatch.rs:71:    let policy = RetryPolicy::new(3, Backoff::Exponential(250));', '', '3 matches in 3 files'] },
        { t: 'tool', name: 'read', summary: 'src/retry.rs', elapsed: '0.1s', output: ['pub struct RetryPolicy {', '    pub attempts: u32,', '    pub backoff: Backoff,', '}', '', 'impl RetryPolicy {', '    pub fn new(attempts: u32, backoff: Backoff) -> Self {', '        Self { attempts, backoff }', '    }', '}'] },
        { t: 'tool', name: 'edit', summary: 'src/retry.rs', elapsed: '0.1s', output: ['@@ -12,3 +12,11 @@', '     pub fn new(attempts: u32, backoff: Backoff) -> Self {', '         Self { attempts, backoff }', '     }', '+', '+    /// Three attempts with a 250 ms exponential backoff: the policy every', '+    /// outbound call in this crate used to build by hand.', '+    pub fn standard() -> Self {', '+        Self::new(3, Backoff::Exponential(250))', '+    }', ' }'] },
        { t: 'tool', name: 'bash', summary: 'cargo clippy --workspace -- -D warnings && cargo test -p demo-api retry', elapsed: '9.8s', output: ['    Checking demo-api v0.4.2 (/workspace/demo-api)', '    Finished `dev` profile [unoptimized] in 4.1s', '', 'running 6 tests', 'test retry::policy::standard_matches_previous_defaults ... ok', 'test retry::policy::honours_attempt_limit ... ok', 'test retry::policy::backs_off_exponentially ... ok', 'test retry::policy::gives_up_after_attempts ... ok', 'test retry::policy::jitters_the_delay ... ok', 'test retry::policy::keeps_the_last_error ... ok', '', 'test result: ok. 6 passed; 0 failed; 0 ignored'] },
        { t: 'say', md: ['Done. `RetryPolicy::standard()` is now the single definition of the 3 × 250 ms exponential policy, and the three call sites (`jobs/worker.rs`, `mail/sender.rs`, `webhooks/dispatch.rs`) use it.', '', '```rust', 'pub fn standard() -> Self {', '    Self::new(3, Backoff::Exponential(250))', '}', '```', '', '`cargo clippy --workspace -- -D warnings` is clean and the 6 retry tests pass, including a new one that pins the policy to the previous literal values.'] },
      ],
    },
    skill: {
      prompt: 'Use the release-notes skill to draft notes for the latest tag.',
      steps: [
        { t: 'skill', skill: 'release-notes', content: ['# release-notes skill', '', 'Group commits between two tags into Added / Fixed / Changed.', 'Leave out commits that only touch CI configuration.'] },
        { t: 'tool', name: 'bash', summary: 'rpi skill run release-notes -- --from v0.4.1 --to v0.4.2', elapsed: '1.4s', output: ['Loaded skill release-notes (revision 3)', 'Collecting commits v0.4.1..v0.4.2: 18 commits', 'Reading CHANGELOG.md … 3 unreleased sections', 'Draft written to .rpi/out/release-notes-0.4.2.md'] },
        { t: 'tool', name: 'read', summary: '.rpi/out/release-notes-0.4.2.md', elapsed: '0.1s', output: ['## v0.4.2', '', '### Added', '- Rate limiting for the public HTTP API (`RATE_LIMIT_PER_MINUTE`)', '- `--dry-run` flag for the migration command', '', '### Fixed', '- Login no longer fails when the session TTL is shorter than one hour', '', '### Changed', '- Retry policy for outbound calls is now defined in one place'] },
        { t: 'say', md: ['Here is the draft from the `release-notes` skill, grouped from the 18 commits between `v0.4.1` and `v0.4.2`:', '', '### Added', '- Rate limiting for the public HTTP API, configurable with `RATE_LIMIT_PER_MINUTE`', '- `--dry-run` flag for the migration command', '', '### Fixed', '- Login no longer fails when the session TTL is shorter than one hour', '', '### Changed', '- The retry policy for outbound calls is now defined in one place', '', 'It is saved at `.rpi/out/release-notes-0.4.2.md`.'] },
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
        const final = step.failed ? 'failed' : 'completed';
        toolPanel({ name: step.name, summary: step.summary, elapsed: step.elapsed, status: final, exit: step.failed ? (step.exit ?? 1) : 0, output: step.output, kind, expanded: state.expandedAll, replace: p });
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
        let html = '';
        for (const c of chunks) {
          if (playing !== token) return;
          html += c; a.innerHTML = html; usage.output += 64;
          renderFooter(); scrollEnd(); pinEditor();
          await new Promise((r) => requestAnimationFrame(() => r()));
          await sleep(120);
        }
        usage.ctxTokens += 2400; usage.cost += 0.0082; usage.hit = 94.6;
      }
    }
    setEditorWorking(false); playing = null; renderFooter(); scrollEnd(); editor.textEl && editor.textEl.focus();
  }

  // Slash registry: built-ins from crates/rpi-cli/src/interactive_tui/commands.rs (pi-rust v1.4.0)
  // and FRONTEND_COMMANDS from the rpi-tui extension (app.rs). Order is the real /help order.
  const SLASH = [
    ["/help", "Show available commands"],
    ["/history", "Browse history: /history [older|newer|latest] (default: older)"],
    ["/clear", "Start a new session (the previous one stays saved)"],
    ["/exit", "Exit the application"],
    ["/version", "Show version information"],
    ["/changelog", "Show latest release changes (/changelog all for history)"],
    ["/hotkeys", "Show keyboard shortcuts"],
    ["/model", "Choose a model (selector)"],
    ["/provider", "Switch provider now, or add/remove provider configuration"],
    ["/thinking", "Set thinking level (selector)"],
    ["/tools", "Toggle tools on/off"],
    ["/images", "Toggle inline images"],
    ["/session", "List saved sessions"],
    ["/theme", "Choose a theme (selector)"],
    ["/compact", "Compact the conversation"],
    ["/copy", "Copy last reply to clipboard"],
    ["/export", "Export session (supports: md, html, jsonl)"],
    ["/fork", "Fork the session into a new one"],
    ["/clone", "Duplicate the current session"],
    ["/tree", "Navigate the current session tree"],
    ["/login", "Log in to a provider (selector, API key, or OAuth)"],
    ["/logout", "Remove saved provider credentials"],
    ["/trust", "Trust the current project"],
    ["/name", "Set session display name"],
    ["/import", "Import a session file (path)"],
    ["/settings", "Open settings menu"],
    ["/scoped-models", "Choose models for Ctrl+P cycling"],
    ["/share", "Share session (gist via gh, or clipboard)"],
    ["/skills", "List skills or invoke one with optional instructions"],
    ["/context", "Browse loaded context files, skills, and prompts (Esc to close)"],
    ["/usage", "Show token, cost, and cache totals for this session"],
    ["/reload", "Reload extensions, skills, prompts"],
    ["/abort", "Cancel the active operation"],
    ["/commands", "List commands"],
    ["/dequeue", "Recall queued drafts"],
    ["/detach-images", "Remove staged images"],
    ["/draft-next", "Load the next recovered draft"],
    ["/find", "Search the visible transcript"],
    ["/models", "List available models"],
    ["/older", "Load earlier messages"],
    ["/prompts", "Browse prompt templates"],
    ["/queue", "List pending messages"],
    ["/resume-pending", "Continue an interrupted run"],
  ];

  function refreshMenu() {
    const draft = editor.textEl.textContent;
    const m = /^(\/[a-z?_-]*)$/.exec(draft);
    if (!m) { closeMenu(); return; }
    const items = SLASH.filter(([name]) => name.startsWith(m[1]));
    if (!items.length) { closeMenu(); return; }
    const prev = state.menu ? state.menu.items[state.menu.sel]?.[0] : null;
    const sel = Math.max(0, items.findIndex(([name]) => name === prev));
    state.menu = { items, sel };
    paintMenu();
  }
  function paintMenu() {
    let popup = document.getElementById('slash-popup');
    if (!state.menu) { popup?.remove(); return; }
    if (!popup) { popup = document.createElement('div'); popup.id = 'slash-popup'; document.getElementById('dock').prepend(popup); }
    const VISIBLE = 5, items = state.menu.items;
    const first = Math.max(0, Math.min(state.menu.sel - Math.floor(VISIBLE / 2), items.length - VISIBLE));
    popup.innerHTML = items.slice(first, first + VISIBLE).map(([name, desc], k) => {
      const idx = first + k, sel = idx === state.menu.sel;
      return `<div class="srow" data-idx="${idx}" title="${esc(tr('点击执行', 'Click to run'))}"><span class="${sel ? 'fg-accent' : 'fg-muted'}">${sel ? '→ ' : '  '}${esc(name)}</span> <span class="fg-muted">${esc(desc)}</span></div>`;
    }).join('');
    popup.querySelectorAll('.srow').forEach((row) => {
      row.onclick = (e) => { e.preventDefault(); e.stopPropagation(); runSlashCommand(items[Number(row.dataset.idx)][0]); };
    });
  }
  function runSlashCommand(name) {
    const el = editor.textEl;
    closeMenu();
    el.textContent = ''; el.classList.add('empty');
    el.focus();
    runCommand(name);
  }
  function closeMenu() { if (!state.menu) return; state.menu = null; paintMenu(); }
  // ---------- Input handling ----------
  function onEditorKey(e) {
    const el = editor.textEl;
    const text = el.textContent;
    if (state.menu) {
      // completion.rs: while the popup is open, ↑/↓ move the selection, Tab/Enter accept, Esc closes.
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); state.menu.sel = (state.menu.sel + (e.key === 'ArrowDown' ? 1 : -1) + state.menu.items.length) % state.menu.items.length; paintMenu(); return; }
      // Tab always accepts the selection. Enter only accepts when the typed text is a
      // strict prefix; a complete command match closes the menu and lets Enter run it.
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        const pick = state.menu.items[state.menu.sel];
        const complete = el.textContent.trim() === pick[0];
        if (e.key === 'Enter' && complete) { closeMenu(); /* fall through: Enter runs the command */ }
        else {
        e.preventDefault(); el.textContent = pick[0] + ' '; el.classList.remove('empty'); closeMenu(); return; }
      }
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const cmd = text.trim();
      el.textContent = ''; el.classList.add('empty');
      if (!cmd) return;
      if (cmd.startsWith('/')) runCommand(cmd);
      else { // A typed prompt that matches a scenario plays that scenario; anything else plays the selected one.
        const hit = Object.keys(SCRIPTS).find((k) => SCRIPTS[k].prompt === cmd);
        const k = hit ?? $('#script').value;
        if (!hit) SCRIPTS[k].prompt = cmd;
        playScript(k);
      }
      return;
    }
    if (e.key === 'Escape') { if (playing) { playing = null; setEditorWorking(false); push(span('fg-warning', '❌ Operation aborted')); renderEditor(); scrollEnd(); } return; }
    if (e.ctrlKey && e.key === 'o') { e.preventDefault(); state.expandedAll = !state.expandedAll; toggleAll(); return; }
    if (e.ctrlKey && (e.key === 't' || e.key === 'T')) { e.preventDefault(); state.showThinking = !state.showThinking; document.querySelectorAll('.thinking-row').forEach((r) => r.classList.toggle('hidden', !state.showThinking)); return; }
    if (e.ctrlKey && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); const M = ['(sample-provider) reasoner', '(sample-provider) reasoner-mini', '(sample-provider) fast']; state.model = M[(M.indexOf(state.model) + 1) % M.length]; renderFooter(); return; }
    if (e.ctrlKey && (e.key === 'x' || e.key === 'X')) { e.preventDefault(); const last = [...document.querySelectorAll('.md-row')].pop(); if (last) { navigator.clipboard?.writeText(last.textContent).catch(() => {}); push(span('fg-dim', 'Copied last reply to clipboard')); } return; }
    if (e.ctrlKey && e.key === 'c') { e.preventDefault(); el.textContent = ''; el.classList.add('empty'); return; }
  }
  function toggleAll() {
    // Re-render each tool panel at the new depth, keeping its place in the transcript.
    document.querySelectorAll('.panel').forEach((p) => { if (p.__spec) toolPanel({ ...p.__spec, expanded: state.expandedAll, replace: p }); });
  }
  function runCommand(cmd) {
    push(span('fg-accent', cmd));
    const [c, ...args] = cmd.slice(1).split(/\s+/);
    switch (c) {
      case 'help': showHelp(); break;
      case 'commands': showCommands(args.join(' ')); break;
      case 'hotkeys': showHotkeys(); break;
      case 'version': case 'v': showVersion(); break;
      case 'usage': showUsage(); break;
      case 'theme': {
        const t = args[0]; if (t && ['dark', 'light', 'monochrome'].includes(t)) { setTheme(t); push(span('fg-success', `✓ Theme set to ${t}`)); }
        else showThemeMenu(); break;
      }
      case 'new': newSession(); return;
      case 'clear': clear(); welcome(); renderEditor(); return;
      case 'model': push('  ' + span('fg-accent', '❯ (sample-provider) reasoner') + '   ' + span('fg-muted', '(sample-provider) reasoner-mini   (sample-provider) fast')); push('  ' + span('fg-dim', 'Use /model <name> to switch')); break;
      case 'thinking': state.thinking = args[0] || 'medium'; push('  ' + span('fg-success', `✓ Thinking level: ${state.thinking}`)); renderFooter(); break;
      case 'tools': push('  ' + INVENTORY.tools.map((t) => span('fg-success', '✓ ' + t)).join('   ')); break;
      case 'skills': push('  ' + INVENTORY.skills.map((t) => span('fg-accent', t)).join('   ')); break;
      case 'compact': push(span('fg-muted', 'Compacting… ') + span('fg-success', 'done') + span('fg-dim', '  23.1k → 4.2k tokens')); usage.ctxTokens = 4200; break;
      case 'abort': push(span('fg-warning', '❌ Operation aborted')); break;
      case 'export': push(span('fg-success', '✓ Exported to ~/demo-project/demo-session.html')); break;
      case 'session': push('  ' + span('fg-accent', 'Session'.padEnd(12)) + span('fg-muted', SESSION.name)); push('  ' + span('fg-accent', 'Branch'.padEnd(12)) + span('fg-muted', SESSION.branch)); break;
      case 'settings': push('  ' + span('fg-accent', 'editorPaddingX'.padEnd(18)) + span('fg-muted', '1')); push('  ' + span('fg-accent', 'autocompleteItems'.padEnd(18)) + span('fg-muted', '5')); push('  ' + span('fg-accent', 'doubleEscape'.padEnd(18)) + span('fg-muted', 'tree')); break;
      case 'changelog': push(`<span class="fg-heading b">What's New</span>`); push('  ' + span('fg-muted', 'rpi-tui 0.24.5-preview')); push('  ' + span('fg-dim', '• Footer context badge now reads from the settled usage snapshot.')); push('  ' + span('fg-dim', '• Tool panels keep their live card until settlement.')); break;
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
  $('#play').onclick = () => { if (playing) { playing = null; setEditorWorking(false); $('#play').textContent = tr('播放', 'Play'); return; } $('#play').textContent = tr('停止', 'Stop'); playScript($('#script').value).finally(() => { $('#play').textContent = tr('播放', 'Play'); }); };
  $('#script').onchange = () => { newSession(); };
  const THEMES = ['dark', 'light', 'monochrome'];
  function setTheme(t) { document.documentElement.dataset.theme = t; localStorage.setItem('rpi-demo-tui-theme', t); }
  setTheme(THEMES.includes(localStorage.getItem('rpi-demo-tui-theme')) ? localStorage.getItem('rpi-demo-tui-theme') : 'dark');
  function applyLang() {
    const l = zh() ? 'zh' : 'en';
    $('#langBtn').textContent = l === 'zh' ? 'EN' : '中文';
    $('#newBtn').textContent = tr('新会话', 'New session');
    $('#themeBtn').textContent = tr('主题', 'Theme');
    $('#helpBtn').textContent = tr('帮助', 'Help');
    $('#loadingText').textContent = tr('正在加载演示…', 'Loading demo…');
    document.querySelector('.demo-bar .l').textContent = tr('▶ 演示脚本', '▶ Demo script');
    document.querySelectorAll('.demo-bar .hide-sm, .demo-bar > span:last-child').forEach((el) => {
      const t = el.textContent.trim();
      if (t.includes('命令')) el.textContent = tr('/ 命令', '/ commands');
      if (t.includes('补全')) el.textContent = tr('Tab 补全', 'Tab complete');
      if (t.includes('中止')) el.textContent = tr('Esc 中止', 'Esc abort');
      if (t.includes('展开')) el.textContent = tr('Ctrl+O 展开工具', 'Ctrl+O expand tools');
      if (t.includes('下方输入框')) el.textContent = tr('在下方输入框直接打字也可以', 'You can also type in the input below');
    });
    $('#play').textContent = playing ? tr('停止', 'Stop') : tr('播放', 'Play');
    $('#back').textContent = tr('← 返回入口', '← Back to index');
    const opts = {
      debug: tr('排查登录失败（bash / read / edit）', 'Debug login failures (bash / read / edit)'),
      refactor: tr('重构工具模块（多文件编辑）', 'Refactor the tool module (multi-file edit)'),
      review: tr('审阅变更（git diff + 任务列表）', 'Review changes (git diff + todo list)'),
      skill: tr('调用技能（skill 框）', 'Run a skill (skill box)'),
    };
    document.querySelectorAll('#script option').forEach((o) => { if (opts[o.value]) o.textContent = opts[o.value]; });
  }
  document.querySelectorAll('.tb-btn').forEach((b) => b.onclick = () => { const m = b.dataset.tbm; if (m === 'new') newSession(); if (m === 'theme') { const cur = document.documentElement.dataset.theme || 'dark'; setTheme(THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]); } if (m === 'help') { push(span('fg-accent', '/hotkeys')); showHotkeys(); } if (m === 'lang') window.rpiDemoSetLang(zh() ? 'en' : 'zh'); });

  // ---------- Boot ----------
  applyLang();
  newSession();
  requestAnimationFrame(() => { const l = $('#loading'); if (l) l.remove(); });
  editor.textEl && editor.textEl.focus();
  window.addEventListener('resize', () => scrollEnd());
})();
