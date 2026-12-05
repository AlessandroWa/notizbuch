// Test Blättern im Editor: Pfeil rechts = nächste Notiz im Ordner, links = vorherige, an den Enden kein Pfeil.
// node test/blaettern.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
const logs = [];
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');
await page.click('.baum-zeile:has-text("Auftrag") .nm');
for (const t of ['Eins', 'Zwei', 'Drei']) {
  await page.click('[data-a=neu]'); await page.click('.menue [data-k="notiz:liniert"]');
  await page.waitForSelector('.ed-page canvas.base');
  await page.fill('.ed-title', t); await page.press('.ed-title', 'Enter');
  await page.click('[data-a=back]'); await page.waitForSelector(`.karte:has-text("${t}")`);
}
const reihe = await page.locator('.karte .karte-text b').allInnerTexts();
await page.click(`.karte:has-text("${reihe[0]}") .karte-bild`);
await page.waitForSelector('.ed-page canvas.base');
const titel = () => page.inputValue('.ed-title');
pruefe(await titel() === reihe[0] && !(await page.locator('.ed-blaettern.zurueck').count()) && await page.locator('.ed-blaettern.weiter').isVisible(), 'erste Notiz: nur Pfeil rechts');
await page.click('.ed-blaettern.weiter');
await page.waitForFunction(t => document.querySelector('.ed-title')?.value === t, reihe[1]);
pruefe(true, 'Pfeil rechts → ' + reihe[1]);
await page.click('.ed-blaettern.weiter');
await page.waitForFunction(t => document.querySelector('.ed-title')?.value === t, reihe[2]);
pruefe(!(await page.locator('.ed-blaettern.weiter').count()) && await page.locator('.ed-blaettern.zurueck').isVisible(), 'letzte Notiz: nur Pfeil links');
await page.click('.ed-blaettern.zurueck');
await page.waitForFunction(t => document.querySelector('.ed-title')?.value === t, reihe[1]);
pruefe(true, 'Pfeil links → ' + reihe[1]);
await page.click('[data-a=back]');
await page.waitForSelector('h1:has-text("Auftrag")', { timeout: 3000 }).catch(() => {});
pruefe(await page.locator('h1:has-text("Auftrag")').count() === 1, 'Zurück führt in den Ordner');
pruefe(!logs.length, 'keine Fehler in der Konsole' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
