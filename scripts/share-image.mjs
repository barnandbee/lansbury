// Draws the picture that WhatsApp and friends show for a link to the site: public/share-2026.jpg.
// Run it again when the headline changes, with the built site being served:
//   npm run build && npx vite preview --port 4173
//   node scripts/share-image.mjs [address] [output file]
// Needs Playwright (npm install --no-save playwright), which the site itself doesn't use.
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [address = 'http://localhost:4173/', output = 'public/share-2026.jpg'] = process.argv.slice(2);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.route(/spotify/, (r) => r.abort());
await page.addInitScript(() => localStorage.setItem('lansbury-theme', 'light'));
await page.goto(address);
await page.waitForSelector('.front__headline');
await page.addStyleTag({ content: `
  .share { position: fixed; inset: 0; z-index: 99; box-sizing: border-box; padding: 34px 56px; background: var(--paper); color: var(--ink); text-align: center; }
  .share p { margin: 0; font-family: var(--label); font-weight: 500; text-transform: uppercase; letter-spacing: 0.06em; }
  .share__ear { font-size: 25px; color: var(--ink-2); }
  .share__name { margin: 2px 0 20px; font: 900 107px/1.12 var(--display); letter-spacing: -0.01em; white-space: nowrap; }
  .share__date { padding: 11px 0; border-top: 6px double var(--rule); border-bottom: 2px solid var(--rule); font-size: 28px; }
  .share__row { display: flex; align-items: center; justify-content: space-between; gap: 34px; margin-top: 26px; text-align: left; }
  .share__headline { margin: 0; font: 900 80px/1.05 var(--display); text-wrap: balance; }
  .share .burst { flex: none; float: none; margin: 0; width: 248px; }
  .share .burst__words { font-size: 30px; }
` });
await page.evaluate(() => {
  const add = (parent, tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const card = add(document.body, 'div', 'share', '');
  add(card, 'p', 'share__ear', 'In honour of Dame Angela Lansbury');
  add(card, 'div', 'share__name', 'The Lansbury Gazette');
  add(card, 'p', 'share__date', document.getElementById('dateline').textContent);
  const row = add(card, 'div', 'share__row', '');
  add(row, 'h2', 'share__headline', document.querySelector('.front__headline').textContent);
  const sticker = document.querySelector('.burst');
  if (sticker) row.append(sticker);
});
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: output, type: 'jpeg', quality: 88 });
await browser.close();
