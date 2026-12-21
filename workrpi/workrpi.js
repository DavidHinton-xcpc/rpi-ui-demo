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
    lang: localStorage.getItem('rpi-demo-wp-lang') || (window.rpiDemoLang ? window.rpiDemoLang() : 'zh'),
    page: 'chat', // chat | settings | resources | goal | collab | terminal
    settingsSection: 'appearance', resourceTab: 'all',
    inspector: true, inspTab: 'files', inspectorFullscreen: false,
    model: 'sample/reasoner', thinking: 'high', running: false, mobileDrawer: false, cfgOpen: false,
    activeSession: 's1',
  };
  const zh = () => state.lang === 'zh';
  const LOGO = '../assets/rpi-256.png';

  const NAV = [
    { id: 'n1', label: tr('本机节点', 'Local node'), icon: 'monitor', dot: true, open: true, children: [
      { id: 'n2', label: 'demo-api', icon: 'folder', open: true, children: [
        { id: 's1', label: tr('排查登录失败', 'Look at the login flow and find bugs'), session: true, script: 'login' },
        { id: 's2', label: tr('审阅变更', 'Review working tree changes'), session: true, script: 'review' },
        { id: 's3', label: tr('简化重试助手', 'Simplify the retry helper'), session: true, script: 'refactor' },
      ]},
    ]},
    { id: 'n3', label: 'demo-docs', icon: 'folder', open: false },
  ];
  const RECENT = [
    { id: 'r1', label: tr('起草 v0.4.2 发布说明', 'Draft release notes for v0.4.2'), icon: 'circle-check' },
    { id: 'r2', label: tr('检查测试', 'Check tests'), icon: 'circle-check' },
  ];

  // ---------- shared ----------
  function md(src) {
    const lines = src.split('\n'); let out = '', inCode = false, list = null;
    const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
    const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
    for (let n = 0; n < lines.length; n++) {
      const raw = lines[n];
      if (raw.startsWith('```')) { closeList(); out += inCode ? '</code></pre>' : `<pre><code>${esc(raw.slice(3).trim())}\n`; inCode = !inCode; continue; }
      if (inCode) { out += esc(raw) + '\n'; continue; }
      if (!raw.trim()) { closeList(); continue; }
      const h = /^(#{1,3})\s+(.*)/.exec(raw); if (h) { closeList(); out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; continue; }
      // GFM table: a header row followed by a |---|---| delimiter row
      if (/^\|.*\|\s*$/.test(raw) && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(lines[n + 1] ?? '')) {
        closeList();
        const cells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const head = cells(raw); n++;
        let body = '';
        while (n + 1 < lines.length && /^\|.*\|\s*$/.test(lines[n + 1])) { n++; body += `<tr>${cells(lines[n]).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`; }
        out += `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
        continue;
      }
      const li = /^[-*]\s+(?:([^\s：:]+)[：:]\s*)(.*)/.exec(raw);
      const ol = /^\d+\.\s+(.*)/.exec(raw);
      if (li) { if (list !== 'ul') { closeList(); out += '<ul>'; list = 'ul'; } out += `<li><span class="ic">${li[1] ? i(ICON[li[1]] || 'square', 14) : i('square', 12)}</span><span>${li[1] ? `<b>${esc(li[1])}</b> ` : ''}${inline(li[2])}</span></li>`; continue; }
      if (ol) { if (list !== 'ol') { closeList(); out += '<ol>'; list = 'ol'; } out += `<li><span>${inline(ol[1])}</span></li>`; continue; }
      closeList();
      out += `<p>${inline(raw)}</p>`;
    }
    closeList();
    if (inCode) out += '</code></pre>';
    return out;
  }
  const ICON = { 导航: 'book-open', 对话: 'message-circle', 审阅: 'file-diff', 测试: 'flask-conical', 重构: 'wrench', 文档: 'file-text', 修复: 'bug' };
  const FALLBACK_ICONS = ['导航', '对话', '审阅', '测试'];
  function applyMode() { const r = document.documentElement; r.dataset.mode = state.mode; r.dataset.scheme = state.scheme; }

  // ---------- desktop: shell ----------
  function rail() {
    const pg = (id, icon, title, label) => `<button class="tbtn ${state.page === id ? 'on' : ''}" id="rail${id === 'settings' ? 'Settings' : id}" data-page="${id}" title="${title}">${i(icon, 17)}<span class="rail-label">${label}</span></button>`;
    return `<nav class="rail">
      ${pg('chat', 'terminal', tr('对话', 'Chat'), tr('对话', 'Chat'))}
      ${pg('resources', 'blocks', tr('扩展 / 资源目录', 'Extensions / Resource Catalog'), tr('扩展', 'Extensions'))}
      ${pg('goal', 'goal', tr('目标模式', 'Goal Mode'), tr('目标', 'Goal'))}
      ${pg('collab', 'monitor-smartphone', tr('工作协同', 'Collaboration'), tr('协同', 'Collaboration'))}
      <span class="spacer"></span>
      ${pg('terminal', 'square-terminal', tr('终端', 'Terminal'), tr('终端', 'Terminal'))}
      ${pg('settings', 'settings-2', tr('设置', 'Settings'), tr('设置', 'Settings'))}
    </nav>`;
  }
  function navTree(items, depth = 0) {
    return items.map((it) => {
      const hasKids = it.children && it.children.length;
      const sel = it.id === state.activeSession;
      const cls = ['tree-row', `d${depth}`, sel ? 'active-work' : '', it.id === 'n2' ? 'selected' : ''].filter(Boolean).join(' ');
      const ico = it.session ? 'message-circle' : it.icon;
      return `<div class="${cls}" data-id="${it.id}">
          <span class="tw">${hasKids ? i('chevron-down', 12) : ''}</span>
          ${ico ? `<span class="ico">${i(ico, it.session ? 13 : 14)}</span>` : ''}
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
        <span class="tools"><button class="tbtn" title="${tr('搜索项目和会话', 'Search projects and sessions')}">${i('search', 15)}</button><button class="tbtn" title="${tr('收起侧栏', 'Hide Sidebar')}" id="hideNav">${i('panel-left', 15)}</button></span>
      </div>
      <div class="nav-actions"><button class="btn ghost" id="newConv">${i('square-pen', 15)}<span>${tr('新对话', 'New Conversation')}</span></button></div>
      <div class="nav-scroll">
        <button class="nav-section"><span class="tw">${i('chevron-down', 12)}</span>${tr('项目', 'Projects')}</button>
        <div class="tree">${navTree(NAV)}</div>
        <button class="nav-section" style="margin-top:6px"><span class="tw">${i('chevron-down', 12)}</span>${tr('最近', 'Recent')}</button>
        <div class="tree">${RECENT.map((r) => `<div class="tree-row d1" data-id="${r.id}"><span class="tw"></span><span class="ico">${i('message-circle', 13)}</span><span class="lbl">${esc(r.label)}</span><span class="ell">${i('ellipsis', 14)}</span></div>`).join('')}</div>
      </div>
      <div class="nav-footer"><button class="archives">${i('folder', 15)}<span>${tr('隐藏与归档', 'Hidden & Archived')}</span></button></div>
    </aside>`;
  }
  function titlebar() {
    const active = NAV.flatMap((n) => n.children ?? []).flatMap((n) => n.children ?? []).find((n) => n.id === state.activeSession);
    const pageTitles = { settings: tr('设置', 'Settings'), resources: tr('资源目录', 'Resource Catalog'), goal: tr('目标模式', 'Goal Mode'), collab: tr('工作协同', 'Collaboration'), terminal: tr('终端', 'Terminal') };
    const title = pageTitles[state.page] ?? (active?.label ?? SCRIPTS[$('#script').value]?.prompt ?? '');
    const chat = state.page === 'chat';
    return `<header class="titlebar">
      <div class="tb-left">
        <button class="tbtn" disabled title="${tr('后退', 'Back')}">${i('history', 14)}</button>
        <button class="tbtn" disabled title="${tr('前进', 'Forward')}">${i('history-forward', 14)}</button>
        <button class="tbtn" id="toggleNav" title="${tr('切换侧栏', 'Toggle Sidebar')}">${i('panel-left', 16)}</button>
      </div>
      <div class="tb-title">${esc(title)}</div>
      <div class="tb-right">
        ${state.page !== 'chat' ? `<button class="tbtn wide" id="backChat">${i('arrow-left', 13)} ${tr('返回对话', 'Back to chat')}</button>` : ''}
        ${chat ? `<button class="tbtn" title="${tr('切换明暗', 'Toggle appearance')}" id="modeBtn">${state.mode === 'dark' ? i('sun', 15) : i('moon', 15)}</button>
        <button class="tbtn" title="${tr('节点与协同', 'Node and collaboration')}">${i('globe', 15)}</button>
        <button class="tbtn ${state.inspectorFullscreen ? 'on' : ''}" id="fsBtn" title="${tr('全屏查看', 'Full Screen')}">${state.inspectorFullscreen ? i('minimize', 15) : i('maximize', 15)}</button>
        <button class="tbtn ${state.inspector ? 'on' : ''}" id="inspBtn" title="${tr('切换审阅面板', 'Toggle inspector')}">${i('panel-right', 15)}</button>` : ''}
      </div>
    </header>`;
  }
  // apps/work-desktop/src/tool_activity/mod.rs: tool_group_label() — counted categories, top two.
  const CATS = [
    ['delegate', ['执行', 'Execute'], ''],
    ['bash', ['运行命令', 'Run commands'], 'terminal'],
    ['grep', ['搜索', 'Search'], 'search'],
    ['read', ['读取文件', 'Read files'], 'file-text'],
    ['list', ['列出文件', 'List files'], 'list'],
    ['write', ['写入文件', 'Write files'], 'file-pen'],
    ['edit', ['编辑文件', 'Edit files'], 'pencil'],
  ];
  function groupLabel(children) {
    const counts = new Map();
    for (const c of children ?? []) counts.set(c.k, (counts.get(c.k) ?? 0) + 1);
    const ranked = CATS.filter(([k]) => counts.has(k)).map(([k, l]) => [l, counts.get(k)]).sort((a, b) => b[1] - a[1]);
    if (!ranked.length) { const n = (children ?? []).length; return n === 1 ? tr('1 次工具调用', '1 tool call') : tr(`${n} 次工具调用`, `${n} tool calls`); }
    const shown = ranked.slice(0, 2);
    const rest = (children ?? []).length - shown.reduce((s, [, c]) => s + c, 0);
    const zh = () => state.lang === 'zh';
    let out = shown.map(([l, c]) => (zh() ? `${l[0]} ${c} 次` : `${l[1]} ×${c}`)).join(' · ');
    if (rest > 0) out += ` +${rest}`;
    return out;
  }
  function groupStatus(children) {
    if ((children ?? []).some((c) => c.failed)) return { ic: 'circle-alert', col: 'var(--danger)', label: tr('失败', 'Failed') };
    return { ic: 'check', col: 'var(--success)', label: tr('已完成', 'Completed') };
  }
  function toolGroup(children, elapsed, open = false) {
    const st = groupStatus(children);
    const running = !elapsed;
    return `<details class="tool-group" ${open ? 'open' : ''}><summary><span class="gl">${i(running ? 'loader' : 'layers', 14)}</span><span class="t">${esc(groupLabel(children))}</span>${running ? '' : `<span class="stt" title="${esc(st.label)}" style="color:${st.col}">${i(st.ic, 14)}</span>`}<span class="meta">${running ? '' : `${i('clock', 13)}${esc(elapsed)}`}</span><span class="tw">${i('chevron-right', 11)}</span></summary>
      ${(children ?? []).length ? `<div class="children">${children.map((c) => c.failed ? `<div class="child failed"><span class="st">${i('x', 12)}</span><span>${esc(c.k)}</span><code>${esc(c.v)}</code><span class="code">(exit ${c.code ?? 1})</span></div>` : `<div class="child"><span class="st">${i('check', 12)}</span><span>${esc(c.k)}</span><code>${esc(c.v)}</code></div>`).join('')}</div>` : ''}
    </details>`;
  }
  function userTurn(text) { return `<div class="turn-user"><div class="bubble">${esc(text)}</div><span class="avatar">${tr('你', 'You')}</span></div>`; }
  function answer(html) {
    return `<div class="answer"><div class="who"><span class="avatar bot"><img src="${LOGO}" alt=""></span><span>rpi</span></div><div class="prose">${html}</div>
      <div class="reply-actions"><button class="tbtn" title="${tr('复制回复 Markdown', 'Copy reply as Markdown')}">${i('copy', 14)}</button><button class="tbtn" title="${tr('分支', 'Branch')}">${i('git-branch', 14)}</button><button class="tbtn" title="${tr('重新提问', 'Ask again')}">${i('refresh-cw', 14)}</button></div></div>
      <div class="turn-time">${i('timer', 11)} ${tr('本轮 18 秒', '18 s this turn')}</div>`;
  }
  const MODELS = ['sample/reasoner', 'sample/reasoner-mini', 'sample/fast', 'sample/vision'];
  const LEVELS = [['high', '高', 'High'], ['medium', '中', 'Medium'], ['low', '低', 'Low']];
  // apps/work-desktop/src/composer_picker.rs: 416px popover, 42px agent rail, 42px footer, 108..216px tall.
  function configMenu() {
    return `<div class="cfg-menu" id="cfgMenu" role="dialog" aria-label="${tr('选择模型', 'Choose model')}">
      <div class="cfg-rail">
        <button class="ag-btn on" title="${tr('rpi · 当前智能体', 'rpi · Current Agent')}"><img src="${LOGO}" alt=""></button>
        <button class="ag-btn" title="${tr('claude · 未配置', 'claude · Not configured')}">${i('terminal', 16)}</button>
        <button class="ag-btn" title="${tr('codex · 未配置', 'codex · Not configured')}">${i('terminal', 16)}</button>
      </div>
      <div class="cfg-body">
        <div class="cfg-title">${tr('选择模型', 'Choose model')}</div>
        ${MODELS.map((m) => `<button class="cfg-row ${state.model === m ? 'on' : ''}" data-model="${m}"><span class="nm">${esc(m)}</span>${state.model === m ? i('check', 14) : ''}</button>`).join('')}
        <div class="cfg-title">${tr('思考等级', 'Thinking level')}</div>
        <div class="cfg-levels">${LEVELS.map(([v, cn, en]) => `<button class="cfg-lv ${state.thinking === v ? 'on' : ''}" data-level="${v}">${esc(zh() ? cn : en)}</button>`).join('')}</div>
      </div>
    </div>`;
  }
  const THINKING = { high: ['高', 'High'], medium: ['中', 'Medium'], low: ['低', 'Low'] };
  function composer() {
    const tk = THINKING[state.thinking] ?? THINKING.high;
    return `<div class="composer-wrap"><div class="composer">
      <textarea id="draft" rows="1" placeholder="${tr('发送消息，或输入 / 查看命令', 'Send a message, or type / for commands')}"></textarea>
      <div class="composer-foot">
        <button class="chip solo" title="${tr('添加到对话', 'Add to conversation')}">${i('plus', 16)}</button>
        <button class="chip cfg" id="configChip" title="${tr('选择智能体、模型和思考等级', 'Choose Agent, model and thinking level')}"><img class="ag" src="${LOGO}" alt=""><span class="k">${esc(state.model)}</span><span class="th">${esc(zh() ? tk[0] : tk[1])}</span>${i('chevron-down', 12)}</button>
        <button class="send ${state.running ? 'stop' : ''}" id="send" aria-label="send">${state.running ? i('square', 13) : i('arrow-up', 15)}</button>
      </div>
    </div>
    <div class="foot-hint"><span class="h">${tr('Enter 发送 · Shift + Enter 换行', 'Enter to send · Shift + Enter for newline')}</span><span class="m">${i('gauge', 13)} ${tr('38.2k / 100k (38%)', '38.2k / 100k (38%)')}</span></div>
    ${state.cfgOpen ? configMenu() : ''}</div>`;
  }
  function inspector() {
    const files = [
      { n: 'src/http/router.rs', a: 41, r: 3, on: true }, { n: 'src/http/router_test.rs', a: 9, r: 0 }, { n: 'docs/rate-limit.md', a: 34, r: 26 },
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
        <button class="itab ${state.inspTab === 'files' ? 'on' : ''}" data-tab="files">${i('code-xml', 15)} ${tr('文件', 'Files')}</button>
        <button class="itab ${state.inspTab === 'changes' ? 'on' : ''}" data-tab="changes">${i('file-diff', 15)} ${tr('变更', 'Changes')}</button>
        <span class="sp"></span>
        <button class="tbtn" id="fsBtn2" title="${tr('全屏查看右侧栏', 'View Sidebar Full Screen')}">${state.inspectorFullscreen ? i('minimize', 14) : i('maximize', 14)}</button>
        <button class="tbtn" id="closeInsp" title="${tr('关闭项目面板', 'Close Project Panel')}">${i('x', 14)}</button>
      </div>
      ${state.inspTab === 'changes' ? `<div class="insp-body">
        <div class="insp-h"><h3>${tr('工作树变更', 'Working tree changes')}</h3><span class="pm"><span class="a">+84</span> <span class="r">−29</span></span></div>
        <p class="insp-sub"><b>3 ${tr('个文件', 'files')}</b> · ${tr('未暂存', 'unstaged')}</p>
        <div class="file-list">${files.map((f) => `<div class="file-row ${f.on ? 'on' : ''}">${i('file-text', 14)}<span class="nm">${f.n}</span><span class="pm"><span class="a">+${f.a}</span> <span class="r">−${f.r}</span></span></div>`).join('')}</div>
        <div class="diff-card"><div class="diff-head"><span>src/http/router.rs</span>${i('copy', 13)}</div>
          <div class="diff-body">${diff.map(([a, b, sg, tx, cls]) => `<div class="dl ${cls || (sg === '+' ? 'add' : sg === '-' ? 'rem' : '')}"><span class="ln">${a}</span><span class="ln">${b}</span><span class="sg">${sg}</span><span>${esc(tx)}</span></div>`).join('')}</div></div>
      </div>
      <div class="insp-foot"><span class="select-like">${tr('当前会话', 'Current session')} ${i('chevron-down', 12)}</span><button class="btn dark" id="reviewBtn">${i('play', 12)} ${tr('运行审阅', 'Run review')}</button></div>` : ''}
      ${state.inspTab === 'files' ? `<div class="insp-body"><div class="insp-h"><h3>${tr('项目文件', 'Project files')}</h3><span class="mono sub">demo-api</span></div>
        ${['src/http/router.rs', 'src/http/router_test.rs', 'src/auth/login.rs', 'src/retry.rs', 'docs/rate-limit.md', 'README.md'].map((f, k) => `<div class="file-row ${k === 0 ? 'on' : ''}">${i('file-text', 14)}<span class="nm">${f}</span></div>`).join('')}</div>` : ''}
    </aside>`;
  }
  function pageShell(nav, main) { return `<main class="page">${nav}<div class="page-main">${main}</div></main>`; }
  function settingsPage() {
    const sections = [
      ['general', 'sliders-horizontal', tr('常规', 'General')],
      ['appearance', 'sun', tr('外观', 'Appearance')],
      ['model', 'layers', tr('模型', 'Models')],
      ['nodes', 'network', tr('节点', 'Nodes')],
      ['host', 'server', tr('Host 模式', 'Host Mode')],
      ['updates', 'refresh-cw', tr('更新', 'Updates')],
    ];
    const nav = `<nav class="page-nav"><div style="font-size:11px;color:var(--muted);padding:0 12px 8px">${tr('应用', 'Application')}</div>${sections.map(([id, icon, label]) => `<button class="ni ${state.settingsSection === id ? 'on' : ''}" data-pg="${id}">${i(icon, 15)} ${label}</button>`).join('')}</nav>`;
    const h2 = (t) => `<h2>${t}</h2>`;
    const row = (b, d, right) => `<div class="set-row"><div class="l"><b>${b}</b>${d ? `<span>${d}</span>` : ''}</div>${right}</div>`;
    const select = (t) => `<button class="select-like w">${t} ${i('chevron-down', 12)}</button>`;
    let main = '';
    if (state.settingsSection === 'general') {
      main = `<h1>${tr('常规', 'General')}</h1><p class="lead">${tr('会话、更新提示与节点快捷方式。', 'Sessions, update hints and node shortcuts.')}</p>${h2(tr('会话启动', 'Session startup'))}${row(tr('默认项目', 'Default project'), tr('新会话使用的项目。', 'Project used by new conversations.'), select('demo-api'))}${row(tr('默认模型', 'Default model'), '', select('sample/reasoner'))}${row(tr('提交草稿模型', 'Commit draft model'), '', select(tr('跟随会话', 'Follow session')))}${h2(tr('应用更新', 'App updates'))}${row(tr('自动检查更新', 'Check for updates'), '', '<button class="select-like w">on</button>')}`;
    } else if (state.settingsSection === 'model') {
      main = `<h1>${tr('模型', 'Models')}</h1><p class="lead">${tr('配置供应商、密钥与默认模型。', 'Configure providers, keys and the default model.')}</p>${h2(tr('默认模型', 'Default model'))}${['sample/reasoner', 'sample/reasoner-mini', 'sample/fast', 'sample/vision'].map((m) => `<div class="set-row"><div class="l"><b>${m}</b><span>sample-provider</span></div><button class="select-like w">${m === state.model ? tr('当前', 'Current') : tr('选择', 'Select')}</button></div>`).join('')}${h2(tr('供应商', 'Providers'))}${row('sample-provider', tr('已保存 · 演示占位', 'Saved · demo placeholder'), select(tr('管理', 'Manage')))}`;
    } else if (state.settingsSection === 'nodes') {
      main = `<h1>${tr('节点', 'Nodes')}</h1><p class="lead">${tr('连接本机与其他节点。', 'Connect this machine and other nodes.')}</p>${h2(tr('本机节点', 'Local node'))}${row('demo-api', 'localhost · ready', '<span class="dot"></span>')}${h2(tr('连接其他节点', 'Connect to another node'))}${row('devbox.example', 'https://devbox.example:13031/', select(tr('连接', 'Connect')))}${row('192.0.2.20', 'http://192.0.2.20:13031/', select(tr('连接', 'Connect')))}`;
    } else if (state.settingsSection === 'host') {
      main = `<h1>${tr('Host 模式', 'Host Mode')}</h1><p class="lead">${tr('演示环境只显示占位设置，不启动进程。', 'The demo shows placeholder settings and starts no process.')}</p>${row(tr('Host 模式', 'Host Mode'), tr('新会话在同一 Host 域中运行。', 'New conversations run in a shared Host area.'), select(tr('关闭', 'Off')))}${row(tr('Host 高级设置', 'Advanced Host Settings'), '', select(tr('打开', 'Open')))}`;
    } else if (state.settingsSection === 'updates') {
      main = `<h1>${tr('更新', 'Updates')}</h1><p class="lead">${tr('演示页面不会检查或安装更新。', 'The demo never checks for or installs updates.')}</p>${row(tr('应用更新', 'App updates'), 'v0.1.71 · demo', select(tr('已是最新', 'Up to date')))}${row(tr('宿主更新', 'Host updates'), 'v1.4.0 · demo', select(tr('已是最新', 'Up to date')))}`;
    } else {
      main = `<h1>${tr('外观', 'Appearance')}</h1><p class="lead">${tr('调整本机工作台的颜色、阅读宽度和信息密度。', 'Adjust the colors, reading width and information density of this workbench.')}</p>${h2(tr('明暗模式', 'Appearance'))}
        <div class="mode-cards">
          <button class="mode-card ${state.mode === 'light' ? 'on' : ''}" data-mode-v="light"><div class="pv"><div class="sb"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('sun', 14)} ${tr('浅色', 'Light')}</div></button>
          <button class="mode-card ${state.mode === 'dark' ? 'on' : ''}" data-mode-v="dark"><div class="pv dark"><div class="sb"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('moon', 14)} ${tr('深色', 'Dark')}</div></button>
          <button class="mode-card"><div class="pv split"><div class="sb"></div><div class="r"></div><div class="ln" style="top:24px;width:38%"></div><div class="ln" style="top:38px;width:30%"></div><div class="ln" style="top:52px;width:40%"></div></div><div class="cap">${i('monitor', 14)} ${tr('跟随系统', 'System')}</div></button>
        </div>
        ${h2(tr('对话阅读', 'Reading'))}${row(tr('消息区域宽度', 'Message width'), tr('控制对话与输入栏的最大阅读宽度。', 'Maximum reading width for the conversation and composer.'), select(tr('标准', 'Standard')))}${row(tr('消息字号', 'Message size'), '', select(tr('标准', 'Standard')))}${row(tr('工具活动展示', 'Tool activity'), '', select(tr('分组摘要', 'Grouped summary')))}${row(tr('配色方案', 'Color scheme'), 'theme_contract.rs presets', `<select class="select-like w" id="schemeSelect" style="font:inherit">${[['codex', 'Codex 黑白'], ['paper', '纸与苔绿'], ['ocean', '海湾蓝'], ['graphite', '石墨紫'], ['reddit', 'Reddit 橙']].map(([v, l]) => `<option value="${v}" ${state.scheme === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}`;
    }
    return pageShell(nav, main);
  }
  function resourcesPage() {
    const tabs = [['all', tr('全部', 'All')], ['packages', tr('包', 'Packages')], ['extensions', tr('扩展', 'Extensions')], ['skills', tr('技能', 'Skills')], ['plugins', tr('插件', 'Plugins')]];
    const cards = [
      ['extension', 'Blocks', tr('已安装', 'Installed'), 'blocks', tr('工作区里的可组合资源。', 'Composable resources in the workspace.')],
      ['skill', 'release-notes', tr('已安装', 'Installed'), 'file-text', tr('按标签范围整理发布说明。', 'Group release notes by tag range.')],
      ['plugin', 'sample-plugin', tr('可下载', 'Available'), 'puzzle', tr('演示用插件条目，不执行任何代码。', 'Demo plugin entry; no code is executed.')],
    ];
    const filtered = cards.filter((c) => state.resourceTab === 'all' || (state.resourceTab === 'extensions' && c[0] === 'extension') || (state.resourceTab === 'skills' && c[0] === 'skill') || (state.resourceTab === 'plugins' && c[0] === 'plugin'));
    return pageShell('', `<h1>${tr('资源目录', 'Resource Catalog')}</h1><p class="lead">${tr('扩展、技能、桌面插件与包的演示目录。', 'Demo catalog of extensions, skills, desktop plugins and packages.')}</p>
      <div class="resource-tabs">${tabs.map(([id, label]) => `<button class="rtab ${state.resourceTab === id ? 'on' : ''}" data-rtab="${id}">${label}</button>`).join('')}</div>
      <label class="search-field">${i('search', 15)}<input id="resourceSearch" placeholder="${tr('搜索插件', 'Search plugins')}"></label>
      <div class="resource-grid" id="resourceGrid">${filtered.map(([kind, name, status, icon, desc]) => `<button class="resource-card" data-resource="${name}"><span class="ic">${i(icon, 20)}</span><b>${name}</b><span class="kind">${kind}</span><span class="status">${status}</span><span class="desc">${desc}</span></button>`).join('')}</div>
      <div class="resource-detail" id="resourceDetail">${tr('选择一个资源查看详情。', 'Select a resource to see details.')}</div>`);
  }
  function goalPage() {
    return pageShell('', `<h1>${tr('目标模式', 'Goal Mode')}</h1><p class="lead">${tr('当前分支的目标检查点与进度。', 'Goal checkpoints and progress for the current branch.')}</p>
      <div class="goal-card"><div class="gh">${i('goal', 18)} <b>${tr('修复登录回归', 'Fix the login regression')}</b><span>${tr('进行中', 'In progress')}</span></div><p>${tr('定位 session TTL 单位错误，补齐回归测试并合并修复。', 'Locate the session TTL unit bug, add regression tests and merge the fix.')}</p><div class="goal-steps"><span class="done">${tr('定位原因', 'Diagnose')}</span><span class="on">${tr('编写测试', 'Add tests')}</span><span>${tr('提交修复', 'Ship fix')}</span></div></div>`);
  }
  function collabPage() {
    return pageShell('', `<h1>${tr('工作协同', 'Collaboration')}</h1><p class="lead">${tr('本机与其他节点的连接演示。', 'Local and remote node connections.')}</p>
      <div class="set-row"><div class="l"><b>${tr('本机节点', 'Local node')}</b><span>demo-api · localhost</span></div><span class="dot"></span></div>
      <div class="set-row"><div class="l"><b>${tr('附近节点', 'Nearby nodes')}</b><span>${tr('演示中发现 2 个', '2 found in demo')}</span></div><button class="btn" id="scanNodes">${tr('刷新发现', 'Refresh')}</button></div>
      <div class="set-row"><div class="l"><b>devbox.example</b><span>https://devbox.example:13031/</span></div><button class="btn">${tr('连接', 'Connect')}</button></div>`);
  }
  function terminalPage() {
    return pageShell('', `<h1>${tr('终端', 'Terminal')}</h1><p class="lead">${tr('演示终端不执行命令，只显示脚本输出。', 'The demo terminal runs no commands; it shows scripted output.')}</p>
      <div class="term-box"><div>$ cargo test -p demo-api auth</div><div>running 3 tests</div><div>test auth::login::rejects_wrong_password ... ok</div><div>test auth::login::issues_session_for_valid_user ... ok</div><div>test result: ok. 3 passed; 0 failed</div><div>$ <span class="term-cursor">▌</span></div></div>`);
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
        ${chat ? `<section class="conv"><div class="transcript" id="transcript"><div class="thread" id="thread"></div></div>${composer()}</section>` : ({ settings: settingsPage, resources: resourcesPage, goal: goalPage, collab: collabPage, terminal: terminalPage }[state.page]?.() ?? settingsPage())}
        ${chat && showInsp ? '<div class="divider"></div>' + inspector() : ''}
      </div>
    </div>`;
    wireDesktop();
    if (chat) renderThread();
  }

  // ---------- desktop: thread + playback ----------
  const SCRIPTS = {
    login: { prompt: tr('登录页从今天早上开始对所有用户返回 401。找出原因并修复。', 'The login page returns 401 for every user since this morning. Find the cause and fix it.'), steps: [
      { t: 'group', label: tr('读取 1 个文件', 'Read 1 file'), count: 1, elapsed: '0.1s', children: [{ k: 'read', v: 'src/auth/login.rs' }] },
      { t: 'group', label: tr('运行 3 条命令', 'Run 3 commands'), count: 3, elapsed: '12.6s', children: [{ k: 'bash', v: 'git log --oneline -8 -- src/auth/login.rs' }, { k: 'bash', v: 'cargo test -p demo-api auth', failed: true, code: 101 }, { k: 'edit', v: 'src/auth/login.rs' }] },
      { t: 'say', md: tr('**根因。** 提交 `9e8d7c6` 把 `SESSION_TTL` 缩短到 15 分钟，但数值仍按**秒**计算，因此每个新签发的会话一出生就过期，登录调用看起来像 401。\n\n**修改。** `src/auth/login.rs` 现在用 `Duration::from_mins(15)` 构造 TTL，保留了预期的 15 分钟有效期。\n\n| 检查 | 结果 |\n| --- | --- |\n| `cargo test -p demo-api auth` | 3 通过 |\n| `cargo clippy -p demo-api -- -D warnings` | 无警告 |', '**Root cause.** Commit `9e8d7c6` shortened `SESSION_TTL` to 15 minutes but left the value in **seconds**, so every freshly issued session was born expired and the login call looked like a 401.\n\n**Change.** `src/auth/login.rs` now builds the TTL with `Duration::from_mins(15)`, which keeps the intended 15 minute lifetime.\n\n| Check | Result |\n| --- | --- |\n| `cargo test -p demo-api auth` | 3 passed |\n| `cargo clippy -p demo-api -- -D warnings` | clean |') },
    ] },
    review: { prompt: tr('审阅工作树里的改动，告诉我合并前该修什么。', "Review the working tree changes and tell me what you'd fix before merging."), steps: [
      { t: 'group', label: tr('运行 2 条命令', 'Run 2 commands'), count: 2, elapsed: '0.2s', children: [{ k: 'bash', v: 'git status --short && git diff --stat' }, { k: 'bash', v: 'git diff -- src/http/router.rs' }] },
      { t: 'group', label: tr('读取 1 个文件', 'Read 1 file'), count: 1, elapsed: '0.1s', children: [{ k: 'read', v: 'src/http/router.rs' }] },
      { t: 'say', md: tr('合并前有两处值得修：\n\n- **重复的限流层** —— `router.rs:92` 注册了两次 `limit_requests`（一次带 limiter 状态，一次不带）。第二层用的是默认 limiter，配置的 100 并不会生效。去掉那行裸的 `.route_layer(...)`。\n- **池获取上的 `unwrap()`** —— `router.rs:158` 会把一次瞬时的连接池耗尽变成进程 panic。像周围的处理函数一样返回错误。\n\n其余部分读起来没问题：`router_test.rs` 覆盖了 429 路径，`docs/rate-limit.md` 记录了限额。', 'Two changes are worth fixing before merge:\n\n- **Duplicate rate-limit layer** — `router.rs:92` registers `limit_requests` twice (once with the limiter state, once without). The second layer runs with a default limiter, so the configured limit of 100 is never applied. Remove the bare `.route_layer(...)` call.\n- **`unwrap()` on pool acquire** — `router.rs:158` turns a transient pool exhaustion into a process panic. Return the error instead, as the surrounding handlers do.\n\nThe rest reads well: the test in `router_test.rs` covers the 429 path, and `docs/rate-limit.md` documents the limit.') },
    ] },
    refactor: { prompt: tr('重构重试助手，让调用方不必手工构造退避策略。', "Refactor the retry helper so callers don't have to build the backoff policy by hand."), steps: [
      { t: 'group', label: tr('读取 2 个文件', 'Read 2 files'), count: 2, elapsed: '0.1s', children: [{ k: 'grep', v: 'RetryPolicy::new in src' }, { k: 'read', v: 'src/retry.rs' }] },
      { t: 'group', label: tr('编辑 4 个文件', 'Edit 4 files'), count: 4, elapsed: '0.1s', children: [{ k: 'edit', v: 'src/retry.rs' }, { k: 'edit', v: 'src/jobs/worker.rs' }, { k: 'edit', v: 'src/mail/sender.rs' }, { k: 'edit', v: 'src/webhooks/dispatch.rs' }] },
      { t: 'group', label: tr('运行 1 条命令', 'Run 1 command'), count: 1, elapsed: '9.8s', children: [{ k: 'bash', v: 'cargo clippy --workspace -- -D warnings && cargo test -p demo-api retry' }] },
      { t: 'say', md: tr('完成。`RetryPolicy::standard()` 现在是 3 × 250 ms 指数退避策略的唯一定义，三个调用点（`jobs/worker.rs`、`mail/sender.rs`、`webhooks/dispatch.rs`）都在用它。\n\n```rust\npub fn standard() -> Self {\n    Self::new(3, Backoff::Exponential(250))\n}\n```\n\n`cargo clippy --workspace -- -D warnings` 无警告，6 个重试测试全部通过。', "Done. `RetryPolicy::standard()` is now the single definition of the 3 × 250 ms exponential policy, and the three call sites (`jobs/worker.rs`, `mail/sender.rs`, `webhooks/dispatch.rs`) use it.\n\n```rust\npub fn standard() -> Self {\n    Self::new(3, Backoff::Exponential(250))\n}\n```\n\n`cargo clippy --workspace -- -D warnings` is clean and the 6 retry tests pass.") },
    ] },
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  let playing = null;
  function renderThread(reset = false) {
    const t = $('#thread'); if (!t) return;
    if (reset || !t.dataset.init) { t.dataset.init = '1'; t.innerHTML = welcomeDesktop(); }
  }
  function welcomeDesktop() {
    return `<div style="margin:16vh auto 0;max-width:420px;text-align:center;color:var(--muted);font-size:13px;line-height:1.7">${tr('点击 ▶ 播放这段会话，或在下方输入消息。', 'Press ▶ to play this conversation, or type a message below.')}</div>`;
  }
  let typedPrompt = null;
  async function playDesktop(key) {
    if (playing) return; const s = SCRIPTS[key]; if (!s) return; const token = {}; playing = token;
    const t = $('#thread'); t.innerHTML = ''; usage.ctx = 0;
    state.running = true; refreshRunning(); // the stop square appears the moment ▶ is pressed
    const add = (html) => { const d = document.createElement('div'); d.innerHTML = html; t.appendChild(d.firstElementChild); scrollEnd(); return t.lastElementChild; };
    add(userTurn(typedPrompt ?? s.prompt)); typedPrompt = null; await sleep(700); if (playing !== token) return;
    const th = add(`<div class="thinking">${i('sparkles', 14)}<span>${tr('思考中…', 'Thinking…')}</span><span class="tw">${i('chevron-right', 12)}</span></div>`); await sleep(1200); th.remove();
    for (const st of s.steps) {
      if (playing !== token) return;
      if (st.t === 'group') { add(toolGroup(st.children, '', false)); await sleep(1500); if (playing !== token) return; t.lastElementChild.outerHTML = toolGroup(st.children, st.elapsed, false); usage.ctx = 38; renderFoot(); }
      if (st.t === 'say') { const a = add(answer('')); const body = a.querySelector('.prose'); await streamInto(body, md(st.md), token, scrollEnd); if (playing !== token) return; }
    }
    state.running = false; playing = null; refreshRunning(); renderFoot();
  }
  // Precompute the markdown slices once, then reveal them on animation frames.
  // The old code reparsed the whole markdown string on every frame and forced a
  // layout for each scroll, which made longer answers visibly stutter.
  async function streamInto(body, full, token, scroll) {
    const step = Math.max(64, Math.round(full.length / 18));
    const frames = [];
    for (let n = step; n < full.length; n += step) frames.push(sliceHtml(full, n));
    frames.push(full);
    for (const frame of frames) {
      if (playing !== token) return;
      body.innerHTML = frame;
      scroll();
      await nextFrame();
    }
  }
  function sliceHtml(html, n) { const d = document.createElement('div'); d.innerHTML = html; let len = 0; const cut = (node) => { if (node.nodeType === 3) { if (len + node.textContent.length >= n) { node.textContent = node.textContent.slice(0, Math.max(0, n - len)); return true; } len += node.textContent.length; } for (const c of [...node.childNodes]) if (cut(c)) return true; return false; }; for (const c of [...d.childNodes]) if (cut(c)) break; return d.innerHTML; }
  const usage = { ctx: 0 };
  // composer/view.rs footer_context: gauge 13 + "{tokens} / {window} ({percent:.1}%)"
  function renderFoot() {
    const f = $('.foot-hint .m'); if (!f) return;
    const pct = usage.ctx; const used = (pct / 100 * 100).toFixed(1) + 'k';
    f.innerHTML = `${i('gauge', 13)} ${tr(`${used} / 100k (${pct}%)`, `${used} / 100k (${pct}%)`)}`;
  }
  function refreshRunning() { const s = $('#send'); if (s) { s.className = 'send' + (state.running ? ' stop' : ''); s.innerHTML = state.running ? i('square', 12) : i('arrow-up', 16); } }
  function scrollEnd() { const t = $('#transcript'); if (t) t.scrollTop = t.scrollHeight; }
  function wireDesktop() {
    document.querySelectorAll('.rail [data-page]').forEach((b) => b.onclick = () => { state.page = b.dataset.page; playing = null; desktop(); });
    $('#backChat') && ($('#backChat').onclick = () => { state.page = 'chat'; desktop(); });
    $('#toggleNav') && ($('#toggleNav').onclick = () => { state.navOpen = state.navOpen === false; desktop(); });
    $('#hideNav') && ($('#hideNav').onclick = () => { state.navOpen = false; desktop(); });
    $('#inspBtn') && ($('#inspBtn').onclick = () => { state.inspector = !state.inspector; desktop(); });
    $('#closeInsp') && ($('#closeInsp').onclick = () => { state.inspector = false; desktop(); });
    $('#fsBtn') && ($('#fsBtn').onclick = () => { state.inspectorFullscreen = !state.inspectorFullscreen; state.inspector = true; desktop(); });
    $('#fsBtn2') && ($('#fsBtn2').onclick = () => { state.inspectorFullscreen = !state.inspectorFullscreen; state.inspector = true; desktop(); });
    $('#modeBtn') && ($('#modeBtn').onclick = () => { state.mode = state.mode === 'dark' ? 'light' : 'dark'; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); render(); });
    document.querySelectorAll('.itab').forEach((b) => b.onclick = () => { state.inspTab = b.dataset.tab; desktop(); });
    document.querySelectorAll('.tree-row[data-id]').forEach((r) => r.onclick = () => { const id = r.dataset.id; const node = NAV[0].children[0].children.find((n) => n.id === id); if (node) { playing = null; state.running = false; state.activeSession = id; state.page = 'chat'; state.cfgOpen = false; $('#script').value = node.script; desktop(); } });
    document.querySelectorAll('.file-row').forEach((r) => r.onclick = () => { document.querySelectorAll('.file-row').forEach((x) => x.classList.remove('on')); r.classList.add('on'); });
    document.querySelectorAll('[data-mode-v]').forEach((b) => b.onclick = () => { state.mode = b.dataset.modeV; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); desktop(); });
    document.querySelectorAll('.ni[data-pg]').forEach((b) => b.onclick = () => { state.settingsSection = b.dataset.pg; desktop(); });
    document.querySelectorAll('.rtab[data-rtab]').forEach((b) => b.onclick = () => { state.resourceTab = b.dataset.rtab; desktop(); const f = $('#resourceSearch'); if (f) f.value = ''; });
    document.querySelectorAll('.resource-card[data-resource]').forEach((b) => b.onclick = () => { const d = $('#resourceDetail'); if (d) d.innerHTML = `<b>${esc(b.dataset.resource)}</b> · ${tr('演示条目，不安装、不执行。', 'Demo entry; nothing is installed or executed.')}`; });
    $('#resourceSearch') && ($('#resourceSearch').oninput = (e) => { const q = e.target.value.toLowerCase(); document.querySelectorAll('.resource-card').forEach((c) => { const t = c.textContent.toLowerCase(); c.style.display = t.includes(q) ? '' : 'none'; }); });
    $('#scanNodes') && ($('#scanNodes').onclick = () => { const d = $('#resourceDetail'); if (d) d.textContent = tr('发现完成：2 个演示节点。', 'Discovery complete: 2 demo nodes.'); });
    const ss = $('#schemeSelect'); if (ss) { ss.onchange = () => { state.scheme = ss.value; localStorage.setItem('rpi-demo-wp-scheme', state.scheme); applyMode(); }; }
    $('#newConv') && ($('#newConv').onclick = () => { const t = $('#thread'); t.dataset.init = ''; t.innerHTML = ''; renderThread(); $('#draft')?.focus(); });
    $('#send') && ($('#send').onclick = () => { if (playing) { playing = null; state.running = false; refreshRunning(); return; } const d = $('#draft'); const v = d.value.trim(); if (v) { typedPrompt = v; d.value = ''; } playDesktop($('#script').value); });
    const d = $('#draft'); if (d) { d.oninput = () => { d.style.height = 'auto'; d.style.height = Math.min(200, d.scrollHeight) + 'px'; }; d.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#send').click(); } }; }
    $('#configChip') && ($('#configChip').onclick = () => { state.cfgOpen = !state.cfgOpen; desktop(); });
    document.querySelectorAll('.cfg-row').forEach((b) => b.onclick = () => { state.model = b.dataset.model; desktop(); });
    document.querySelectorAll('.cfg-lv').forEach((b) => b.onclick = () => { state.thinking = b.dataset.level; desktop(); });

  }

  // ---------- mobile ----------
  function mobile() {
    root.innerHTML = `<div class="phone-frame">
      <div class="mstatus"><span>9:41</span><span style="display:inline-flex;gap:6px">${i('signal', 13)}${i('wifi', 13)}${i('battery-full', 14)}</span></div>
      <header class="mapp">
        <span class="lead"><button class="tbtn" id="mMenu">${i('panel-left', 20)}</button></span>
        <div class="ttl" id="mTtl"><small>WorkrPi · ${tr('本机', 'Local')}</small><span class="pr"><span id="mTitle">${esc(NAV[0].children[0].children.find((n) => n.id === state.activeSession)?.label ?? '')}</span>${i('chevrons-up-down', 15)}</span></div>
        <span class="acts"><button class="tbtn" title="${tr('节点连接', 'Node connections')}">${i('cloud-cog', 19)}</button></span>
      </header>
      <div class="mbody"><div class="mthread" id="mthread">${mobileWelcome()}</div></div>
      <div class="mcomposer"><div class="box"><textarea id="mdraft" rows="1" placeholder="${tr('输入消息', 'Enter a message')}"></textarea><button class="mattach" id="mAttach" title="${tr('添加附件', 'Add attachment')}">${i('paperclip', 19)}</button><button class="send idle" id="msend">${i('arrow-up', 17)}</button></div>
        <div class="mfoot"><span class="m">${i('gauge', 13)} ${tr('38.2k / 100k (38.0%)', '38.2k / 100k (38.0%)')}</span><span class="m">${i('timer', 13)} ${tr('本轮 —', 'No timing')}</span></div></div>
      <div class="mscrim" id="mscrim"></div>
      <aside class="mdrawer" id="mdrawer">
        <div class="dh"><img src="${LOGO}" alt=""><b>WorkrPi</b></div>
        <div class="drow on">${i('square-pen', 17)}<span>${tr('新会话', 'New session')}</span></div>
        <div class="drow">${i('search', 17)}<span>${tr('搜索项目和会话', 'Search projects and sessions')}</span></div>
        <div class="dsec">${tr('节点', 'Nodes')}</div>
        <div class="dsub">${i('monitor', 16)}<span>${tr('本机节点', 'Local node')}</span><span class="dot" style="width:6px;height:6px;border-radius:50%;background:var(--success);margin-left:auto"></span></div>
        <div class="dsec" style="padding-left:18px">${tr('项目', 'Projects')}</div>
        <div class="dsub">${i('folder', 16)}<span>demo-api</span></div>
        ${NAV[0].children[0].children.map((n) => `<div class="dleaf ${n.id === state.activeSession ? 'on' : ''}" data-sid="${n.id}"><span class="tt">${esc(n.label)}</span>${n.id === state.activeSession ? '<span class="dot"></span>' : ''}</div>`).join('')}
        <div class="dsub">${i('folder', 16)}<span>demo-docs</span></div>
        <div class="dsec">${tr('最近', 'Recent')}</div>
        ${RECENT.map((r) => `<div class="dleaf"><span class="tt">${esc(r.label)}</span></div>`).join('')}
        <div class="dfoot"><div class="drow">${i('settings-2', 17)}<span>${tr('设置', 'Settings')}</span></div></div>
      </aside>
    </div></div>`;
    wireMobile();
  }
  function mobileWelcome() {
    // workspace_welcome.dart: rpi-gear 48px, headline, then a Wrap of StadiumBorder shortcuts
    // (folder / git-pull-request / list-checks icons, 17px, min 44x36, padding h10).
    const sugs = [['了解项目', 'Explore project', 'folder', '梳理项目结构，列出主要入口和模块边界。'], ['审阅变更', 'Review changes', 'git-pull-request', '审阅当前工作区变更，指出可能的回归。'], ['检查测试', 'Check tests', 'list-checks', '找出当前功能缺少的测试覆盖。']];
    return `<div class="mwelcome"><img class="gear" src="../assets/rpi-gear.png" alt=""><h2>${tr('今天想做点什么？', 'What would you like to do today?')}</h2></div>
      <div class="msug">${sugs.map(([l, e, ic, fill]) => `<button data-fill="${fill}">${i(ic, 17)}<span>${tr(l, e)}</span></button>`).join('')}</div>`;
  }
  function mAnswer(html) { return `<div style="display:flex;flex-direction:column;gap:8px"><div class="answer" style="margin:0"><div class="who"><span class="avatar bot"><img src="${LOGO}" alt=""></span><span>rpi</span></div><div class="prose">${html}</div></div></div>`; }
  function mUser(text) { return `<div class="turn-user" style="margin:0"><div class="bubble" style="max-width:85%">${esc(text)}</div><span class="avatar">${tr('你', 'You')}</span></div>`; }
  function mTool(label, elapsed) { return `<details class="tool-group" style="margin:0"><summary><span class="tw">${i('chevron-right', 12)}</span><span class="gl">${i('panel-bottom', 14)}</span><span class="t">${esc(label)}</span><span class="meta">${esc(elapsed)} <span class="ok">${i('check', 12)}</span></span></summary></details>`; }
  async function playMobile(key) {
    if (playing) return; const s = SCRIPTS[key]; if (!s) return; const token = {}; playing = token;
    const t = $('#mthread'); t.innerHTML = '';
    state.running = true; refreshRunning();
    const add = (html) => { const d = document.createElement('div'); d.innerHTML = html; t.appendChild(d.firstElementChild); const b = $('.mbody'); b.scrollTop = b.scrollHeight; return t.lastElementChild; };
    add(mUser(typedPrompt ?? s.prompt)); typedPrompt = null; await sleep(700); if (playing !== token) return;
    for (const st of s.steps) {
      if (playing !== token) return;
      if (st.t === 'group') { const g = add(mTool(st.label, '')); await sleep(1500); if (playing !== token) return; g.outerHTML = mTool(st.label, st.elapsed); }
      if (st.t === 'say') { const a = add(mAnswer('')); const body = a.querySelector('.prose'); await streamInto(body, md(st.md), token, () => { const b = $('.mbody'); if (b) b.scrollTop = b.scrollHeight; }); if (playing !== token) return; }
    }
    playing = null;
  }
  function wireMobile() {
    const drawer = $('#mdrawer'), scrim = $('#mscrim');
    const setD = (o) => { drawer.classList.toggle('open', o); scrim.classList.toggle('show', o); };
    $('#mMenu').onclick = () => setD(true); scrim.onclick = () => setD(false);
    document.querySelectorAll('.dleaf,.drow').forEach((r) => r.onclick = () => { if (r.dataset.sid) { state.activeSession = r.dataset.sid; const sc = $('#script'); sc.value = NAV[0].children[0].children.find((n) => n.id === r.dataset.sid).script; mobile(); return; } document.querySelectorAll('.dleaf,.drow').forEach((x) => x.classList.remove('on')); if (r.classList.contains('dleaf')) r.classList.add('on'); setD(false); });
    document.querySelectorAll('.msug button').forEach((b) => b.onclick = () => { $('#mdraft').value = b.dataset.fill; $('#mdraft').focus(); });
    $('#msend').onclick = () => { const d = $('#mdraft'); const v = d.value.trim(); if (v) { typedPrompt = v; d.value = ''; } playMobile($('#script').value); };
    const d = $('#mdraft'); d.oninput = () => { d.style.height = 'auto'; d.style.height = Math.min(140, d.scrollHeight) + 'px'; $('#msend').classList.toggle('idle', !d.value.trim()); }; d.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#msend').click(); } };
    $('#mAttach') && ($('#mAttach').onclick = () => { $('#mdraft').focus(); });
  }

  // one-time dismiss handler for the config menu (never re-register inside render)
  document.addEventListener('click', (e) => {
    if (state.cfgOpen && !e.target.closest('.cfg-menu') && !e.target.closest('#configChip')) { state.cfgOpen = false; desktop(); }
  }, { capture: true });

  // ---------- render ----------
  function render() {
    applyMode();
    document.querySelectorAll('#deviceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.dev === state.device));
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    if (state.device === 'desktop') desktop(); else mobile();
    if (state.lang === 'en') {
      document.querySelector('#deviceSeg [data-dev="desktop"]').textContent = '🖥 Desktop';
      document.querySelector('#deviceSeg [data-dev="mobile"]').textContent = '📱 Mobile';
      document.querySelector('#modeSeg [data-mode="light"]').textContent = '☀ Light';
      document.querySelector('#modeSeg [data-mode="dark"]').textContent = '☾ Dark';
      document.querySelector('#demoBar > span:not(.seg)').textContent = '▶ Demo script';
      document.querySelector('#play').textContent = 'Play';
      document.querySelector('#back').textContent = '← Back to index';
      document.querySelector('#langBtn').textContent = '中文';
      const scriptOpts = {
        login: 'Investigate login failures (read + command + fix)',
        review: 'Review working tree changes (command + reply)',
        refactor: 'Simplify the retry helper (edit + test)',
      };
      const schemeOpts = {
        codex: 'Codex black & white', paper: 'Paper & moss', ocean: 'Bay blue',
        graphite: 'Graphite purple', reddit: 'Reddit orange',
      };
      document.querySelectorAll('#script option').forEach((o) => { if (scriptOpts[o.value]) o.textContent = scriptOpts[o.value]; });
      document.querySelectorAll('#scheme option').forEach((o) => { if (schemeOpts[o.value]) o.textContent = schemeOpts[o.value]; });
    }
  }
  document.querySelectorAll('#deviceSeg button').forEach((b) => b.onclick = () => { state.device = b.dataset.dev; localStorage.setItem('rpi-demo-wp-device', state.device); playing = null; render(); });
  document.querySelectorAll('#modeSeg button').forEach((b) => b.onclick = () => { state.mode = b.dataset.mode; localStorage.setItem('rpi-demo-wp-mode', state.mode); applyMode(); render(); });
  $('#scheme').onchange = (e) => { state.scheme = e.target.value; localStorage.setItem('rpi-demo-wp-scheme', state.scheme); applyMode(); if (state.device === 'desktop') desktop(); };
  $('#play').onclick = () => { if (playing) { playing = null; state.running = false; refreshRunning(); return; } (state.device === 'desktop' ? playDesktop : playMobile)($('#script').value); };
  $('#script').onchange = () => { playing = null; const node = NAV[0].children[0].children.find((n) => n.script === $('#script').value); if (node) state.activeSession = node.id; render(); };
  $('#back').onclick = () => (location.href = '../index.html');
  $('#langBtn').onclick = () => { localStorage.removeItem('rpi-demo-wp-lang'); window.rpiDemoSetLang(zh() ? 'en' : 'zh'); };
  const overlay = document.createElement('div'); overlay.className = 'wpload'; overlay.innerHTML = `<div><b>WorkrPi</b><span>${tr('正在加载演示…', 'Loading demo…')}</span><i></i></div>`; document.body.appendChild(overlay);
  render();
  requestAnimationFrame(() => requestAnimationFrame(() => overlay.remove()));
})();
