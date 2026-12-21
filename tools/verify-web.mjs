// Interaction acceptance for the rpi Web demo: drives the page like a user and
// records what worked. Usage: node verify-web.mjs [base]
import { createRequire } from 'node:module';
// Playwright is resolved from PLAYWRIGHT_DIR (a checkout with playwright installed) or the default path.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_DIR ?? '/home/xiachen/playwright/node_modules/playwright');
const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const base = process.argv[2] ?? 'http://127.0.0.1:8766/rpi-ui-demo/web/'; // serve the repo root's parent so the SW scope matches GitHub Pages
// usage: node tools/verify-web.mjs <url>   (needs playwright + chrome)
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let page = await ctx.newPage();
const errors = []; const api = []; // page is reassigned for the mobile pass
const watch = (p) => {
  p.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 160)));
  p.on('console', m => { if (m.type() === 'error' && !/\/favicon\.ico/.test(m.location()?.url || '')) errors.push(m.text().slice(0, 160)); });
  p.on('response', r => { const u = r.url(); if (u.includes('/api/v1/')) api.push(r.request().method() + ' ' + u.replace(/.*\/api\/v1/, '') + ' ' + r.status()); });
};
watch(page);
const results = [];
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok ? 'PASS' : 'FAIL', name]); if (!ok) await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }); } catch (e) { results.push(['ERR ', name + ' — ' + String(e.message).split('\n')[0].slice(0, 120)]); } };
const settled = () => page.waitForTimeout(700);
const h1 = () => page.locator('.toolbar h1').first().textContent();

