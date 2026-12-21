// Interaction acceptance for the WorkrPi demo: drives the page like a user and records what worked.
// usage: PLAYWRIGHT_DIR=<node_modules/playwright> node tools/verify-workrpi.mjs [url]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_DIR ?? '/home/xiachen/playwright/node_modules/playwright');
const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const base = process.argv[2] ?? 'http://127.0.0.1:8766/rpi-ui-demo/workrpi/index.html';
const shots = process.env.SHOTS ?? 'shots';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const errors = []; const results = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); }); };
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok ? 'PASS' : 'FAIL', name]); if (!ok) await page.screenshot({ path: `${shots}/wp-fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }); } catch (e) { results.push(['ERR ', name + ' — ' + String(e.message).split('\n')[0].slice(0, 120)]); } };
const flat = async (sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ');
const has = async (needle) => (await flat('body')).includes(needle.replace(/\s+/g, ' '));
const css = (prop) => page.evaluate((p) => getComputedStyle(document.documentElement).getPropertyValue(p).trim(), prop);
const bg = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
const prefers = (lang) => page.evaluate((l) => localStorage.setItem('rpi-demo-wp-lang', l), lang);
const reload = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(900); };

let page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); watch(page);
await page.goto(base, { waitUntil: 'load' }); await page.waitForTimeout(1000);
await prefers('zh'); await reload();

// ---- desktop shell
await check('desktop: 42px rail + 275px nav, inspector 523px, chat keeps the 600px minimum (layout/mod.rs)', async () => { const m = await page.evaluate(() => ({ rail: document.querySelector('.rail').getBoundingClientRect().width, nav: document.querySelector('.nav').getBoundingClientRect().width, conv: document.querySelector('.conv')?.getBoundingClientRect().width, insp: document.querySelector('.inspector')?.getBoundingClientRect().width, tb: document.querySelector('.titlebar').getBoundingClientRect().height })); return m.rail === 42 && m.nav === 275 && m.insp === 523 && m.conv >= 598 && m.tb === 38; });
await check('desktop: real v0.1.71 chrome (nav says 新对话, 隐藏与归档; composer is one config pill with the rpi mark)', async () => (await page.locator('#newConv').innerText()).includes('新对话') && (await has('隐藏与归档')) && (await page.locator('#configChip img').count()) === 1 && (await page.locator('#configChip').innerText()).includes('高') && (await page.locator('.composer').evaluate((e) => getComputedStyle(e).borderRadius)) === '22px' && (await page.locator('#send').evaluate((e) => { const r = e.getBoundingClientRect(); return r.width + 'x' + r.height; })) === '28x28' && (await has('38.2k / 100k')));
await check('desktop: no personal data in the shell (repos, models, providers)', async () => !/rpi-work|pi-rust|zcode|glm|workbuddy|hy4|deepseek|bigfish|apps\/work-/i.test(await flat('body')));
await check('desktop: sidebar sessions are the placeholder scenarios', async () => (await has('排查登录失败')) && (await has('审阅变更')) && (await has('简化重试助手')) && (await has('demo-api')) && (await has('demo-docs')));
await check('theme: codex light chrome matches apps/work-desktop/src/theme.rs', async () => { const v = await Promise.all(['--chrome-side', '--chrome-titlebar', '--chrome-subtle', '--chrome-line', '--chrome-diff-add-bg', '--chrome-diff-del-bg'].map(css)); return JSON.stringify(v) === JSON.stringify(['#fafafa', '#f0f0f0', '#f2f2f2', '#e3e3e3', '#edf8ef', '#fff0f0']); });
await check('theme: codex light build_tokens matches theme_contract.rs', async () => { const v = await Promise.all(['--bg', '--text', '--muted', '--accent', '--accent-bg', '--success', '--danger', '--code', '--selected-bg'].map(css)); return JSON.stringify(v) === JSON.stringify(['#ffffff', '#1f1f1f', '#666666', '#202020', '#eeeeee', '#2d694d', '#a03c35', '#f4f4f4', '#eaeaea']); });
await check('theme: sidebar paints with the chrome side colour', async () => (await bg('.nav')) === 'rgb(250, 250, 250)');
await page.screenshot({ path: `${shots}/v-wp-light.png` });
// ---- sessions open
for (const [title, heading] of [['审阅变更', '审阅变更'], ['简化重试助手', '简化重试助手'], ['排查登录失败', '排查登录失败']]) {
  await check(`sidebar: clicking "${title}" opens it (title bar + selection + demo bar)`, async () => { await page.locator('.tree-row.session, .tree-row[data-id^="s"]').filter({ hasText: title }).first().click(); await page.waitForTimeout(400); return (await flat('.tb-title')) === heading && (await page.locator('.tree-row.active-work').count()) === 1 && (await page.locator('.tree-row.active-work').innerText()).includes(title) && (await page.locator('#script').inputValue()) === { '排查登录失败': 'login', '审阅变更': 'review', '简化重试助手': 'refactor' }[title] && (await page.locator('#thread .tool-group').count()) === 0; });
}
// ---- playback
await page.locator('.tree-row[data-id="s1"]').click(); await page.waitForTimeout(300);
await page.locator('#play').click();
await check('play: the send button turns into a stop square while running', async () => { await page.waitForTimeout(400); return (await page.locator('#send').getAttribute('class')).includes('stop'); });
await check('play: stop interrupts the turn', async () => { await page.waitForTimeout(500); await page.locator('#send').click(); await page.waitForTimeout(300); return !(await page.locator('#send').getAttribute('class')).includes('stop'); });
await page.locator('#play').click(); await page.waitForTimeout(8000);
await check('play: full turn renders user bubble → tool groups → markdown answer', async () => (await has('登录页从今天早上开始')) && (await page.locator('.tool-group').count()) === 2 && (await has('根因')) && (await page.locator('.prose table').count()) === 1);
await check('play: failed bash child shows a red x with (exit 101)', async () => { const el = page.locator('.tool-group .child.failed'); await page.locator('.tool-group').nth(1).locator('summary').click(); await page.waitForTimeout(200); return (await el.count()) === 1 && (await el.innerText()).includes('(exit 101)') && (await el.locator('.st').evaluate((e) => getComputedStyle(e).color)) === 'rgb(160, 60, 53)'; });
await page.screenshot({ path: `${shots}/v-wp-played.png` });
await check('play: ▶ on another session plays that scenario', async () => { await page.locator('.tree-row[data-id="s2"]').click(); await page.waitForTimeout(200); await page.locator('#play').click(); await page.waitForTimeout(7000); return (await has('重复的限流层')) && (await flat('.tb-title')) === '审阅变更'; });
// ---- inspector
await check('inspector: real tab order 文件 → 变更 and the default tab is 文件 (project_files.rs)', async () => (await page.locator('.itab').allInnerTexts()).map((t) => t.trim()).join('|') === '文件|变更' && (await has('项目文件')) && (await has('src/retry.rs')) && !(await has('工作树变更')));
await page.locator('.itab[data-tab="changes"]').click(); await page.waitForTimeout(200);
await check('inspector: 变更 tab lists the working tree with +/− counts', async () => (await has('工作树变更')) && (await has('src/http/router.rs')) && (await has('+41')) && (await has('−3')) && (await has('运行审阅')));
await check('inspector: diff card paints add/del rows with the chrome diff backgrounds', async () => { const a = await bg('.dl.add'), d = await bg('.dl.rem'); return a === 'rgb(237, 248, 239)' && d === 'rgb(255, 240, 240)'; });
await page.locator('.itab[data-tab="files"]').click(); await page.waitForTimeout(200);
await check('inspector: 文件 tab switches back to the file list', async () => (await has('src/retry.rs')) && !(await has('工作树变更')));
await page.locator('#inspBtn').click(); await page.waitForTimeout(200);
await check('inspector: panel button hides it; a second click restores it', async () => (await page.locator('.inspector').count()) === 0 && (await page.locator('#inspBtn').click(), await page.waitForTimeout(200), (await page.locator('.inspector').count()) === 1));
// ---- nav / rail / title bar
await page.locator('#hideNav').click(); await page.waitForTimeout(200);
await check('nav: hide-sidebar collapses it; the title-bar toggle brings it back', async () => (await page.locator('.nav').count()) === 0 && (await page.locator('#toggleNav').click(), await page.waitForTimeout(200), (await page.locator('.nav').count()) === 1));
await check('nav: 新建对话 clears the thread', async () => { await page.locator('#newConv').click(); await page.waitForTimeout(300); return (await page.locator('.tool-group').count()) === 0 && (await has('点击 ▶ 播放这段会话')); });
await page.locator('#modeBtn').click(); await page.waitForTimeout(250);
await check('title bar: moon/sun toggles dark mode with the codex dark chrome and syncs the demo bar', async () => (await page.evaluate(() => document.documentElement.dataset.mode)) === 'dark' && (await css('--chrome-side')) === '#1b1b1b' && (await css('--chrome-diff-add-bg')) === '#263c2d' && (await bg('.nav')) === 'rgb(27, 27, 27)' && (await page.locator('#modeSeg .on').getAttribute('data-mode')) === 'dark');
await page.screenshot({ path: `${shots}/v-wp-dark.png` });
// ---- schemes (demo bar)
await page.locator('#modeSeg [data-mode="light"]').click(); await page.waitForTimeout(200);
for (const [id, side, accent] of [['ocean', '#f7fafd', '#1267a1'], ['graphite', '#f9f9fc', '#7550b3'], ['reddit', '#ffffff', '#c93600'], ['paper', '#fcfcfa', '#b14b2a']]) {
  await page.selectOption('#scheme', id); await page.waitForTimeout(150);
  await check(`scheme: ${id} uses its own palette (bg ${side}, accent ${accent})`, async () => (await css('--bg')) === side && (await css('--accent')) === accent && (await css('--brand')) === (id === 'reddit' ? '#ff4500' : accent));
}
await page.selectOption('#scheme', 'codex'); await page.waitForTimeout(150);
// ---- settings
await page.locator('#railSettings').click(); await page.waitForTimeout(300);
await check('settings: rail gear opens the appearance page with three mode cards', async () => (await has('外观')) && (await page.locator('.mode-card').count()) === 3);
await page.locator('.mode-card[data-mode-v="light"]').click(); await page.waitForTimeout(200);
await check('settings: 浅色 card switches to light', async () => (await page.evaluate(() => document.documentElement.dataset.mode)) === 'light');
await page.screenshot({ path: `${shots}/v-wp-settings.png` });
await check('settings: every settings section opens with real content', async () => { for (const id of ['general','appearance','model','nodes','host','updates']) { await page.locator(`.ni[data-pg="${id}"]`).click(); await page.waitForTimeout(120); if (!(await page.locator('.page-main h1').count())) return false; } return true; });
await page.locator('#backChat').click(); await page.waitForTimeout(300);
await check('settings: 返回对话 restores the conversation view', async () => (await page.locator('.conv').count()) === 1);
// ---- rail pages
await page.locator('#railresources').click(); await page.waitForTimeout(200);
await check('rail: resource catalog opens with tabs, search and cards', async () => (await has('资源目录')) && (await page.locator('.rtab').count()) === 5 && (await page.locator('.resource-card').count()) >= 3);
await page.locator('.rtab[data-rtab="plugins"]').click(); await page.waitForTimeout(150);
await check('rail: resource tabs filter the catalog', async () => (await page.locator('.resource-card').count()) === 1 && (await has('sample-plugin')));
await page.locator('.resource-card').first().click(); await page.waitForTimeout(120);
await check('rail: resource card opens its detail', async () => (await page.locator('#resourceDetail').innerText()).includes('sample-plugin'));
await page.locator('.rtab[data-rtab="all"]').click(); await page.waitForTimeout(120); await page.locator('#resourceSearch').fill('Blocks'); await page.waitForTimeout(120);
await check('rail: resource search filters cards', async () => (await page.locator('.resource-card:visible').count()) === 1);
for (const [id, text] of [['goal','目标模式'],['collab','工作协同'],['terminal','终端']]) {
  await page.locator(`#rail${id}`).click(); await page.waitForTimeout(180);
  await check(`rail: ${id} page opens with content`, async () => (await has(text)) && (await page.locator('.page-main').count()) === 1);
}
await page.locator('#backChat').click(); await page.waitForTimeout(200);
// ---- composer
await check('composer: model pill opens the 416px config menu with the agent rail and models', async () => { await page.locator('#configChip').click(); await page.waitForTimeout(250); const w = await page.locator('.cfg-menu').evaluate((e) => Math.round(e.getBoundingClientRect().width)); return w === 416 && (await page.locator('.cfg-menu .ag-btn').count()) >= 1 && (await page.locator('.cfg-row').count()) === 4; });
await check('composer: picking a model updates the pill', async () => { await page.locator('.cfg-row[data-model="sample/fast"]').click(); await page.waitForTimeout(200); return (await page.locator('#configChip').innerText()).includes('sample/fast') && (await page.locator('.cfg-menu').count()) === 1; });
await check('composer: thinking levels high/中/低 switch in the same pill', async () => { await page.locator('.cfg-lv[data-level="medium"]').click(); await page.waitForTimeout(150); const a = await page.locator('#configChip').innerText(); await page.locator('.cfg-lv[data-level="low"]').click(); await page.waitForTimeout(150); const b = await page.locator('#configChip').innerText(); return a.includes('中') && b.includes('低') && (await page.locator('.cfg-menu').count()) === 1; });
await check('composer: clicking outside closes the config menu', async () => { await page.locator('.transcript').click({ position: { x: 10, y: 10 } }); await page.waitForTimeout(200); return (await page.locator('.cfg-menu').count()) === 0; });
await check('composer: Enter sends the typed text as the user bubble and starts the turn', async () => { await page.locator('#draft').fill('Please fix it'); await page.keyboard.press('Enter'); await page.waitForTimeout(400); return (await has('Please fix it')) && (await page.locator('#send').getAttribute('class')).includes('stop'); });
await page.locator('#send').click(); await page.waitForTimeout(200);
// ---- english
await prefers('en'); await reload();
await check('language: English copy replaces the Chinese labels', async () => (await has('New Conversation')) && (await has('Look at the login flow and find bugs')) && (await has('Hidden & Archived')) && (await has('Project files')));
await prefers('zh'); await reload();
// ---- mobile
{
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const saved = page; const mp = await m.newPage(); watch(mp); page = mp;
  await page.goto(base, { waitUntil: 'load' }); await page.waitForTimeout(1000);
  await check('mobile: 28px status bar + 52px app bar with a two-line session title', async () => { const h = await page.evaluate(() => ({ st: document.querySelector('.mstatus').getBoundingClientRect().height, app: document.querySelector('.mapp').getBoundingClientRect().height })); return h.st === 28 && h.app === 52 && (await has('WorkrPi · 本机')) && (await has('排查登录失败')); });
  await check('mobile: welcome shows the three suggestion chips', async () => (await page.locator('.msug button').count()) === 3);
  await page.screenshot({ path: `${shots}/v-wp-mobile.png` });
  await page.locator('#play').click(); await page.waitForTimeout(8000);
  await check('mobile: play renders the full turn with a 22px-radius composer', async () => (await has('登录页从今天早上开始')) && (await has('根因')) && (await page.locator('.mcomposer .box').evaluate((e) => getComputedStyle(e).borderRadius)) === '22px');
  await page.screenshot({ path: `${shots}/v-wp-mobile-played.png` });
  await page.locator('#mMenu').click(); await page.waitForTimeout(400);
  await check('mobile: the drawer opens over a scrim and lists the sessions', async () => (await page.locator('#mdrawer.open').count()) === 1 && (await has('审阅变更')) && (await has('简化重试助手')));
  await page.screenshot({ path: `${shots}/v-wp-mobile-drawer.png` });
  await check('mobile: picking a session in the drawer switches the script and title', async () => { await page.locator(`.dleaf[data-sid="s2"]`).click(); await page.waitForTimeout(500); return (await page.locator('#mdrawer.open').count()) === 0 && (await flat('#mTitle')) === '审阅变更' && (await page.locator('#script').inputValue()) === 'review'; });
  await page.locator('#play').click(); await page.waitForTimeout(7000);
  await check('mobile: ▶ plays the newly selected scenario', async () => (await has('重复的限流层')));
  await m.close(); page = saved;
}
const failed = results.filter((r) => r[0] !== 'PASS');
console.log(results.map((r) => r.join('  ')).join('\n'));
console.log(`\n${results.length - failed.length}/${results.length} passed · console errors: ${[...new Set(errors)].length}`);
for (const e of [...new Set(errors)].slice(0, 8)) console.log('  !', e);
await browser.close();
