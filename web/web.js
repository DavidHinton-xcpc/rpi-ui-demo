/* rpi-web 0.2.5-preview demo — vanilla JS replica of the React frontend.
   Markup mirrors App.tsx / ProjectSidebar.tsx / ToolDisclosure.tsx / LoginScreen.tsx.
   All content is scripted; nothing leaves the browser. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const root = $('#root');
  const i = (name, size = 16) => `<i class="i icon-${name}" style="--s:${size}px" aria-hidden="true"></i>`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ---------- data ----------
  const PROJECTS = [
    { id: 'p1', name: 'demo-project', sessions: [
      { id: 's1', title: '同步网页', time: '50m', active: true },
      { id: 's2', title: 'New session', time: '13m' },
      { id: 's3', title: 'RPI Web PR合并回归与预览', time: '4h' },
      { id: 's4', title: '实施文件机制改进方案', time: '14h' },
    ]},
    { id: 'p2', name: 'omyds', sessions: [] },
    { id: 'p3', name: 'task', sessions: [] },
  ];
  const RECENT = [
    { title: '同步网页', project: 'demo-project', time: '50m', running: true },
    { title: 'New session', project: 'demo-project', time: '13m' },
    { title: 'RPI Web PR合并回归与预览', project: 'demo-project', time: '4h' },
    { title: '实施文件机制改进方案', project: 'demo-project', time: '14h' },
  ];
  const state = {
    theme: localStorage.getItem('rpi-demo-web-theme') || 'light',
    lang: localStorage.getItem('rpi-demo-web-lang') || 'zh',
    signedIn: false, sidebar: !matchMedia('(max-width: 767px)').matches, mobileSheet: false, settings: false, workbench: false,
    model: 'Xing4.1-Preview (TeleAI, 1M ctx…', thinking: 'High',
    toolDisplay: 'grouped', running: false, expandedThinking: false,
  };
  const zh = () => state.lang === 'zh';
  const T = (en, cn) => (zh() ? cn : en);
  const ICONS = { read: 'file-text', bash: 'terminal', edit: 'pencil', write: 'file-pen', grep: 'search', glob: 'file-search', ls: 'folder', list: 'folder', web: 'globe', webfetch: 'globe', websearch: 'globe', codemode: 'code-xml' };

  // ---------- markdown ----------
  function md(src) {
    const lines = src.split('\n'); let out = '', inCode = false, list = null;
    const inline = (s) => esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="#" onclick="return false">$1</a>');
    const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
    for (const raw of lines) {
      if (raw.startsWith('```')) { closeList(); out += inCode ? '</code></pre>' : `<pre><code class="lang-${esc(raw.slice(3).trim())}">`; inCode = !inCode; continue; }
      if (inCode) { out += esc(raw) + '\n'; continue; }
      if (!raw.trim()) { closeList(); continue; }
      const h = /^(#{1,3})\s+(.*)/.exec(raw); if (h) { closeList(); out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; continue; }
      const ul = /^[-*]\s+(.*)/.exec(raw); if (ul) { if (list !== 'ul') { closeList(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(ul[1])}</li>`; continue; }
      const ol = /^\d+\.\s+(.*)/.exec(raw); if (ol) { if (list !== 'ol') { closeList(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(ol[1])}</li>`; continue; }
      const bq = /^>\s?(.*)/.exec(raw); if (bq) { closeList(); out += `<blockquote>${inline(bq[1])}</blockquote>`; continue; }
      closeList(); out += `<p>${inline(raw)}</p>`;
    }
    closeList(); if (inCode) out += '</code></pre>';
    return out;
  }

  // ---------- pieces ----------
  function brandMark(size = 28) { return `<span class="brand-mark${size > 40 ? ' large' : ''}"><img class="rpi-logo" src="../assets/rpi-logo.png" width="${size}" height="${size}" alt=""></span>`; }
  function sidebar() {
    const groups = PROJECTS.map((p) => `
      <section class="project-group ${p.id === 'p1' ? 'selected-project' : ''}" data-pid="${p.id}">
        <div class="project-group-header">
          <button class="icon-button project-collapse" aria-label="collapse">${i('chevron-down', 14)}</button>
          <span class="project-name">${i('folder', 14)}<span>${esc(p.name)}</span></span>
          <button class="icon-button project-menu-trigger" aria-label="menu">${i("ellipsis")}</button>
        </div>
        <div class="project-chats">
          ${p.sessions.map((s) => `
            <button class="session-row ${s.id === 's1' ? 'active' : ''}" data-sid="${s.id}">
              <span class="tree-mark">${s.id === 's1' ? '└' : s.id === 's2' ? '├' : '├'}</span>
              <span><strong>${esc(s.title)}</strong></span><span class="when">${esc(s.time)}</span>
              ${s.running ? '<span class="status-dot"></span>' : ''}
            </button>`).join('')}
          ${p.sessions.length === 0 ? `<button class="project-empty">Start your first chat ${i('plus', 12)}</button>` : ''}
        </div>
      </section>`).join('');
    return `
      <aside class="sidebar ${state.sidebar ? "open" : ""}" id="sidebar">
        <div class="sidebar-brand">
          ${brandMark()} <span>rpi</span> <span class="brand-caption">${T('workspace', '工作区')}</span>
          <span class="sidebar-brand-versions"><span class="brand-version" title="当前版本 v0.2.5-preview">v0.2.5-preview</span><span class="brand-version brand-host-version" title="host 1.2.1">host 1.2.1</span></span>
          <button class="icon-button mobile-only" aria-label="close sidebar">${i('x', 16)}</button>
        </div>
        <div class="sidebar-primary-actions">
          <button class="sidebar-new-chat new">${i('square-pen', 16)}<span>${T('New session', '新建会话')}</span><kbd>Ctrl N</kbd></button>
          <button class="sidebar-new-chat">${i('search', 16)}<span>${T('Search chats', '搜索会话')}</span><kbd>Ctrl K</kbd></button>
          <button class="sidebar-new-chat recent-chats-heading">${i('clock-3', 16)}<span>${T('Recent chats', '最近会话')}</span>${i('chevron-down', 14)}</button>
        </div>
        <section class="recent-sessions" id="recent">
          <div class="recent-session-list">
            ${RECENT.map((r) => `<button class="session-row ${r.running ? 'active' : ''}"><span class="tree-mark"></span><span><strong>${esc(r.title)}</strong></span><span class="when">${esc(r.time)}</span>${r.running ? '<span class="status-dot"></span>' : ''}</button>`).join('')}
          </div>
        </section>
        <div class="project-section-heading"><span>${T('Projects', '项目')}</span><div><button class="icon-button" aria-label="archived">${i('archive', 14)}</button><button class="icon-button" aria-label="new project">${i('plus', 16)}</button></div></div>
        <nav class="project-tree" aria-label="项目与会话">${groups}</nav>
        <div class="sidebar-bottom slim-bottom">
          <button class="sidebar-settings-row" id="settingsBtn">${i('settings-2', 15)}<span>${T('Settings', '设置')}</span><kbd>Ctrl ,</kbd></button>
          <div class="sidebar-node"><span class="status-dot"></span><span class="nm">${T('Local workspace', '本机节点')}</span>${i('chevron-right', 14)}</div>
        </div>
      </aside>
      <button class="sidebar-backdrop" aria-label="dismiss sidebar" onclick="return false"></button>
      <div class="sidebar-splitter" role="separator" aria-label="resize sidebar"></div>`;
  }
  function toolbar() {
    return `
      <header class="toolbar">
        <div class="toolbar-left">
          <button class="icon-button" id="toggleSidebar" aria-label="toggle sidebar">${i('panel-left', 17)}</button>
          <div class="breadcrumb"><span class="breadcrumb-project">demo-project</span><span aria-hidden="true">·</span><h1>${T('同步网页', '同步网页')}</h1></div>
          <button type="button" class="mobile-session-switcher" id="mobileSwitcher" aria-label="switch session" aria-expanded="false">
            <span><small>demo-project</small><strong>同步网页</strong>${state.running ? '<small class="mobile-session-status"><span class="status-dot"></span> working</small>' : ''}</span>
            ${i('chevron-down', 15)}
          </button>
        </div>
        <div class="toolbar-actions">
          <button type="button" class="icon-button" aria-label="message search">${i('search', 17)}</button>
          <button type="button" class="icon-button" aria-label="immersive view">${i('maximize-2', 17)}</button>
          <span class="connection" title="ready"><span class="status-dot"></span> <span>${T('ready', '就绪')}</span></span>
          <button type="button" class="icon-button" aria-label="timeline">${i('list-ordered', 17)}</button>
          <button type="button" class="icon-button" aria-label="files">${i('files', 17)}</button>
        </div>
      </header>`;
  }
  function welcome() {
    return `<div class="welcome">
      <div class="welcome-symbol">${brandMark(58)}<span>demo-project</span></div>
      <h2>${T('What shall we build?', '今天想做点什么？')}</h2>
      <p>${T('Describe a task. Your project files and conversations stay together.', '描述一个任务，从当前项目开始。')}</p>
      <div class="suggestions">
        <button data-fill="${esc(T('Read the current project and introduce its structure and main entry points.', '读取当前项目，介绍项目结构和主要入口。'))}">${i('sparkles', 17)} ${T('Explore this project', '了解当前项目')} ${i('sparkles', 14)}</button>
        <button data-fill="${esc(T('Review the current Git changes and point out possible problems.', '审阅当前 Git 变更，指出可能存在的问题。'))}">${i('code-xml', 17)} ${T('Review recent changes', '审阅代码变更')} ${i('code-xml', 14)}</button>
        <button data-fill="${esc(T('Read the TODOs and unfinished features in this project and suggest the next piece of work.', '读取当前项目的 TODO 和未完成功能，建议下一项工作。'))}">${i('bot', 17)} ${T('Find the next task', '寻找下一项工作')} ${i('bot', 14)}</button>
      </div>
    </div>`;
  }
  function userMsg(text) {
    return `<div class="message user"><div class="message-heading"><span class="user-avatar">${T('U', '我')}</span></div><div class="message-body"><div class="plain-message"><p>${esc(text)}</p></div></div></div>`;
  }
  function assistantMsg(html, streaming = false) {
    return `<div class="message assistant"><div class="message-heading">${brandMark(24)}<strong>rpi</strong></div><div class="message-body"><div class="prose">${html}${streaming ? '<span class="cursor">▍</span>' : ''}</div>
      <div class="message-actions"><button class="message-copy" title="copy">${i('copy', 13)} ${T('Copy', '复制')}</button><button class="message-copy" title="fork">${i('git-branch', 13)}</button><button class="message-copy" title="retry">${i('refresh-cw', 13)}</button><button class="message-copy" title="read aloud">${i('volume-2', 13)}</button></div></div></div>`;
  }
  function toolRow({ name, target, status = 'done', elapsed = '', meta = '', detail = '', kind = 'tool' }) {
    const ic = ICONS[name] || 'wrench';
    const statusIcon = status === 'running' ? `<span class="spin">${i('loader-circle', 13)}</span>` : status === 'failed' ? `<span style="color:var(--danger)">${i('circle-alert', 13)}</span>` : status === 'waiting' ? i('circle-dashed', 13) : `<span class="tool-success-mark">${i('check', 13)}</span>`;
    const summary = `<summary><span class="tool-status">${statusIcon}</span><span class="tool-summary-text"><span class="tool-action">${esc(name)}</span>${target ? `<span class="tool-target">${esc(target)}</span>` : ''}${meta ? `<span class="tool-summary-meta">${esc(meta)}</span>` : ''}</span>${elapsed ? `<span class="tool-elapsed">${esc(elapsed)}</span>` : ''}${i('chevron-right', 13)}</summary>`;
    return `<details class="tool-card ${status === 'done' ? 'tool-done' : ''} ${status === 'failed' ? 'failed' : ''}" ${detail && state.toolDisplay === 'flat' ? 'open' : ''}>${summary}${detail ? `<div class="tool-detail">${detail}</div>` : ''}</details>`;
  }
  function toolProcess(steps, elapsed, running = false) {
    const calls = steps.filter((s) => s.t === 'tool');
    const kinds = [...new Set(calls.map((c) => c.name === 'bash' ? 'Run command' : c.name === 'read' ? 'Read file' : c.name === 'edit' ? 'Edit file' : c.name))];
    return `<details class="tool-group" ${state.toolDisplay === 'flat' ? 'open' : ''}><summary><span class="tg-icon">${i('terminal', 14)}</span><span class="tg-label">Tool process</span><span class="tg-sep">·</span><span>${kinds.length} ${kinds[0]}</span><span class="tg-meta">${running ? `<span class="spin">${i('loader-circle', 12)}</span> ${T('Waiting', '等待中')}` : `${esc(elapsed)} <span class="tool-success-mark">${i('check', 12)}</span>`} ${i('chevron-right', 12)}</span></summary>
      <div class="tg-body">${calls.map((c) => `<div class="tg-row"><span class="status">${i('check', 12)}</span><span>${esc(c.name)}</span><code>${esc(c.target || c.summary || '')}</code></div>`).join('')}</div></details>`;
  }
  function thinkingRow(expanded) {
    return `<div class="thinking-row" aria-expanded="${expanded}">${i('sparkles', 13)}<span>${T('Thinking', '思考')}</span>${i('chevron-right', 12)}</div>${expanded ? `<div class="thinking-body">${T('Let me start by reading the handler to see how sessions are created, then check the middleware that answers 401.', '先读取 handler 看会话是如何创建的，再检查返回 401 的中间件。')}</div>` : ''}`;
  }
  function working(text) { return `<div class="working-indicator"><span class="spin">${i('loader-circle', 14)}</span> ${esc(text)}</div>`; }
  function composer() {
    return `<form class="composer-area" id="composerArea" onsubmit="return false">
      <div class="composer">
        <textarea id="draft" placeholder="${T('Send a prompt, or type / for commands…', '发送消息，或输入 / 使用命令…')}" aria-label="send" rows="1"></textarea>
        <div class="composer-footer">
          <div class="composer-options">
            <button type="button" class="composer-attach" aria-label="attach files">${i('paperclip', 14)}</button>
            <div class="composer-runtime-controls">
              <div class="dropdown-anchor"><button type="button" class="composer-model" id="modelBtn"><span>${esc(state.model)}</span>${i('chevron-down', 11)}</button></div>
              <div class="dropdown-anchor"><button type="button" class="composer-thinking" id="thinkBtn"><span>${esc(state.thinking)}</span>${i('chevron-down', 11)}</button></div>
            </div>
          </div>
          <div class="composer-controls"><button type="button" class="send-button" id="send" aria-label="send">${i('arrow-up', 17)}</button></div>
        </div>
        <div class="composer-metrics" id="metrics"></div>
      </div>
    </form>`;
  }
  function renderMetrics() {
    const m = $('#metrics'); if (!m) return;
    const pct = usage.ctx / usage.window * 100;
    const left = `<span class="composer-metric">${i('database', 12)}<strong>${pct.toFixed(0)}%</strong></span><span class="composer-metric">${i('gauge', 12)}<strong>${fmt(usage.ctx)} / ${fmt(usage.window)}</strong></span><span class="composer-metric">${i('timer', 12)}<strong>${state.running ? '0s' : '22s'}</strong></span>`;
    m.innerHTML = `<div style="display:flex;gap:14px;align-items:center;flex:1;min-width:0;flex-wrap:wrap">${left}</div><button type="button" class="composer-metric more" style="border:0;background:transparent;padding:0;color:var(--muted);font-size:10px" id="detailsBtn">${T('details', '明细')}</button>`;
    const db = $('#detailsBtn'); if (db) db.onclick = openSettings;
  }
  const usage = { ctx: 0, window: 1000000, in: 0, out: 0 };
  const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n);

  // ---------- login ----------
  function login() {
    root.innerHTML = `<main class="login-screen">
      <header class="login-header">
        <div class="login-brand"><img class="rpi-logo" src="../assets/rpi-logo.png" width="24" height="24" alt=""><span>rpi</span><span class="login-brand-divider"></span><span class="login-workspace-label">${T('workspace', '工作区')}</span></div>
        <div class="login-preferences">
          <label class="login-language">${i('languages', 16)}<button type="button" class="select-menu-trigger" id="langBtn">${T('English', '简体中文')}</button></label>
          <button type="button" class="login-theme" id="themeBtn" aria-label="switch theme">${state.theme === 'dark' ? i('sun', 17) : i('moon', 17)}</button>
        </div>
      </header>
      <section class="login-center" aria-labelledby="login-title">
        <div class="login-panel">
          <div class="login-mark">${brandMark(52)}</div>
          <h1 id="login-title">${T('Sign in to rpi', '登录 rpi')}</h1>
          <p class="login-intro">${T('Your projects, conversations, and code. In one workspace.', '在一个工作区，连接项目、会话与代码。')}</p>
          <form class="login-form" onsubmit="return false">
            <label for="workspace-password">${T('Workspace password', '工作区密码')}</label>
            <div class="login-password"><input id="workspace-password" type="password" autocomplete="current-password" autofocus><button type="button" class="login-reveal" aria-label="show password">${i('eye', 18)}</button></div>
            <p class="login-hint">${T('Enter the workspace password to continue.', '输入工作区密码后继续。')}</p>
            <div class="login-feedback" id="loginFeedback"></div>
            <button type="submit" class="login-submit" id="loginSubmit" disabled>${T('Sign in', '登录')} ${i('arrow-right', 17)}</button>
          </form>
        </div>
      </section>
      <footer class="login-footer">${i('shield-check', 14)} ${T('Protected workspace', '受保护的工作区')}</footer>
    </main>`;
    const pw = $('#workspace-password'), submit = $('#loginSubmit');
    pw.addEventListener('input', () => { submit.disabled = !pw.value.trim(); });
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter' && pw.value.trim()) { e.preventDefault(); doLogin(); } });
    submit.addEventListener('click', doLogin);
    $('.login-reveal').onclick = () => { pw.type = pw.type === 'password' ? 'text' : 'password'; };
    $('#langBtn').onclick = () => { state.lang = zh() ? 'en' : 'zh'; localStorage.setItem('rpi-demo-web-lang', state.lang); login(); };
    $('#themeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('rpi-demo-web-theme', state.theme); applyTheme(); login(); };
    function doLogin() {
      submit.disabled = true; submit.innerHTML = `<span class="spin">${i('loader-circle', 17)}</span> ${T('Signing in…', '登录中…')}`;
      setTimeout(() => { state.signedIn = true; shell(); }, 700);
    }
  }

  // ---------- shell ----------
  function applyTheme() { document.documentElement.dataset.theme = state.theme === 'dark' ? 'dark' : ''; const mt = $('meta[name=theme-color]'); if (mt) mt.content = state.theme === 'dark' ? '#161618' : '#f5f5f7'; }
  function shell() {
    root.innerHTML = `<div class="workspace">${state.sidebar || isMobile() ? sidebar() : ''}<section class="main-shell">${toolbar()}<main class="main-content chat-layout"><div class="conversation-column" id="column"><div class="transcript-frame"><div class="transcript" id="transcript"><div class="message-list" id="list">${welcome()}</div></div></div>${composer()}</div></div></main></section></div>`;
    wire();
    renderMetrics();
    applyTheme();
  }
  const isMobile = () => matchMedia('(max-width: 767px)').matches;
  function wire() {
    const ts = $('#toggleSidebar'); if (ts) ts.onclick = () => { if (isMobile()) { $('#sidebar')?.classList.toggle('open'); state.sidebar = $('#sidebar')?.classList.contains('open') || false; } else { state.sidebar = !state.sidebar; shell(); } };
    const close = $('.sidebar .mobile-only'); if (close) close.onclick = () => { $('#sidebar').classList.remove('open'); };
    const sb = $('.sidebar-backdrop'); if (sb) sb.onclick = () => { $('#sidebar').classList.remove('open'); };
    $('#settingsBtn').onclick = openSettings;
    $('#mobileSwitcher').onclick = openSheet;
    document.querySelectorAll('.suggestions button').forEach((b) => b.onclick = () => { $('#draft').value = b.dataset.fill; $('#draft').focus(); autosize(); });
    document.querySelectorAll('.session-row').forEach((b) => b.onclick = () => { document.querySelectorAll('.session-row').forEach((x) => x.classList.remove('active')); b.classList.add('active'); $('#sidebar')?.classList.remove('open'); closeSheet(); });
    $('#send').onclick = send;
    const d = $('#draft'); d.addEventListener('input', () => { autosize(); slash(); });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !isMobile()) { e.preventDefault(); send(); }
      if (e.key === 'Escape') { const m = $('.slash-menu'); if (m) m.remove(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const m = $('.slash-menu'); if (m) { e.preventDefault(); const items = [...m.querySelectorAll('.slash-item')]; let k = items.findIndex((x) => x.classList.contains('sel')); items[k]?.classList.remove('sel'); k = (k + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[k].classList.add('sel'); items[k].scrollIntoView({ block: 'nearest' }); } }
    });
    $('#modelBtn').onclick = (e) => { e.stopPropagation(); popover(e.currentTarget.parentElement, [['zcode', ['Xing4.1-Preview (TeleAI, 1M ctx…)', 'glm-4.6', 'hy4free']], ['teleai', ['Xing4.1-Preview']], ['deepseek', ['DeepSeek V4.1 Flash (OpenCo…']]], (v) => { state.model = v; shell(); }); };
    $('#thinkBtn').onclick = (e) => { e.stopPropagation(); popover(e.currentTarget.parentElement, [['Thinking level', ['Off', 'Low', 'Medium', 'High', 'xhigh']]], (v) => { state.thinking = v; shell(); }); };
    document.addEventListener('click', () => document.querySelectorAll('.dropdown-popover').forEach((p) => p.remove()), { once: true });
    document.addEventListener('click', (e) => { if (e.target.closest('.thinking-row')) { const r = e.target.closest('.thinking-row'); const b = r.nextElementSibling; r.setAttribute('aria-expanded', String(r.getAttribute('aria-expanded') !== 'true')); if (b) b.style.display = r.getAttribute('aria-expanded') === 'true' ? '' : 'none'; } });
  }
  function autosize() { const d = $('#draft'); d.style.height = 'auto'; d.style.height = Math.min(220, d.scrollHeight) + 'px'; }
  function popover(anchor, groups, onPick) {
    document.querySelectorAll('.dropdown-popover').forEach((p) => p.remove());
    const p = document.createElement('div'); p.className = 'dropdown-popover'; p.setAttribute('role', 'listbox');
    p.innerHTML = `<button type="button" class="dropdown-item" role="option"><span style="display:inline-flex;align-items:center;gap:7px">${i('sliders-horizontal', 14)} ${T('Runtime settings', '运行时设置')}</span><span class="muted" style="font-size:10px">${T('Defaults & tools', '默认模型与工具')}</span></button>` +
      groups.map(([g, items]) => `<div class="dropdown-group-label">${esc(g)}</div>` + items.map((v) => `<button type="button" class="dropdown-item" role="option" data-v="${esc(v)}"><span>${esc(v)}</span>${i('check', 13)}</button>`).join('')).join('');
    anchor.appendChild(p);
    p.querySelectorAll('.dropdown-item[data-v]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); onPick(b.dataset.v); p.remove(); });
    p.querySelector('.dropdown-item:not([data-v])').onclick = (e) => { e.stopPropagation(); p.remove(); openSettings(); };
    p.addEventListener('click', (e) => e.stopPropagation());
    setTimeout(() => document.addEventListener('click', () => p.remove(), { once: true }), 0);
  }
  // slash menu (i18n slash items, verbatim)
  const SLASH = [
    ['/model <provider/model or name>', 'switch model'], ['/thinking <level>', 'set thinking level'], ['/tools', 'review and toggle the active tool set'],
    ['/compact [instructions]', 'summarize the conversation to shrink the context'], ['/continue', 'resume the run that recovery left interrupted'], ['/abort', 'stop the current run'],
    ['/new', 'start a fresh session'], ['/help', 'list the commands this host supports'],
  ];
  function slash() {
    const d = $('#draft'); const v = d.value; const m = $('.slash-menu');
    if (!v.startsWith('/')) { m?.remove(); return; }
    const items = SLASH.filter(([c]) => c.startsWith(v.split(' ')[0]));
    if (!m) { const el = document.createElement('div'); el.className = 'slash-menu'; $('#composerArea').appendChild(el); }
    const menu = $('.slash-menu');
    menu.innerHTML = items.map(([c, dsc]) => `<button type="button" class="slash-item" data-c="${esc(c)}"><code>${esc(c)}</code><span>${esc(dsc)}</span></button>`).join('');
    menu.querySelector('.slash-item')?.classList.add('sel');
    menu.querySelectorAll('.slash-item').forEach((b) => b.onclick = () => { d.value = b.dataset.c.split(' ')[0] + ' '; d.focus(); slash(); });
  }
  function openSheet() {
    state.mobileSheet = true;
    const bd = document.createElement('div'); bd.className = 'mobile-session-backdrop'; bd.setAttribute('role', 'presentation'); bd.onclick = closeSheet;
    bd.innerHTML = `<section class="mobile-session-sheet" role="dialog" aria-modal="true" aria-label="switch session" onclick="event.stopPropagation()">
      <div class="mobile-session-sheet-heading"><h2>${T('Switch session', '切换会话')}</h2><button type="button" class="icon-button" aria-label="close">${i('x', 16)}</button></div>
      <input class="mobile-session-search" placeholder="${T('Search', '搜索')}" aria-label="search">
      <div class="mobile-session-list">
        ${RECENT.map((r, k) => `<button type="button" class="mobile-session-option ${k === 0 ? 'selected' : ''}"><span class="mobile-session-option-status ${r.running ? 'running' : ''}"></span><span class="mobile-session-option-copy"><strong>${esc(r.title)}</strong><small>${esc(r.project)}${r.running ? ` · ${T('working', '执行中')}` : ''}</small></span>${k === 0 ? i('check', 15) : ''}</button>`).join('')}
      </div></section>`;
    bd.querySelector('.icon-button').onclick = closeSheet;
    document.body.appendChild(bd);
  }
  function closeSheet() { document.querySelectorAll('.mobile-session-backdrop').forEach((x) => x.remove()); state.mobileSheet = false; }
  function openSettings() {
    const bd = document.createElement('div'); bd.className = 'modal-backdrop'; bd.onclick = closeModal;
    const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="modal-heading"><h2>${T('Settings', '设置')}</h2><button type="button" class="icon-button" aria-label="close">${i('x', 16)}</button></div>
      <form class="project-form workspace-preferences" onsubmit="return false">
        <label>${T('Appearance', '外观')}</label>
        <div class="project-mode" role="group" aria-label="Appearance">${[['system', T('System', '随系统'), ''], ['light', T('Light', '浅色'), 'sun'], ['dark', T('Dark', '深色'), 'moon']].map(([v, l, ic]) => `<button type="button" aria-pressed="${state.theme === v}" data-theme-v="${v}">${ic ? i(ic, 16) : ''}${l}</button>`).join('')}</div>
        <div class="settings-row settings-row-tool-display" style="margin-top:16px"><div class="settings-row-label"><label>${T('Tool message display', '工具消息展示')}</label></div>
          <div class="project-mode" role="group">${[['grouped', T('Grouped', '分组摘要')], ['flat', T('Flat', '平铺')]].map(([v, l]) => `<button type="button" aria-pressed="${state.toolDisplay === v}" data-tool-v="${v}">${state.toolDisplay === v ? i('check', 14) : ''}${l}</button>`).join('')}</div></div>
        <label for="settings-language" style="display:block;margin:16px 0 8px;font-size:12px;color:var(--muted)">${T('Language', '语言')}</label>
        <div class="select-menu"><button type="button" class="select-menu-trigger"><span>${T('English', '简体中文')}</span>${i('chevron-down', 15)}</button></div>
        <div class="auto-archive-settings"><div class="settings-row"><div class="settings-row-label"><label>${T('Auto-archive inactive chats', '自动归档不活跃的聊天')}</label><span class="settings-row-hint">${T('Archive local chats after a period of inactivity', '将一段时间未活动的本地聊天归档')}</span></div><div class="select-menu" style="width:96px;flex:none"><button type="button" class="select-menu-trigger"><span>15 days</span>${i('chevron-down', 15)}</button></div></div></div>
        <div class="footer-metric-settings"><details class="footer-metric-collapse"><summary class="settings-row footer-metric-summary" style="padding:6px 0"><div class="settings-row-label"><label>${T('Footer readouts', '页脚读数')}</label><span class="settings-row-hint">${T('Choose which readouts the composer footer shows.', '选择输入框页脚显示哪些读数。')}</span></div></summary>
          ${['context', 'tokens', 'elapsed'].map((k) => `<div class="settings-row"><div class="settings-row-label"><label>${{ context: T('Context usage', '上下文占用'), tokens: T('Tokens in / out', 'Token 输入 / 输出'), elapsed: T('Turn elapsed', '本轮耗时') }[k]}</label></div><span class="settings-switch"><input type="checkbox" checked></span></div>`).join('')}
        </details></div>
        <p class="muted" style="font-size:11px;margin:14px 0 0">${T('The model names a chat after its first prompt, a compaction, or a fork’s first prompt.', '模型会在首轮提问、压缩或分支首轮提问后为会话命名。')}</p>
        <button type="button" class="settings-sign-out" id="signOut">${i('log-out', 14)} ${T('Sign out', '退出登录')}</button>
      </form>`;
    bd.appendChild(m); document.body.appendChild(bd);
    m.querySelector('.modal-heading .icon-button').onclick = closeModal;
    m.querySelectorAll('[data-theme-v]').forEach((b) => b.onclick = () => { state.theme = b.dataset.themeV === 'system' ? 'light' : b.dataset.themeV; localStorage.setItem('rpi-demo-web-theme', state.theme); applyTheme(); openSettings(); });
    m.querySelectorAll('[data-tool-v]').forEach((b) => b.onclick = () => { state.toolDisplay = b.dataset.toolV; openSettings(); });
    m.querySelector('.select-menu-trigger').onclick = () => { state.lang = zh() ? 'en' : 'zh'; localStorage.setItem('rpi-demo-web-lang', state.lang); closeModal(); shell(); };
    $('#signOut').onclick = () => { closeModal(); state.signedIn = false; login(); };
  }
  function closeModal() { document.querySelectorAll('.modal-backdrop').forEach((x) => x.remove()); }

  // ---------- scripts ----------
  const SCRIPTS = {
    debug: { prompt: 'The login page returns 401 for every user since this morning. Find the cause and fix it.', steps: [
      { t: 'think' },
      { t: 'tool', name: 'read', target: 'src/auth/login.rs', elapsed: '0.2s', detail: '<h4>src/auth/login.rs</h4><pre>pub async fn login(req: LoginRequest, store: &SessionStore) -> Result<Session, AuthError> {\n    let user = store.find_user(&req.email).await?;\n    verify_password(&user, &req.password)?;\n    let session = Session::new(user.id, SESSION_TTL);\n    store.put(session).await\n}</pre>' },
      { t: 'tool', name: 'bash', target: 'git log --oneline -8 -- src/auth', elapsed: '0.1s', detail: '<pre>a1f3c9d auth: rotate refresh tokens on login\n7be02aa session: shorten TTL to 15m\nc0d41e2 auth: add rate limiter</pre>' },
      { t: 'tool', name: 'edit', target: 'src/auth/login.rs', elapsed: '0.1s', detail: '<div class="edit-content-heading"><span class="edit-count"><span class="add">+2</span><span class="remove">−1</span></span></div><pre><span style="color:var(--danger)">−    let session = Session::new(user.id, SESSION_TTL);</span>\n<span style="color:var(--green)">+    let session = Session::new(user.id, REFRESH_TTL);\n+    session.rotate_refresh(store).await?;</span></pre>' },
      { t: 'tool', name: 'bash', target: 'cargo test -p auth login', elapsed: '12.4s', detail: '<pre>running 14 tests\ntest auth::login::rejects_expired_token ... ok\ntest auth::login::rotates_refresh_on_login ... ok\ntest result: ok. 14 passed; 0 failed</pre>' },
      { t: 'say', md: '**Root cause:** commit `7be02aa` shortened `SESSION_TTL` to 15 minutes, but the refresh-token rotation added in `a1f3c9d` still reads the old constant, so every refresh looks expired and the middleware answers 401.\n\nFixed in `src/auth/login.rs`: sessions are created with `REFRESH_TTL` and the refresh token is rotated on login. `cargo test -p auth` passes (14/14).' },
    ] },
    review: { prompt: 'Review my uncommitted changes and list anything risky before I commit.', steps: [
      { t: 'tool', name: 'bash', target: 'git status --short', elapsed: '0.1s', detail: '<pre> M crates/rpi-tui/src/editor.rs\n M crates/rpi-tui/src/theme.rs\n?? crates/rpi-tui/src/undo_stack.rs</pre>' },
      { t: 'tool', name: 'bash', target: 'git diff --stat', elapsed: '0.1s', detail: '<pre> crates/rpi-tui/src/editor.rs  | 48 ++++++++------\n crates/rpi-tui/src/theme.rs   |  6 +-\n 2 files changed, 34 insertions(+), 22 deletions(-)</pre>' },
      { t: 'tool', name: 'read', target: 'crates/rpi-tui/src/undo_stack.rs', elapsed: '0.1s', detail: '<h4>crates/rpi-tui/src/undo_stack.rs</h4><pre>pub struct UndoStack&lt;T&gt; { entries: Vec&lt;T&gt;, cursor: usize, limit: usize }\nimpl&lt;T: Clone&gt; UndoStack&lt;T&gt; {\n    pub fn push(&amp;mut self, item: T) {\n        self.entries.truncate(self.cursor);\n        self.entries.push(item);\n        if self.entries.len() &gt; self.limit { self.entries.remove(0); self.cursor -= 1; }</pre>' },
      { t: 'say', md: 'Two things to look at before committing:\n\n1. **`undo_stack.rs:9`** — when the limit is hit, `cursor` is decremented *after* `remove(0)`. If `cursor` was already 0 this underflows in debug builds. Clamp with `saturating_sub(1)`.\n2. **`editor.rs`** — `Ctrl+-` now calls `undo()` even while `working()` is `Some`, which lets a running stream be rewound. Gate it on `self.working().is_none()` like the other edit paths.\n\nThe `theme.rs` change is a pure colour tweak and is safe.' },
    ] },
    toolproc: { prompt: 'Build the frontend, then open the preview and check the login flow in the browser.', steps: [
      { t: 'tool', name: 'bash', target: 'cd packages/rpi-web/frontend && npm run build', elapsed: '42.1s', detail: '<pre>&gt; rpi-web-client@0.1.0 build\n&gt; tsc --noEmit && vite build\n\nvite v6.1.0 building for production…\n✓ 148 modules transformed.\ndist/index.html                   0.46 kB\ndist/assets/index-7f3a2c.js   412.18 kB │ gzip: 128.4 kB\n✓ built in 41.3s</pre>' },
      { t: 'tool', name: 'bash', target: 'npx playwright test e2e/login.spec.ts', elapsed: '18.0s', detail: '<pre>Running 3 tests using 1 worker\n\n  ✓  1 [chromium] › login › shows the password form (2.1s)\n  ✓  2 [chromium] › login › rejects an empty password (1.4s)\n  ✓  3 [chromium] › login › signs in with the workspace password (3.8s)\n\n  3 passed (12.6s)</pre>' },
      { t: 'tool', name: 'read', target: 'e2e/login.spec.ts', elapsed: '0.1s', detail: '<h4>e2e/login.spec.ts</h4><pre>test("signs in with the workspace password", async ({ page }) =&gt; {\n  await page.fill("#workspace-password", PASSWORD);\n  await page.click("button.login-submit");\n  await expect(page.locator(".sidebar")).toBeVisible();\n});</pre>' },
      { t: 'tool', name: 'bash', target: 'git diff --stat', elapsed: '0.1s', detail: '<pre> e2e/login.spec.ts | 12 ++++++++++++\n 1 file changed, 12 insertions(+)</pre>' },
      { t: 'say', md: 'Build and login flow both pass:\n\n- `npm run build` — 148 modules, 41.3s, no type errors.\n- `login.spec.ts` — 3/3 Playwright tests green.\n\nI added one regression test for the empty-password path so the disabled submit state stays covered.' },
    ] },
  };
  let playing = null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function play(key) {
    if (playing) return; const s = SCRIPTS[key] || SCRIPTS.debug; const token = {}; playing = token;
    const list = $('#list'); list.innerHTML = '';
    usage.ctx = 0; renderMetrics();
    const u = document.createElement('div'); u.className = 'transcript-row'; u.innerHTML = userMsg(s.prompt); list.appendChild(u);
    const proc = document.createElement('div'); proc.className = 'transcript-row'; proc.innerHTML = toolProcess(s.steps, '', true); list.appendChild(proc);
    const tail = document.createElement('div'); tail.className = 'transcript-row'; tail.innerHTML = working(T('Processing…', '处理中…')); list.appendChild(tail);
    state.running = true; $('#send').className = 'send-button composer-action-stop'; $('#send').innerHTML = '<span class="stop-indicator"></span>'; renderMetrics(); shellStatus();
    scrollEnd(); await sleep(900);
    for (const st of s.steps) {
      if (playing !== token) return;
      if (st.t === 'think') { const r = document.createElement('div'); r.className = 'transcript-row'; r.innerHTML = thinkingRow(state.expandedThinking); list.insertBefore(r, proc); scrollEnd(); await sleep(1300); }
      else if (st.t === 'tool') {
        const r = document.createElement('div'); r.className = 'transcript-row'; r.innerHTML = toolRow({ name: st.name, target: st.target, status: 'running' });
        if (state.toolDisplay === 'grouped') { const body = proc.querySelector('.tg-body'); const holder = document.createElement('div'); holder.className = 'tg-live'; holder.innerHTML = r.innerHTML; body.appendChild(holder); r.remove(); scrollEnd(); }
        else list.insertBefore(r, proc); scrollEnd();
        await sleep(st.elapsed.endsWith('s') && parseFloat(st.elapsed) > 5 ? 1800 : 900); if (playing !== token) return;
        const done = toolRow({ name: st.name, target: st.target, status: 'done', elapsed: st.elapsed, detail: st.detail });
        if (state.toolDisplay === 'grouped') { const live = proc.querySelector('.tg-live:last-of-type'); if (live) { live.outerHTML = done; } else { const b = proc.querySelector('.tg-body'); const h = document.createElement('div'); h.innerHTML = done; b.appendChild(h.firstChild); } proc.open = true; }
        else r.innerHTML = done;
        usage.ctx += 48200; renderMetrics(); scrollEnd(); await sleep(350);
      } else if (st.t === 'say') {
        tail.remove();
        if (state.toolDisplay === 'grouped') { proc.innerHTML = toolProcess(s.steps, '2m 15s', false); proc.querySelector('.tool-group').open = false; }
        else proc.remove();
        const a = document.createElement('div'); a.className = 'transcript-row'; a.innerHTML = assistantMsg('', true); list.appendChild(a);
        const body = a.querySelector('.prose'); const full = md(st.md); const words = full.split(/(?=<)|\s+/).filter(Boolean);
        // stream: reveal by character ranges to keep HTML intact
        let shown = 0; const step = Math.max(40, Math.round(full.length / 28));
        while (shown < full.length) { shown = Math.min(full.length, shown + step); body.innerHTML = sliceHtml(full, shown) + '<span class="cursor">▍</span>'; scrollEnd(); usage.ctx += 310; renderMetrics(); await sleep(70); if (playing !== token) return; }
        body.innerHTML = full; a.querySelector('.cursor')?.remove();
      }
    }
    finish();
  }
  function sliceHtml(html, n) { // cut rendered HTML at a safe boundary
    const d = document.createElement('div'); d.innerHTML = html; let len = 0; const cut = (node) => { if (node.nodeType === 3) { if (len + node.textContent.length >= n) { node.textContent = node.textContent.slice(0, Math.max(0, n - len)); return true; } len += node.textContent.length; } for (const c of [...node.childNodes]) if (cut(c)) return true; return false; };
    for (const c of [...d.childNodes]) { if (cut(c)) break; }
    return d.innerHTML;
  }
  function finish() { playing = null; state.running = false; const s = $('#send'); if (s) { s.className = 'send-button'; s.innerHTML = i('arrow-up', 17); } renderMetrics(); shellStatus(); }
  function shellStatus() { const m = $('#mobileSwitcher'); if (m) { const st = m.querySelector('.mobile-session-status'); if (state.running && !st) m.querySelector('span').insertAdjacentHTML('beforeend', '<small class="mobile-session-status"><span class="status-dot"></span> working</small>'); if (!state.running && st) st.remove(); } }
  function scrollEnd() { const t = $('#transcript'); if (t) t.scrollTop = t.scrollHeight; }
  function send() {
    const d = $('#draft'); const v = d.value.trim(); if (!v) return;
    if (v.startsWith('/')) { d.value = ''; autosize(); $('.slash-menu')?.remove(); const c = v.slice(1).split(' ')[0]; const row = document.createElement('div'); row.className = 'transcript-row'; row.innerHTML = `<div class="message user"><div class="message-body" style="font-family:var(--mono);font-size:12px">${esc(v)}</div></div>`; $('#list').appendChild(row); const a = document.createElement('div'); a.className = 'transcript-row'; a.innerHTML = assistantMsg(md({ model: `Model is **${esc(state.model)}**. Use \`/model <name>\` to switch.`, thinking: `Thinking level is **${esc(state.thinking)}**.`, tools: 'Active tools: `read` · `bash` · `edit` · `write` · `grep` · `glob` · `webfetch`', compact: 'Compacted: 48.2k → 4.1k tokens.', new: 'Started a fresh session.', help: 'Commands: `/model` `/thinking` `/tools` `/compact` `/continue` `/abort` `/new` `/help`', abort: 'Run aborted.' }[c] || `Unknown command \`/${c}\`. Type \`/help\` for the list.`)); $('#list').appendChild(a); scrollEnd(); return; }
    d.value = ''; autosize();
    const key = $('#script').value; SCRIPTS[key].prompt = v; play(key);
  }

  // ---------- boot ----------
  $('#play').onclick = () => { if (playing) { playing = null; finish(); return; } play($('#script').value); };
  $('#script').onchange = () => { $('#list') && ($('#list').innerHTML = welcome()); };
  document.documentElement.dataset.theme = state.theme === 'dark' ? 'dark' : '';
  let lastMobile = isMobile();
  window.addEventListener('resize', () => { if (!state.signedIn) return; const now = isMobile(); if (now !== lastMobile) { lastMobile = now; shell(); } });
  if (!state.signedIn) login(); else shell();
})();