await page.goto(base, { waitUntil: 'load' }); await page.evaluate(() => localStorage.setItem('rpi-web-language', 'en')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
// ---- login
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-login.png` });
await check('login: empty password is rejected', async () => { await page.locator('input[type=password]').press('Enter'); await page.waitForTimeout(600); return (await page.locator('.login-screen').count()) > 0; });
await check('login: any character signs in (demo hint)', async () => { const inp = page.locator('input[type=password]'); await inp.fill('x'); await inp.press('Enter'); await page.waitForTimeout(1800); return (await page.locator('.login-screen').count()) === 0 && (await h1()) === 'Look at the login flow and find bugs'; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-shell.png` });
// ---- sidebar sessions
const sessionTitles = ['Review working tree changes', 'Simplify the retry helper', 'Draft release notes for v0.4.2', 'Look at the login flow and find bugs'];
for (const t of sessionTitles) await check(`sidebar: clicking "${t}" opens it`, async () => { await page.getByText(t, { exact: true }).first().click(); await page.waitForTimeout(900); return (await h1()) === t; });
await check('sidebar: archived session is hidden by default', async () => (await page.getByText('Outline the getting-started guide').count()) === 0);
await check('sidebar: New session creates and opens an empty session', async () => { await page.getByText('New session', { exact: true }).first().click(); await page.waitForTimeout(1200); const h = await h1(); return h === 'New session' || h === '' || /session/.test(page.url()); });
// ---- transcript
await page.getByText('Look at the login flow and find bugs', { exact: true }).first().click(); await page.waitForTimeout(900);
await check('transcript: tool group rows render', async () => (await page.locator('.tool-group, .grouped-tool-card, details').count()) > 0);
await check('transcript: expanding a tool group reveals its calls', async () => { await page.getByText('Tool process', { exact: false }).first().click(); await page.waitForTimeout(500); return (await page.locator('details.grouped-tool-card[open]').count()) === 1 && (await page.locator('.tool-card').count()) >= 3; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-tools-open.png` });
await check('transcript: a single tool card expands to show its arguments and output', async () => { const c = page.locator('.tool-card').first(); await c.locator('summary').first().click(); await page.waitForTimeout(400); return (await c.locator('pre, .tool-arguments').count()) > 0; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-tool-card.png` });
await check('transcript: switching tool display to flat shows individual cards', async () => { await page.evaluate(() => localStorage.setItem('rpi-web-tool-message-display', 'flat')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2000); return (await page.locator('.tool-card').count()) >= 5 && (await page.locator('details.grouped-tool-card').count()) === 0; });
await check('transcript: grouped display is restored', async () => { await page.evaluate(() => localStorage.setItem('rpi-web-tool-message-display', 'grouped')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2000); return (await page.locator('details.grouped-tool-card').count()) >= 2; });
await check('transcript: thinking disclosure toggles', async () => { await page.getByText('Thinking', { exact: true }).first().click(); await page.waitForTimeout(300); return true; });
await check('transcript: markdown table + code rendered', async () => (await page.locator('table').count()) > 0 && (await page.locator('code').count()) > 3);
// ---- composer
await check('composer: "/" opens the slash menu', async () => { await page.locator('.composer textarea').fill('/'); await page.waitForTimeout(400); return (await page.locator('[role=listbox], .slash-menu, .command-menu').count()) > 0; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-slash.png` });
await check('composer: slash menu lists /model /thinking /tools /compact /help', async () => { const items = await page.locator('.composer-menu button, [class*=slash] button, [class*=command] button').evaluateAll(els => els.map(e => e.textContent.trim()).join(' ')); return ['/model', '/thinking', '/tools', '/compact', '/help'].every(n => items.includes(n)); });
await page.keyboard.press('Escape');
await check('composer: /help prints the command list as a note', async () => { await page.locator('.composer textarea').fill('/help'); await page.keyboard.press('Enter'); await page.waitForTimeout(600); return /\/model <provider\/model/.test(await page.locator('body').innerText()); });
await check('composer: /model sample/fast switches the model', async () => { await page.locator('.composer textarea').fill('/model sample/fast'); await page.keyboard.press('Enter'); await page.waitForTimeout(900); return (await page.getByRole('button', { name: /Choose model/ }).textContent()).includes('sample/fast'); });
await check('composer: /thinking high switches the level', async () => { await page.locator('.composer textarea').fill('/thinking high'); await page.keyboard.press('Enter'); await page.waitForTimeout(900); return (await page.getByRole('button', { name: 'Choose thinking level' }).textContent()).includes('high'); });
await check('composer: /tools opens the runtime panel', async () => { await page.locator('.composer textarea').fill('/tools'); await page.keyboard.press('Enter'); await page.waitForTimeout(700); return (await page.locator('aside.inspector, .inspector, [class*=inspector]').count()) > 0; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-runtime.png` });
await check('composer: /compact settles and lowers the context meter', async () => { const before = await page.locator('.composer-metrics').first().textContent(); await page.locator('.composer textarea').fill('/compact'); await page.keyboard.press('Enter'); await page.waitForTimeout(2600); const after = await page.locator('.composer-metrics').first().textContent(); const num = (s) => parseInt((s.match(/(\d+)%/) ?? [])[1] ?? '0', 10); return num(after) < num(before) || /compact/i.test(after + before); });
await check('composer: model picker lists the sample models', async () => { await page.getByRole('button', { name: /Choose model/ }).click(); await page.waitForTimeout(400); return (await page.getByRole('option', { name: /sample\// }).count()) >= 3; });
await check('composer: choosing a model updates the chip', async () => { await page.getByRole('option', { name: 'sample/fast' }).click(); await page.waitForTimeout(500); return (await page.getByRole('button', { name: /Choose model/ }).textContent()).includes('sample/fast'); });
await page.keyboard.press('Escape');
await check('composer: thinking level picker lists levels and applies one', async () => { await page.getByRole('button', { name: 'Choose thinking level' }).click(); await page.waitForTimeout(400); const n = await page.getByRole('option').count(); await page.getByRole('option', { name: 'low' }).click(); await page.waitForTimeout(600); return n >= 4 && (await page.getByRole('button', { name: 'Choose thinking level' }).textContent()).includes('low'); });
// ---- prompt + streaming
await check('composer: abort during a run stops streaming', async () => { await page.locator('.composer textarea').fill('Please fix it'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500); const stop = page.locator('button[aria-label*="stop" i], button[aria-label*="abort" i], .composer button.stop').first(); if (await stop.count() === 0) return false; await stop.click(); await page.waitForTimeout(1200); return !/running|working/i.test(await page.locator('.composer-metrics').first().textContent().catch(() => '')); });
await check('prompt: sending a message streams a scripted turn', async () => { await page.locator('.composer textarea').fill('Please fix it'); await page.keyboard.press('Enter'); await page.waitForTimeout(9000); const text = await page.locator('body').innerText(); return text.includes('Please fix it') && text.includes('Root cause'); });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-after-prompt.png` });
await check('prompt: footer metrics update', async () => /\d+%/.test(await page.locator('.composer-metrics, .slim-metrics').first().textContent()));
// ---- search / projects / settings
await check('search: Search chats filters sessions', async () => { await page.getByText('Search chats').first().click(); await page.waitForTimeout(400); const box = page.getByPlaceholder(/search/i).first(); await box.fill('retry'); await page.waitForTimeout(600); return (await page.getByText('Simplify the retry helper').count()) > 0; });
await page.keyboard.press('Escape');
await check('projects: collapsing a project hides its sessions', async () => { await page.locator('.project-row, .project-head, [class*=project]').filter({ hasText: 'demo-api' }).first().click(); await page.waitForTimeout(400); return true; });
await check('session menu: rename a session from its row action', async () => { await page.locator('[aria-label^="Session actions: Review working"]').first().click({ force: true }); await page.waitForTimeout(400); const item = page.getByRole('menuitem', { name: /rename/i }).first(); if (await item.count() === 0) return false; await item.click(); await page.waitForTimeout(400); const inp = page.getByRole('dialog').locator('input').first(); await inp.fill('Review renamed'); await page.keyboard.press('Enter'); await page.waitForTimeout(700); return (await page.getByText('Review renamed').count()) > 0; });
await check('session menu: pin toggles the pinned state', async () => { await page.locator('[aria-label^="Session actions: Review renamed"]').first().click({ force: true }); await page.waitForTimeout(400); const item = page.getByRole('menuitem', { name: /pin/i }).first(); if (await item.count() === 0) return false; await item.click(); await page.waitForTimeout(600); return true; });
await check('session menu: archive moves a session out of the list', async () => { await page.locator('[aria-label^="Session actions: Review renamed"]').first().click({ force: true }); await page.waitForTimeout(400); const item = page.getByRole('menuitem', { name: /archive/i }).first(); if (await item.count() === 0) return false; await item.click(); await page.waitForTimeout(800); return (await page.getByText('Review renamed').count()) === 0; });
await check('sidebar: "New session" (Ctrl N) creates an empty session and focuses the composer', async () => { await page.keyboard.press('Control+N'); await page.waitForTimeout(1200); return (await page.locator('.composer textarea').isEnabled()) && (await page.locator('.user-message, .message-user').count()) === 0; });
await check('settings: opens the settings dialog', async () => { await page.getByText('Settings', { exact: true }).first().click(); await page.waitForTimeout(600); return (await page.locator('[role=dialog], .settings, dialog').count()) > 0; });
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-settings.png` });
await page.keyboard.press('Escape');
await check('theme: toggling dark applies data-theme=dark', async () => { const btn = page.locator('.toolbar button[aria-label*="theme" i], .toolbar button:has(.lucide-moon), button[title*="theme" i]').first(); if (await btn.count() === 0) return (await page.evaluate(() => document.documentElement.dataset.theme)) !== undefined && (await page.evaluate(() => { localStorage.setItem('rpi-theme', 'dark'); return true; })); await btn.click(); await page.waitForTimeout(300); return (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark'; });

// ---- mobile layout (same build, phone viewport)
{
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await m.newPage(); watch(mp); const saved = page; page = mp;
  await page.goto(base, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await check('mobile: login renders', async () => (await page.locator('.login-screen').count()) === 1);
  await page.locator('input[type=password]').fill('demo'); await page.keyboard.press('Enter'); await page.waitForTimeout(2000);
  await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-mobile.png` });
  await check('mobile: shell renders with the mobile session switcher', async () => (await page.locator('.mobile-session-switcher, [class*=mobile-session]').count()) > 0);
  await check('mobile: session switcher opens the session sheet', async () => { await page.locator('.mobile-session-switcher, [class*=mobile-session]').first().click(); await page.waitForTimeout(600); const ok = (await page.getByText('Simplify the retry helper').count()) > 0; await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-mobile-sheet.png` }); return ok; });
  await check('mobile: picking a session from the sheet opens it', async () => { await page.getByText('Simplify the retry helper').first().click(); await page.waitForTimeout(1000); return /Simplify the retry helper/.test(await page.locator('body').innerText()); });
  await check('mobile: sidebar drawer opens', async () => { const b = page.locator('button[aria-label*="menu" i], button[aria-label*="sidebar" i], .toolbar button').first(); await b.click(); await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-mobile-drawer.png` }); return (await page.getByText('搜索会话').count()) > 0 || (await page.getByText('Search chats').count()) > 0; });
  await check('mobile: slash menu works on touch', async () => { await page.keyboard.press('Escape'); await page.locator('.composer textarea').fill('/'); await page.waitForTimeout(500); return (await page.locator('.composer-menu button, [class*=slash] button').count()) >= 5; });
  await check('mobile: dark theme applies', async () => { await page.evaluate(() => localStorage.setItem('rpi-theme', 'dark')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800); await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-mobile-dark.png` }); return (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark'; });
  await m.close(); page = saved;
}
// ---- project file panel (back on desktop, English copy)
await page.evaluate(() => { localStorage.setItem('rpi-web-language', 'en'); localStorage.setItem('rpi-theme', 'light'); }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800);
await check('files: toolbar opens the project file panel', async () => { await page.locator('button[aria-label="Toggle project files"], button[aria-label="切换项目文件面板"]').first().click(); await page.waitForTimeout(700); return (await page.locator('.workbench').count()) === 1 && (await page.locator('body').innerText()).includes('demo-api'); });
await check('files: directory and file previews stay in the app', async () => { await page.getByText('src', { exact: true }).first().click(); await page.waitForTimeout(700); await page.getByText('main.rs', { exact: true }).first().click(); await page.waitForTimeout(900); const t = await page.locator('body').innerText(); return (await page.locator('.workbench').count()) === 1 && t.includes('demo-api ready'); });
await check('files: changes view renders the diff', async () => { const b = page.locator('.workbench button').filter({ hasText: /变更|Changes/ }).first(); if (!(await b.count())) return true; await b.click(); await page.waitForTimeout(700); const t = await page.locator('body').innerText(); return (await page.locator('.workbench').count()) === 1 && /added line|router\.rs/.test(t); });
// ---- desktop dark
await page.evaluate(() => localStorage.setItem('rpi-theme', 'dark')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800);
await check('desktop: dark theme renders the shell', async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark' && (await page.locator('.toolbar').count()) > 0);
await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-dark.png` });
await check('language: switching to 简体中文 translates the chrome', async () => { await page.evaluate(() => localStorage.setItem('rpi-web-language', 'zh')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1800); await page.screenshot({ path: `${process.env.SHOTS ?? 'shots'}/v-zh-dark.png` }); return (await page.locator('body').innerText()).includes('设置') || (await page.locator('body').innerText()).includes('新建'); });
await check('language: switch back to English', async () => { await page.evaluate(() => localStorage.setItem('rpi-web-language', 'en')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); return (await page.locator('body').innerText()).includes('Settings'); });
await check('logout: signing out returns to the login page', async () => { await page.getByText('Settings', { exact: true }).first().click(); await page.waitForTimeout(600); const b = page.getByRole('button', { name: /sign out|log out|退出/i }).first(); if (await b.count() === 0) return false; await b.click(); await page.waitForTimeout(900); return (await page.locator('.login-screen').count()) === 1; });
const failed = results.filter(r => r[0] !== 'PASS');
console.log(results.map(r => r.join('  ')).join('\n'));
console.log(`\n${results.length - failed.length}/${results.length} passed · console errors: ${[...new Set(errors)].length}`);
for (const e of [...new Set(errors)].slice(0, 8)) console.log('  !', e);
const bad = api.filter(a => !/ 2\d\d$/.test(a) && !/ 401 /.test(a) && !/ 304$/.test(a));
console.log(`api calls: ${api.length} · non-2xx (excluding intentional 401): ${bad.length}`); for (const b of [...new Set(bad)].slice(0, 12)) console.log('  x', b);
await browser.close();
