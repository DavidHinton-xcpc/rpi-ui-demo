// Bilingual acceptance for the demo pages: shared language state + per-page toggles.
// usage: node tools/verify-i18n.mjs [baseUrl]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_DIR ?? '/home/xiachen/playwright/node_modules/playwright');
const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const base = process.argv[2] ?? 'http://127.0.0.1:8766/rpi-ui-demo';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const checks = [];
const check = async (name, fn) => { const ok = await fn(); checks.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name); if (!ok) process.exitCode = 1; };
const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');

await page.goto(`${base}/index.html`, { waitUntil: 'load' });
await page.evaluate(() => localStorage.removeItem('rpi-demo-lang'));
await page.reload({ waitUntil: 'load' });
await check('index: default Chinese copy', async () => (await text()).includes('安装之前，先试一试'));
await page.locator('#langs button[data-lang="en"]').click(); await page.waitForTimeout(200);
await check('index: EN switch translates the page and persists', async () => (await text()).includes('Try it before you install') && await page.evaluate(() => localStorage.getItem('rpi-demo-lang') === 'en'));

await page.goto(`${base}/tui/index.html`, { waitUntil: 'load' }); await page.waitForTimeout(400);
await check('tui: shared language state is applied', async () => (await page.locator('#play').innerText()) === 'Play' && (await page.locator('#langBtn').innerText()) === '中文');
await page.locator('#langBtn').click(); await page.waitForTimeout(400);
await check('tui: toggle returns to Chinese', async () => (await page.locator('#play').innerText()) === '播放' && (await page.locator('#newBtn').innerText()) === '新会话');

await page.goto(`${base}/workrpi/index.html`, { waitUntil: 'load' }); await page.waitForTimeout(400);
await page.evaluate(() => { localStorage.removeItem('rpi-demo-wp-lang'); localStorage.setItem('rpi-demo-lang', 'en'); }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
await check('workrpi: shared language state translates the shell', async () => (await text()).includes('New Conversation') && (await page.locator('#play').innerText()) === 'Play');
await page.locator('#langBtn').click(); await page.waitForTimeout(400);
await check('workrpi: toggle returns to Chinese', async () => (await text()).includes('新对话') && (await page.locator('#play').innerText()) === '播放');

console.log(`\n${checks.filter(Boolean).length}/${checks.length} passed`);
await browser.close();
