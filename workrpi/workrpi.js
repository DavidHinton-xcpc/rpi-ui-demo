/* WorkrPi v0.1.71 demo — desktop (GPUI shell) + mobile (Flutter workspace) in one page.
   Text and layout come from apps/work-desktop/src/{layout,sidebar,composer,transcript} and
   apps/work-mobile/lib/src/{workspace,conversation,work_theme}. All content is scripted. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const root = $('#root');
  const i = (n, s = 16) => `<i class="i icon-${n}" style="--s:${s}px" aria-hidden="true"></i>`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tr = (cn, en) => (zh() ? cn : en);
  const state = {
    device: localStorage.getItem('rpi-demo-wp-device') || (matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop'),
    mode: localStorage.getItem('rpi-demo-wp-mode') || 'light',
    scheme: localStorage.getItem('rpi-demo-wp-scheme') || 'codex',
    lang: localStorage.getItem('rpi-demo-wp-lang') || 'zh',
    page: 'chat', // chat | settings
    inspector: true, inspTab: 'changes', inspectorFullscreen: false,
    model: 'GPT-5.4', thinking: '高', running: false, mobileDrawer: false,
    activeSession: 's1',
  };
  const zh = () => state.lang === 'zh';
  const LOGO = '../assets/rpi-256.png';

  const NAV = [
    { id: 'n1', label: '本机节点', icon: 'monitor', dot: true, open: true, children: [
      { id: 'n2', label: 'rpi-work', icon: 'folder', open: true, children: [
        { id: 's1', label: '打磨工作台界面', session: true },
        { id: 's2', label: '梳理 Agent 架构', session: true },
        { id: 's3', label: '检查手机端布局', session: true },
      ]},
    ]},
    { id: 'n3', label: 'pi-rust', icon: 'folder', open: false },
  ];
  const RECENT = [
    { id: 'r1', label: '检查手机端布局', icon: 'circle-check' },
    { id: 'r2', label: '验证 RPC 事件协议', icon: 'circle-check' },
  ];

  // ---------- shared ----------
  function md(src) {
    const lines = src.split('\n'); let out = '', inCode = false;
    const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
    for (const raw of lines) {
      if (raw.startsWith('```')) { out += inCode ? '</code></pre>' : `<pre><code>${esc(raw.slice(3).trim())}\n`; inCode = !inCode; continue; }
      if (inCode) { out += esc(raw) + '\n'; continue; }
      if (!raw.trim()) continue;
      const h = /^(#{1,3})\s+(.*)/.exec(raw); if (h) { out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; continue; }
      const li = /^[-*]\s+(?:([^\s：:]+)[：:]\s*)(.*)/.exec(raw);
      if (li) { out += `<li><span class="ic">${li[1] ? i(ICON[li[1]] || 'square', 14) : i('square', 12)}</span><span>${li[1] ? `<b>${esc(li[1])}</b> ` : ''}${inline(li[2])}</span></li>`; continue; }
      out += `<p>${inline(raw)}</p>`;
    }
    if (inCode) out += '</code></pre>';
    return out;
  }
  const ICON = { 导航: 'book-open', 对话: 'message-circle', 审阅: 'file-diff', 测试: 'flask-conical', 重构: 'wrench', 文档: 'file-text', 修复: 'bug' };
  const FALLBACK_ICONS = ['导航', '对话', '审阅', '测试'];
  function applyMode() { const r = document.documentElement; r.dataset.mode = state.mode; r.dataset.scheme = state.scheme; }

  // ---------- desktop: shell ----------
  function rail() {
    return `<nav class="rail">
      <button class="tbtn" title="${tr('对话', 'Chat')}">${i('terminal', 17)}</button>
      <button class="tbtn" title="${tr('资源', 'Resources')}">${i('blocks', 17)}</button>
      <button class="tbtn" title="${tr('目标模式', 'Goal Mode')}">${i('target', 17)}</button>
      <button class="tbtn" title="${tr('工作协同', 'Collaboration')}">${i('monitor-smartphone', 17)}</button>
      <span class="spacer"></span>
      <button class="tbtn ${state.page === 'settings' ? 'on' : ''}" id="railSettings" title="${tr('设置', 'Settings')}">${i('settings-2', 17)}</button>
    </nav>`;
  }
  function navTree(items, depth = 0) {
    return items.map((it) => {
      const hasKids = it.children && it.children.length;
      const sel = it.id === state.activeSession;
      const cls = ['tree-row', `d${depth}`, sel ? 'active-work' : '', it.id === 'n2' ? 'selected' : ''].filter(Boolean).join(' ');
      return `<div class="${cls}" data-id="${it.id}">
          <span class="tw">${hasKids ? i('chevron-down', 13) : ''}</span>
          ${it.icon ? `<span class="ico">${i(it.icon, 14)}</span>` : ''}
          <span class="lbl">${esc(it.label)}</span>
          ${it.dot ? '<span class="dot"></span>' : ''}
          <span class="ell">${i('ellipsis', 14)}</span>
        </div>${hasKids && it.open !== false ? `<div class="tree-children">${navTree(it.children, depth + 1)}</div>` : ''}`;
    }).join('');
  }
  function nav() {
    return `<aside class="nav">
      <div class="nav-header">
        <span class="brand"><img src="${LOGO}" alt=""><b>rpi</b></span>
        <span class="tools"><button class="tbtn" title="${tr('搜索项目和会话', 'Search projects and sessions')}">${i('search', 16)}</button><button class="tbtn" title="${tr('收起侧栏', 'Hide Sidebar')}" id="hideNav">${i('panel-left', 16)}</button></span>
      </div>
      <div class="nav-actions"><button class="btn primary" id="newConv">${i('square-pen', 15)}<span>${tr('新建对话', 'New Conversation')}</span><kbd>⌘ N</kbd></button></div>
      <div class="nav-scroll">
        <div class="nav-section"><span class="tw">${i('chevron-down', 13)}</span>${tr('项目', 'Projects')}</div>
        <div class="tree">${navTree(NAV)}</div>
        <div class="nav-section" style="margin-top:6px"><span class="tw">${i('chevron-down', 13)}</span>${tr('最近', 'Recent')}</div>
        <div class="tree">${RECENT.map((r) => `<div class="tree-row d1" data-id="${r.id}"><span class="tw"></span><span class="ico">${i(r.icon, 14)}</span><span class="lbl">${esc(r.label)}</span><span class="ell">${i('ellipsis', 14)}</span></div>`).join('')}</div>
      </div>
      <div class="nav-footer"><div class="node-row"><span class="dot"></span><span class="lbl">${tr('本机节点', 'Local node')}</span>${i('chevron-right', 14)}</div></div>
    </aside>`;
  }
  function titlebar() {
    const title = state.page === 'settings' ? tr('设置', 'Settings') : tr('打磨工作台界面', 'Polish the workbench UI');
    return `<header class="titlebar">
      <div class="tb-left">
        <button class="tbtn" disabled>${i('history', 15)}</button><button class="tbtn" disabled>${i('history', 15)}</button>
        <button class="tbtn" id="toggleNav">${i('panel-left', 16)}</button>
        <span class="tb-crumb">${i('git-branch', 12)} main <span style="opacity:.5">·</span> rpi-work</span>
      </div>
      <div class="tb-title">${esc(title)}</div>
      <div class="tb-right">
        ${state.page === 'settings' ? `<button class="tbtn wide" id="backChat">${i('arrow-left', 13)} ${tr('返回对话', 'Back to chat')}</button>` : ''}
        <button class="tbtn" title="${tr('切换明暗', 'Toggle appearance')}" id="modeBtn">${state.mode === 'dark' ? i('sun', 15) : i('moon', 15)}</button>
        ${state.page !== 'settings' ? `<button class="tbtn ${state.inspectorFullscreen ? 'on' : ''}" id="fsBtn" title="${tr('全屏查看', 'Full Screen')}">${state.inspectorFullscreen ? i('minimize', 15) : i('maximize', 15)}</button>
        <button class="tbtn ${state.inspector ? 'on' : ''}" id="inspBtn" title="${tr('检查器', 'Inspector')}">${i('panel-right', 15)}</button>` : ''}
      </div>
    </header>`;
  }
  function toolGroup(label, count, elapsed, children = [], open = false) {
    return `<details class="tool-group" ${open ? 'open' : ''}><summary><span class="tw">${i('chevron-right', 12)}</span><span class="gl">${i('panel-bottom', 14)}</span><span class="t">${esc(label)}</span><span>·</span><span>${tr('运行', 'Run')} ${count} ${tr('条命令', 'commands')}</span><span class="meta">${esc(elapsed)} <span class="ok">${i('check', 12)}</span></span></summary>
      ${children.length ? `<div class="children">${children.map((c) => `<div class="child"><span class="st">${i('check', 12)}</span><span>${esc(c.k)}</span><code>${esc(c.v)}</code></div>`).join('')}</div>` : ''}</details>`;
  }
  function userTurn(text) { return `<div class="turn-user"><div class="bubble">${esc(text)}</div><span class="avatar">${tr('你', 'You')}</span></div>`; }
  function answer(html) {
    return `<div class="answer"><div class="who"><span class="avatar bot"><img src="${LOGO}" alt=""></span><span>rpi</span></div><div class="prose">${html}</div>
      <div class="reply-actions"><button class="tbtn" title="${tr('复制回复 Markdown', 'Copy reply as Markdown')}">${i('copy', 14)}</button><button class="tbtn" title="${tr('分支', 'Branch')}">${i('git-branch', 14)}</button><button class="tbtn" title="${tr('重新提问', 'Ask again')}">${i('refresh-cw', 14)}</button></div></div>
      <div class="turn-time">${i('timer', 11)} ${tr('本轮 18 秒', '18 s this turn')}</div>`;
  }
  function composer() {
    return `<div class="composer-wrap"><div class="composer">
      <textarea id="draft" rows="1" placeholder="${tr('发送消息，或输入 / 查看命令', 'Send a message, or type / for commands')}"></textarea>
      <div class="composer-foot">
        <button class="chip" title="${tr('添加附件', 'Add attachment')}">${i('plus', 16)}</button>
        <button class="chip" id="modelChip"><span class="k">${esc(state.model)}</span>${i('chevron-down', 12)}</button>
        <button class="chip" id="thinkChip"><span class="k">${esc(state.thinking)}</span>${i('chevron-down', 12)}</button>
        <button class="send ${state.running ? 'stop' : ''}" id="send" aria-label="send">${state.running ? i('square', 12) : i('arrow-up', 16)}</button>
      </div>
    </div>
    <div class="foot-hint"><span>${tr('Enter 发送 · Shift + Enter 换行', 'Enter to send · Shift + Enter for newline')}</span><span class="r"><span class="m">${i('gauge', 12)} ${tr('上下文 38%', 'Context 38%')}</span></span></div></div>`;
  }
  function inspector() {
    const files = [
      { n: 'theme.rs', a: 36, r: 12, on: true }, { n: 'shell.rs', a: 28, r: 10 }, { n: 'composer.rs', a: 20, r: 7 },
    ];
    const diff = [
      ['', '', '', '@@ -84,7 +84,8 @@', 'hdr'],
      ['84', '84', '', '    let mut palette = default();'], ['85', '85', '', ''], ['86', '86', '', '    palette.bg = rgb(0xffffff);'],
      ['87', '', '-', '    palette.side = rgb(0xf7f7f7);'], ['88', '', '-', '    palette.line = rgb(0xe8e8e8);'],
      ['', '87', '+', '    palette.side = rgb(0xfafafa);'], ['', '88', '+', '    palette.line = rgb(0xe3e3e3);'],
      ['', '89', '+', '    palette.hover = rgb(0xeaeaea);'], ['89', '90', '', '    palette'], ['90', '91', '', '  }'],
    ];
    return `<aside class="inspector" id="inspector">
      <div class="insp-tabs">
        <button class="itab ${state.inspTab === 'changes' ? 'on' : ''}" data-tab="changes">${i('file-diff', 14)} ${tr('变更', 'Changes')}</button>
        <button class="itab ${state.inspTab === 'files' ? 'on' : ''}" data-tab="files">${i('folder', 14)} ${tr('文件', 'Files')}</button>
        <span class="sp"></span>
        <button class="tbtn" title="info">${i('info', 15)}</button>
        <button class="tbtn" id="closeInsp">${i('x', 15)}</button>
      </div>
      ${state.inspTab === 'changes' ? `<div class="insp-body">
        <div class="insp-h"><h3>${tr('工作树变更', 'Working tree changes')}</h3><span class="pm"><span class="a">+84</span> <span class="r">−29</span></span></div>
        <p class="insp-sub"><b>3 ${tr('个文件', 'files')}</b> · ${tr('未暂存', 'unstaged')}</p>
        <div class="file-list">${files.map((f) => `<div class="file-row ${f.on ? 'on' : ''}">${i('file-text', 14)}<span class="nm">${f.n}</span><span class="pm"><span class="a">+${f.a}</span> <span class="r">−${f.r}</span></span></div>`).join('')}</div>
        <div class="diff-card"><div class="diff-head"><span>apps/work-desktop/src/theme.rs</span>${i('copy', 13)}</div>
          <div class="diff-body">${diff.map(([a, b, sg, tx, cls]) => `<div class="dl ${cls || (sg === '+' ? 'add' : sg === '-' ? 'rem' : '')}"><span class="ln">${a}</span><span class="ln">${b}</span><span class="sg">${sg}</span><span>${esc(tx)}</span></div>`).join('')}</div></div>
      </div>
      <div class="insp-foot"><span class="select-like">${tr('当前会话', 'Current session')} ${i('chevron-down', 12)}</span><button class="btn dark" id="reviewBtn">${i('play', 12)} ${tr('运行审阅', 'Run review')}</button></div>` : ''}
      ${state.inspTab === 'files' ? `<div class="insp-body"><div class="insp-h"><h3>${tr('文件', 'Files')}</h3></div><p class="insp-sub">apps/work-desktop/src</p>
        ${['theme.rs', 'shell.rs', 'composer.rs', 'transcript.rs', 'navigation.rs', 'settings.rs', 'sidebar.rs'].map((f, k) => `<div class="file-row ${k === 0 ? 'on' : ''}">${i('file-text', 14)}<span class="nm">${f}</span></div>`).join('')}</div>` : ''}
    </aside>`;
  }
  function settingsPage() {
    return `<main class="page">
      <nav class="page-nav">
        <div style="font-size:11px;color:var(--muted);padding:0 12px 8px">${tr('应用', 'Application')}</div>
        <button class="ni" data-pg="general">${i('sliders-horizontal', 15)} ${tr('常规', 'General')}</button>
        <button class="ni on" data-pg="appearance">${i('sun', 15)} ${tr('外观', 'Appearance')}</button>
        <button class="ni" data-pg="model">${i('layers', 15)} ${tr('模型', 'Models')}</button>
      </nav>
      <div class="page-main">
        <h1>${tr('外观', 'Appearance')}</h1><p class="lead">${tr('调整本机工作台的颜色、阅读宽度和信息密度。', 'Adjust the colors, reading width and information density of this workbench.')}</p>
        <h2>${tr('明暗模式', 'Appearance')}</h2>
        <div class="mode-cards">
          <button class="mode-card ${state.mode === 'light' ? 'on' : ''}" data-mode-v="light"><div class="pv"><div class="sb"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('sun', 14)} ${tr('浅色', 'Light')}</div></button>
          <button class="mode-card ${state.mode === 'dark' ? 'on' : ''}" data-mode-v="dark"><div class="pv dark"><div class="sb"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('moon', 14)} ${tr('深色', 'Dark')}</div></button>
          <button class="mode-card"><div class="pv split"><div class="sb"></div><div class="r"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('monitor', 14)} ${tr('跟随系统', 'System')}</div></button>
        </div>
        <h2>${tr('对话阅读', 'Reading')}</h2>
        <div class="set-row"><div class="l"><b>${tr('消息区域宽度', 'Message width')}</b><span>${tr('控制对话与输入栏的最大阅读宽度。', 'Maximum reading width for the conversation and composer.')}</span></div><button class="select-like w">标准 ${i('chevron-down', 12)}</button></div>
        <div class="set-row"><div class="l"><b>${tr('消息字号', 'Message size')}</b></div><button class="select-like w">标准 ${i('chevron-down', 12)}</button></div>
        <div class="set-row"><div class="l"><b>${tr('工具活动展示', 'Tool activity')}</b></div><button class="select-like w">分组摘要 ${i('chevron-down', 12)}</button></div>
        <div class="set-row"><div class="l"><b>${tr('配色方案', 'Color scheme')}</b><span>theme_contract.rs presets</span></div>
          <select class="select-like w" id="schemeSelect" style="font:inherit">${[['codex', 'Codex 黑白'], ['paper', '纸与苔绿'], ['ocean', '海湾蓝'], ['graphite', '石墨紫'], ['reddit', 'Reddit 橙']].map(([v, l]) => `<option value="${v}" ${state.scheme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      </div>
    </main>`;
  }
  function desktop() {
    const chat = state.page === 'chat';
    const showNav = state.navOpen !== false;
    const showInsp = chat && state.inspector && !state.inspectorFullscreen === false ? true : (chat && state.inspector);
    root.innerHTML = `<div class="window">
      ${titlebar()}
      <div class="body">
        ${rail()}
        ${chat && showNav ? nav() : ''}
        ${chat && showNav ? '<div class="divider"></div>' : ''}
        ${chat ? `<section class="conv"><div class="transcript" id="transcript"><div class="thread" id="thread"></div></div>${composer()}</section>` : settingsPage()}
        ${chat && showInsp ? '<div class="divider"></div>' + inspector() : ''}
      </div>
      <footer class="statusbar"><span><span class="dot"></span>${tr('本机节点', 'Local node')}</span><span class="sp"></span><span>${tr('● 交互原型 · 示例数据', '● Interactive prototype · sample data')}</span></footer>
    </div>`;
    wireDesktop();
    if (chat) renderThread();
  }

  // ---------- desktop: thread + playback ----------
  const SCRIPTS = {
    polish: { prompt: '沿用现在的黑白灰风格，梳理一下工作台的排版和细节。', steps: [
      { t: 'group', label: '读取 3 个文件', count: 1, elapsed: '18s', children: [{ k: 'read', v: 'theme.rs' }, { k: 'read', v: 'shell.rs' }, { k: 'read', v: 'composer.rs' }, { k: 'bash', v: 'cargo check -p work-desktop' }] },
      { t: 'say', md: '# 统一工作台的视觉层级\n\n沿用现有的 Codex 黑白灰主题。收紧导航和控件的间距，把阅读空间留给回复与代码。\n\n- 导航：用浅灰底和细线标出当前会话。\n- 对话：正文留出阅读宽度，工具活动按组收起。\n- 审阅：文件、增删统计和代码差异按顺序呈现。\n- 测试：`cargo check -p work-desktop` 与 `cargo clippy -- -D warnings` 全部通过。' },
    ] },
    review: { prompt: '审阅 theme.rs 的改动，看看有没有破坏深色模式。', steps: [
      { t: 'group', label: '读取 1 个文件', count: 1, elapsed: '6s', children: [{ k: 'read', v: 'theme.rs' }, { k: 'bash', v: 'git diff -- theme.rs' }] },
      { t: 'say', md: '深色模式没有破坏，但有两处建议：\n\n- **`chrome()` 闭包**：`codex` 主题的 `side` / `titlebar` 在深色下分别取 `0x1b1b1b` / `0x191919`，与 `_codexPalette` 一致，保留即可。\n- **`diff_remove_bg`**：改成 `chrome("diff-del-bg", …)` 后，自定义主题会回落到 `0xfff0f0`，在深色下对比度不足，建议同时给 `theme_design.rs` 补一个深色默认值。\n\n其余 `bg` / `text` / `muted` 的改动都是等价重排，可以安全合并。' },
    ] },
    collab: { prompt: '把手机上的这个节点连接到电脑，准备在手机上继续这个会话。', steps: [
      { t: 'group', label: '检查节点状态', count: 2, elapsed: '4s', children: [{ k: 'bash', v: 'rpi-work --version' }, { k: 'bash', v: 'ss -ltn | grep 13030' }] },
      { t: 'say', md: '电脑端已就绪，手机可以这样连：\n\n1. 手机和电脑连同一个局域网，或在两端登录同一个 Tailscale 网络。\n2. 电脑端打开 **工作协同 → 当前节点**，会显示配对二维码。\n3. 手机端 WorkrPi 选择 **扫描二维码**，确认节点名称后即可在手机上继续这个会话。\n\n手机端看到的是同一份会话记录，消息、工具活动和审阅面板都会同步。' },
    ] },
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let playing = null;
  function renderThread() {
    const t = $('#thread'); if (!t) return;
    if (!t.dataset.init) { t.dataset.init = '1'; t.innerHTML = welcomeDesktop(); }
  }
  function welcomeDesktop() {
    return `<div style="margin:16vh auto 0;max-width:420px;text-align:center;color:var(--muted);font-size:13px">${tr('从左侧选择一个会话，或直接在下方输入开始新对话。', 'Pick a conversation on the left, or type below to start a new one.')}</div>`;
  }
  async function playDesktop(key) {
    if (playing) return; const s = SCRIPTS[key]; const token = {}; playing = token;
    const t = $('#thread'); t.innerHTML = ''; usage.ctx = 0;
    const add = (html) => { const d = document.createElement('div'); d.innerHTML = html; t.appendChild(d.firstElementChild); scrollEnd(); return t.lastElementChild; };
    add(userTurn(s.prompt)); await sleep(700); if (playing !== token) return;
    state.running = true; refreshRunning();
    const th = add(`<div class="thinking">${i('sparkles', 14)}<span>${tr('思考中…', 'Thinking…')}</span><span class="tw">${i('chevron-right', 12)}</span></div>`); await sleep(1200); th.remove();
    for (const st of s.steps) {
      if (playing !== token) return;
      if (st.t === 'group') { add(toolGroup(st.label, st.count, '', [], false)); await sleep(1500); if (playing !== token) return; t.lastElementChild.outerHTML = toolGroup(st.label, st.count, st.elapsed, st.children, false); usage.ctx = 38; renderFoot(); }
      if (st.t === 'say') { const a = add(answer('')); const body = a.querySelector('.prose'); const full = md(st.md); let n = 0; const stepN = Math.max(30, Math.round(full.length / 22)); while (n < full.length) { n = Math.min(full.length, n + stepN); body.innerHTML = sliceHtml(full, n); scrollEnd(); await sleep(60); if (playing !== token) return; } body.innerHTML = full; }
    }
    state.running = false; playing = null; refreshRunning(); renderFoot();
  }
  function sliceHtml(html, n) { const d = document.createElement('div'); d.innerHTML = html; let len = 0; const cut = (node) => { if (node.nodeType === 3) { if (len + node.textContent.length >= n) { node.textContent = node.textContent.slice(0, Math.max(0, n - len)); return true; } len += node.textContent.length; } for (const c of [...node.childNodes]) if (cut(c)) return true; return false; }; for (const c of [...d.childNodes]) if (cut(c)) break; return d.innerHTML; }
  const usage = { ctx: 0 };
  function renderFoot() { const f = $('.foot-hint .m'); if (f) f.innerHTML = `${i('gauge', 12)} ${tr(`上下文 ${usage.ctx}%`, `Context ${usage.ctx}%`)}`; }
  function refreshRunning() { const s = $('#send'); if (s) { s.className = 'send' + (state.running ? ' stop' : ''); s.innerHTML = state.running ? i('square', 12) : i('arrow-up', 16); } }
  function scrollEnd() { const t = $('#transcript'); if (t) t.scrollTop = t.scrollHeight; }
  function wireDesktop() {
    $('#railSettings') && ($('#railSettings').onclick = () => { state.page = 'settings'; desktop(); });
    $('#backChat') && ($('#backChat').onclick = () => { state.page = 'chat'; desktop(); });
    $('#toggleNav') && ($('#toggleNav').onclick = () => { state.navOpen = state.navOpen === false; desktop(); });
    $('#hideNav') && ($('#hideNav').onclick = () => { state.navOpen = false; desktop(); });
    $('#inspBtn') && ($('#inspBtn').onclick = () => { state.inspector = !state.inspector; desktop(); });
    $('#closeInsp') && ($('#closeInsp').onclick = () => { state.inspector = false; desktop(); });
    $('#fsBtn') && ($('#fsBtn').onclick = () => { state.inspectorFullscreen = !state.inspectorFullscreen; state.inspector = true; desktop(); });
    $('#modeBtn') && ($('#modeBtn').onclick = () => { state.mode = state.mode === 'dark' ? 'light' : 'dark'; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); desktop(); });
    document.querySelectorAll('.itab').forEach((b) => b.onclick = () => { state.inspTab = b.dataset.tab; desktop(); });
    document.querySelectorAll('.tree-row[data-id]').forEach((r) => r.onclick = () => { const id = r.dataset.id; if (['s1', 's2', 's3'].includes(id)) { state.activeSession = id; state.page = 'chat'; desktop(); } });
    document.querySelectorAll('.file-row').forEach((r) => r.onclick = () => { document.querySelectorAll('.file-row').forEach((x) => x.classList.remove('on')); r.classList.add('on'); });
    document.querySelectorAll('[data-mode-v]').forEach((b) => b.onclick = () => { state.mode = b.dataset.modeV; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); desktop(); });
    document.querySelectorAll('.ni[data-pg]').forEach((b) => b.onclick = () => { document.querySelectorAll('.ni').forEach((x) => x.classList.remove('on')); b.classList.add('on'); });
    const ss = $('#schemeSelect'); if (ss) { ss.onchange = () => { state.scheme = ss.value; localStorage.setItem('rpi-demo-wp-scheme', state.scheme); applyMode(); }; }
    $('#newConv') && ($('#newConv').onclick = () => { const t = $('#thread'); t.dataset.init = ''; t.innerHTML = ''; renderThread(); $('#draft')?.focus(); });
    $('#send') && ($('#send').onclick = () => { if (playing) { playing = null; state.running = false; refreshRunning(); return; } const d = $('#draft'); const v = d.value.trim(); if (v) { SCRIPTS[$('#script').value].prompt = v; d.value = ''; } playDesktop($('#script').value); });
    const d = $('#draft'); if (d) { d.oninput = () => { d.style.height = 'auto'; d.style.height = Math.min(200, d.scrollHeight) + 'px'; }; d.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#send').click(); } }; }
    $('#modelChip') && ($('#modelChip').onclick = () => { state.model = { 'GPT-5.4': 'claude-sonnet-5', 'claude-sonnet-5': 'glm-4.6', 'glm-4.6': 'GPT-5.4' }[state.model]; desktop(); });
    $('#thinkChip') && ($('#thinkChip').onclick = () => { state.thinking = { '高': '中', '中': '低', '低': '高' }[state.thinking]; desktop(); });
  }

  // ---------- mobile ----------
  function mobile() {
    root.innerHTML = `<div class="phone-frame">
      <div class="mstatus"><span>9:41</span><span style="display:inline-flex;gap:6px">${i('signal', 13)}${i('wifi', 13)}${i('battery-full', 14)}</span></div>
      <header class="mapp">
        <span class="lead"><button class="tbtn" id="mMenu">${i('panel-left', 20)}</button></span>
        <div class="ttl" id="mTtl"><small>WorkrPi · ${tr('本机', 'Local')}</small><span class="pr"><span>${tr('打磨工作台界面', 'Polish the workbench UI')}</span>${i('chevrons-up-down', 15)}</span></div>
        <span class="acts"><button class="tbtn" title="${tr('节点连接', 'Node connections')}">${i('cloud-cog', 19)}</button></span>
      </header>
      <div class="mbody"><div class="mthread" id="mthread">${mobileWelcome()}</div></div>
      <div class="mcomposer"><div class="box"><textarea id="mdraft" rows="1" placeholder="${tr('输入消息', 'Enter a message')}"></textarea><button class="send" id="msend">${i('arrow-up', 17)}</button></div>
        <div class="mfoot"><span class="m">${i('gauge', 12)} ${tr('上下文 38%', 'Context 38%')}</span><span class="m">${i('timer', 12)} ${tr('本轮 —', 'No timing')}</span><span class="sp"></span><span class="m">${i('plus', 12)} ${tr('添加附件', 'Add attachment')}</span></div></div>
      <div class="mscrim" id="mscrim"></div>
      <aside class="mdrawer" id="mdrawer">
        <div class="dh"><img src="${LOGO}" alt=""><b>WorkrPi</b></div>
        <div class="drow on">${i('square-pen', 17)}<span>${tr('新会话', 'New session')}</span></div>
        <div class="drow">${i('search', 17)}<span>${tr('搜索项目和会话', 'Search projects and sessions')}</span></div>
        <div class="dsec">${tr('节点', 'Nodes')}</div>
        <div class="dsub">${i('monitor', 16)}<span>${tr('本机节点', 'Local node')}</span><span class="dot" style="width:6px;height:6px;border-radius:50%;background:var(--success);margin-left:auto"></span></div>
        <div class="dsec" style="padding-left:18px">${tr('项目', 'Projects')}</div>
        <div class="dsub">${i('folder', 16)}<span>rpi-work</span></div>
        <div class="dleaf on"><span class="tt">${tr('打磨工作台界面', 'Polish the workbench UI')}</span><span class="dot"></span></div>
        <div class="dleaf"><span class="tt">${tr('梳理 Agent 架构', 'Sort out the agent architecture')}</span></div>
        <div class="dleaf"><span class="tt">${tr('检查手机端布局', 'Check the phone layout')}</span></div>
        <div class="dsub">${i('folder', 16)}<span>pi-rust</span></div>
        <div class="dsec">${tr('最近', 'Recent')}</div>
        <div class="dleaf"><span class="tt">${tr('验证 RPC 事件协议', 'Verify the RPC event protocol')}</span></div>
        <div class="dfoot"><div class="drow">${i('settings-2', 17)}<span>${tr('设置', 'Settings')}</span></div></div>
      </aside>
    </div>`;
    wireMobile();
  }
  function mobileWelcome() {
    return `<div class="mwelcome"><img src="${LOGO}" alt=""><h2>${tr('今天想做点什么？', 'What shall we build?')}</h2><p>${tr('描述一个任务，从当前项目开始。', 'Describe a task. Start from the current project.')}</p></div>
      <div class="msug">${[['了解项目', 'Explore project', 'sparkles', '读取当前项目，介绍项目结构和主要入口。'], ['审阅变更', 'Review changes', 'file-diff', '审阅当前 Git 变更，指出可能存在的问题。'], ['检查测试', 'Check tests', 'flask-conical', '运行当前项目的测试，汇总失败的原因。']].map(([l, e, ic, fill]) => `<button data-fill="${fill}">${i(ic, 17)}<span>${tr(l, e)}</span></button>`).join('')}</div>`;
  }
  function mAnswer(html) { return `<div style="display:flex;flex-direction:column;gap:8px"><div class="answer" style="margin:0"><div class="who"><span class="avatar bot"><img src="${LOGO}" alt=""></span><span>rpi</span></div><div class="prose">${html}</div></div></div>`; }
  function mUser(text) { return `<div class="turn-user" style="margin:0"><div class="bubble" style="max-width:85%">${esc(text)}</div><span class="avatar">${tr('你', 'You')}</span></div>`; }
  function mTool(label, elapsed) { return `<details class="tool-group" style="margin:0"><summary><span class="tw">${i('chevron-right', 12)}</span><span class="gl">${i('panel-bottom', 14)}</span><span class="t">${esc(label)}</span><span class="meta">${esc(elapsed)} <span class="ok">${i('check', 12)}</span></span></summary></details>`; }
  async function playMobile(key) {
    if (playing) return; const s = SCRIPTS[key]; const token = {}; playing = token;
    const t = $('#mthread'); t.innerHTML = '';
    const add = (html) => { const d = document.createElement('div'); d.innerHTML = html; t.appendChild(d.firstElementChild); const b = $('.mbody'); b.scrollTop = b.scrollHeight; return t.lastElementChild; };
    add(mUser(s.prompt)); await sleep(700); if (playing !== token) return;
    for (const st of s.steps) {
      if (playing !== token) return;
      if (st.t === 'group') { const g = add(mTool(st.label, '')); await sleep(1500); if (playing !== token) return; g.outerHTML = mTool(st.label, st.elapsed); }
      if (st.t === 'say') { const a = add(mAnswer('')); const body = a.querySelector('.prose'); const full = md(st.md); let n = 0; const stepN = Math.max(30, Math.round(full.length / 22)); while (n < full.length) { n = Math.min(full.length, n + stepN); body.innerHTML = sliceHtml(full, n); const b = $('.mbody'); b.scrollTop = b.scrollHeight; await sleep(60); if (playing !== token) return; } body.innerHTML = full; }
    }
    playing = null;
  }
  function wireMobile() {
    const drawer = $('#mdrawer'), scrim = $('#mscrim');
    const setD = (o) => { drawer.classList.toggle('open', o); scrim.classList.toggle('show', o); };
    $('#mMenu').onclick = () => setD(true); scrim.onclick = () => setD(false);
    document.querySelectorAll('.dleaf,.drow').forEach((r) => r.onclick = () => { document.querySelectorAll('.dleaf,.drow').forEach((x) => x.classList.remove('on')); if (r.classList.contains('dleaf')) r.classList.add('on'); setD(false); });
    document.querySelectorAll('.msug button').forEach((b) => b.onclick = () => { $('#mdraft').value = b.dataset.fill; $('#mdraft').focus(); });
    $('#msend').onclick = () => { const d = $('#mdraft'); const v = d.value.trim(); if (v) { SCRIPTS[$('#script').value].prompt = v; d.value = ''; } playMobile($('#script').value); };
    const d = $('#mdraft'); d.oninput = () => { d.style.height = 'auto'; d.style.height = Math.min(140, d.scrollHeight) + 'px'; }; d.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#msend').click(); } };
  }

  // ---------- render ----------
  function render() {
    applyMode();
    document.querySelectorAll('#deviceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.dev === state.device));
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    if (state.device === 'desktop') desktop(); else mobile();
  }
  document.querySelectorAll('#deviceSeg button').forEach((b) => b.onclick = () => { state.device = b.dataset.dev; localStorage.setItem('rpi-demo-wp-device', state.device); playing = null; render(); });
  document.querySelectorAll('#modeSeg button').forEach((b) => b.onclick = () => { state.mode = b.dataset.mode; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); render(); });
  $('#scheme').onchange = (e) => { state.scheme = e.target.value; localStorage.setItem('rpi-demo-wp-scheme', state.scheme); applyMode(); if (state.device === 'desktop') desktop(); };
  $('#play').onclick = () => { if (playing) { playing = null; state.running = false; return; } (state.device === 'desktop' ? playDesktop : playMobile)($('#script').value); };
  $('#script').onchange = () => { playing = null; render(); };
  $('#back').onclick = () => (location.href = '../index.html');
  render();
})();
