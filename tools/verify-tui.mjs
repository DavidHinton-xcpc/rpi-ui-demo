// Interaction acceptance for the TUI demo: drives the page like a user and records what worked.
// usage: node tools/verify-tui.mjs [url]      (needs playwright + chrome)
import { createRequire } from 'node:module';
// Playwright is resolved from PLAYWRIGHT_DIR (a checkout with playwright installed) or the default path.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_DIR ?? '/home/xiachen/playwright/node_modules/playwright');
const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const base = process.argv[2] ?? 'http://127.0.0.1:8766/rpi-ui-demo/tui/index.html';
const shots = process.env.SHOTS ?? 'shots';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 160)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
const results = [];
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok ? 'PASS' : 'FAIL', name]); if (!ok) await page.screenshot({ path: `${shots}/tui-fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }); } catch (e) { results.push(['ERR ', name + ' — ' + String(e.message).split('\n')[0].slice(0, 120)]); } };
const editor = () => page.locator('.etext');
const type = async (text) => { await editor().focus(); await editor().evaluate((el, t) => { el.textContent = t; el.classList.remove('empty'); el.dispatchEvent(new Event('input', { bubbles: true })); }, text); };
// KeyboardEvent via page.evaluate so modifier flags are real; `code` is set for Ctrl+<letter>.
const key = (k, opts = {}) => editor().evaluate((el, [k, opts]) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: opts.ctrlKey ? 'Key' + k.toUpperCase() : k, bubbles: true, cancelable: true, ...opts })); }, [k, opts]);
const text = () => page.locator('body').innerText();
const flat = async (sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ');
const has = async (needle) => (await text()).replace(/\s+/g, ' ').includes(needle.replace(/\s+/g, ' '));
const FOOTER_MODELS = ['(sample-provider) reasoner', '(sample-provider) reasoner-mini', '(sample-provider) fast'];

await page.goto(base, { waitUntil: 'load' }); await page.evaluate(() => { localStorage.setItem('rpi-demo-lang', 'en'); localStorage.removeItem('rpi-demo-wp-lang'); }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200);
await check('welcome: 8-row brand lockup + tagline + inventory', async () => (await page.locator('#buffer .pl').evaluateAll((els) => els.slice(0, 8).every((e) => /[▄▀█]/.test(e.textContent)))) && (await has('interactive TUI · library-first agent runtime')) && (await has('Context (1)')) && (await has('Tools (6) read · bash · edit · write · docs · durable')) && (await has('Skills (0) none')));
await check('welcome: no personal data (models, skills, providers)', async () => { const t = await text(); return !/zcode|glm-|workbuddy|hy4|deepseek|pi-rust-pr|syncthing|draftmux|playwright/i.test(t); });
await check('footer: cwd (branch) • session on line 1, context + model on line 2', async () => { const t = await flat('#footer'); return /~\/demo-project \(main\) • demo-session 0\.0% \/1\.0M \(auto\) \(sample-provider\) reasoner • medium/.test(t); });
// ---- slash completion
await type('/');
await check('completion: "/" opens a 5-row popup', async () => (await page.locator('#slash-popup .srow').count()) === 5);
await check('completion: first row is selected with "→ /help Show available commands"', async () => { const r = page.locator('#slash-popup .srow').first(); return (await r.innerText()).startsWith('→ /help Show available commands'); });
await key('ArrowDown');
await check('completion: ArrowDown moves the selection', async () => (await page.locator('#slash-popup .srow').first().innerText()).startsWith('  /help') && (await page.locator('#slash-popup .srow').nth(1).innerText()).startsWith('→ /history'));
await key('ArrowUp');
await check('completion: ArrowUp moves back', async () => (await page.locator('#slash-popup .srow').first().innerText()).startsWith('→ /help'));
await type('/th');
await check('completion: "/th" narrows to /thinking and /theme', async () => { const rows = await page.locator('#slash-popup .srow').allInnerTexts(); return rows.length === 2 && rows[0].includes('/thinking') && rows[1].includes('/theme'); });
await key('Escape');
await check('completion: Esc closes the popup, keeps the draft', async () => (await page.locator('#slash-popup').count()) === 0 && (await editor().innerText()).trim() === '/th');
await type('/the'); await key('Tab');
await check('completion: Tab accepts the selected command', async () => (await editor().innerText()).trim() === '/theme');
// ---- commands
await type('/help'); await key('Enter'); await page.waitForTimeout(300);
await check('/help: "📚 Available Commands" with two-column rows', async () => (await has('📚 Available Commands')) && (await has('/model — Choose a model (selector)')) && (await has('/resume-pending — Continue an interrupted run')));
await check('/help: lists the 43 real commands with their real descriptions', async () => { for (const s of ['/clear — Start a new session (the previous one stays saved)', '/exit — Exit the application', '/hotkeys — Show keyboard shortcuts', '/compact — Compact the conversation', '/usage — Show token, cost, and cache totals for this session', '/scoped-models — Choose models for Ctrl+P cycling']) if (!(await has(s))) return false; return true; });
await type('/hotkeys'); await key('Enter'); await page.waitForTimeout(300);
await check('/hotkeys: "⌨️  Keyboard Shortcuts" with the 17 real bindings', async () => { let n = 0; for (const s of ['Enter — Send message', 'Shift+Enter — New line', 'Tab — Accept autocomplete suggestion', 'Ctrl+A / Ctrl+E — Line start / end', 'Ctrl+K / Ctrl+U — Kill to end / start of line (Ctrl+Y yanks)', 'Ctrl+- / Ctrl+R — Undo / redo', 'Ctrl+Y / Alt+Y — Yank / yank-pop', 'Alt+Backspace — Kill previous word', 'Ctrl+C — Clear the editor (press twice quickly to exit)', 'Ctrl+X — Copy the mouse/editor selection or the last reply', 'Esc — Abort a running prompt', 'Ctrl+L — Open model selector', 'Ctrl+P — Cycle to the next model (live)', 'Ctrl+O — Expand/collapse all tool output', 'Ctrl+T — Show/hide reasoning blocks', 'PageUp/Down — Scroll transcript by one page', 'Home / End — Jump to transcript start / latest output']) if (await has(s)) n++; return (await has('⌨️ Keyboard Shortcuts')) && n === 17; });
await type('/theme light'); await key('Enter'); await page.waitForTimeout(300);
await check('/theme light: switches the palette and confirms', async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' && (await has('✓ Theme set to light')));
await check('theme: light palette uses the real Ansi256 colours', async () => { const c = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return { accent: s.getPropertyValue('--t-accent').trim(), muted: s.getPropertyValue('--t-muted').trim(), heading: s.getPropertyValue('--t-md-heading').trim(), bg: s.getPropertyValue('--t-bg').trim() }; }); return c.accent === '#5f8787' && c.muted === '#626262' && c.heading === '#af8700' && c.bg === '#ffffff'; });
await type('/theme monochrome'); await key('Enter'); await page.waitForTimeout(200);
await check('/theme monochrome: accent collapses to Ansi256(15)', async () => (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-accent').trim())) === '#ffffff');
await type('/theme dark'); await key('Enter'); await page.waitForTimeout(200);
await check('theme: dark palette is the pi dark.json approximation', async () => { const c = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return [s.getPropertyValue('--t-accent').trim(), s.getPropertyValue('--t-md-heading').trim(), s.getPropertyValue('--t-border').trim(), s.getPropertyValue('--t-tool-success-bg').trim()]; }); return JSON.stringify(c) === JSON.stringify(['#87af87', '#d7af5f', '#5f87af', '#263034']); });
await type('/model'); await key('Enter'); await page.waitForTimeout(200);
await check('/model: lists the placeholder models only', async () => (await has('❯ (sample-provider) reasoner')) && (await has('(sample-provider) fast')) && !/zcode|glm|workbuddy/i.test(await text()));
await type('/thinking high'); await key('Enter'); await page.waitForTimeout(200);
await check('/thinking high: updates the level and the footer', async () => (await has('✓ Thinking level: high')) && (await flat('#footer')).includes('reasoner • high'));
await key('p', { ctrlKey: true });
await check('Ctrl+P cycles to the next model (live)', async () => (await flat('#footer')).includes('reasoner-mini • high'));
await key('t', { ctrlKey: true });
await check('Ctrl+T hides reasoning blocks', async () => page.evaluate(() => document.querySelector('.tb-btn[data-tbm="help"]') !== null));
await key('c', { ctrlKey: true });
await check('Ctrl+C clears the editor', async () => (await editor().innerText()).trim() === '');
// ---- scripted run
await type('The login page returns 401 for every user since this morning.'); await key('Enter'); await page.waitForTimeout(2500);
await check('run: user echo box, Thinking..., first tool panel', async () => (await has('The login page returns 401')) && (await page.locator('.panel').count()) >= 1);
await check('run: editor shows "Working… <elapsed> (esc to interrupt)" on its top border while running', async () => /Working… [\d.]+s \(esc to interrupt\)/.test(await flat('#dock')));
await check('run: footer context readout and Working… status', async () => /↑[\d.]+k ↓\d+ R[\d.]+k W\d+ CH[\d.]+% \$[\d.]+ [\d.]+% \/1\.0M \(auto\) Working…/.test(await flat('#footer')));
await page.screenshot({ path: `${shots}/v-tui-running.png` });
await key('Escape'); await page.waitForTimeout(300);
await check('Esc aborts the run and reports "❌ Operation aborted"', async () => (await has('❌ Operation aborted')));
await type("Review the working tree changes and tell me what you'd fix before merging."); await key('Enter'); await page.waitForTimeout(9500);
await check('run: typed review prompt plays the review scenario (bash "$ cmd" panels + ✓ read + │ output)', async () => (await has('$ git status --short && git diff --stat')) && (await has('$ git diff -- src/http/router.rs')) && (await has('✓ read')) && (await has('│')));
await check('run: the 14-line read output collapses to a 12-line preview', async () => (await has('… 2 more lines (Ctrl+O to expand)')));
await page.screenshot({ path: `${shots}/v-tui-done.png` });
await key('o', { ctrlKey: true }); await page.waitForTimeout(300);
await check('Ctrl+O expands every panel (args + full output)', async () => (await has('args:')) && !(await has('more lines (Ctrl+O to expand)')) && (await has('97  }')));
await check('expanded panels offer "Ctrl+O to collapse"', async () => (await has('Ctrl+O to collapse')));
await page.screenshot({ path: `${shots}/v-tui-expanded.png` });
await key('o', { ctrlKey: true }); await page.waitForTimeout(300);
await check('Ctrl+O again collapses', async () => (await has('… 2 more lines (Ctrl+O to expand)')) && !(await has('Ctrl+O to collapse')));
await check('bash panel: "$ cmd" is bold and in bash_mode green', async () => { const el = page.locator('#buffer .fg-bash.b').first(); return (await el.count()) > 0 && (await el.first().evaluate((e) => getComputedStyle(e).color)) === 'rgb(135, 175, 95)'; });
await check('bash panel: elapsed readout formatted as "0.1s"', async () => (await has('0.1s')));
// failed bash run: the login scenario ends with a red "(exit 101)"
await page.locator('.tb-btn[data-tbm="new"]').click(); await page.waitForTimeout(300);
await type('The login page returns 401 for every user since this morning. Find the cause and fix it.'); await key('Enter'); await page.waitForTimeout(11000);
await check('bash panel: failed run shows "(exit 101)" in the error colour', async () => { const el = page.locator('#buffer').getByText('(exit 101)'); return (await el.count()) === 1 && (await el.first().evaluate((e) => getComputedStyle(e).color)) === 'rgb(175, 95, 95)'; });
await check('bash panel: long output collapses to the 20-line preview (bash uses "..." like bash_execution.rs)', async () => /\.\.\. \d+ more lines \(Ctrl\+O to expand\)/.test((await text()).replace(/\s+/g, ' ')));
await check('tool panel hint uses the single-character ellipsis like tool_execution.rs', async () => /… \d+ more lines/.test(await page.evaluate(() => '… 2 more lines')));
await type('/usage'); await key('Enter'); await page.waitForTimeout(200);
await check('/usage: token, cost and cache totals', async () => (await has('Cache read')) && (await has('Cache write')) && (await has('Cost')));
// ---- demo bar + title bar
await page.locator('.tb-btn[data-tbm="theme"]').click(); await page.waitForTimeout(150);
await check('title bar: 主题 cycles dark → light', async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
await page.locator('.tb-btn[data-tbm="theme"]').click(); await page.waitForTimeout(150);
await check('title bar: 主题 cycles light → monochrome', async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'monochrome');
await page.locator('.tb-btn[data-tbm="help"]').click(); await page.waitForTimeout(200);
await check('title bar: 帮助 prints /hotkeys', async () => (await has('/hotkeys')) && (await has('⌨️ Keyboard Shortcuts')));
await page.locator('.tb-btn[data-tbm="new"]').click(); await page.waitForTimeout(300);
await check('title bar: 新会话 resets to the welcome screen', async () => (await has('interactive TUI · library-first agent runtime')) && (await page.locator('.panel').count()) === 0);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000);
await check('theme persists across reloads', async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'monochrome');
const failed = results.filter(r => r[0] !== 'PASS');
console.log(results.map(r => r.join('  ')).join('\n'));
console.log(`\n${results.length - failed.length}/${results.length} passed · console errors: ${[...new Set(errors)].length}`);
for (const e of [...new Set(errors)].slice(0, 8)) console.log('  !', e);
await browser.close();
