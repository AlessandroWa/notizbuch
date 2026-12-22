// Test Teilen am iPad: nach dem Versenden bleibt kein Fenster stehen, auch nicht nach mehrmaligem Öffnen oder doppeltem Tippen.
// node test/teilen.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], acceptDownloads: true });
await ctx.addInitScript(() => {
  window.geteilt = 0; window.teilFehler = null;
  Object.defineProperty(navigator, 'canShare', { value: () => true });
  Object.defineProperty(navigator, 'share', { value: async () => { window.geteilt++; if (window.teilFehler) { await new Promise(r => setTimeout(r, window.teilFehler.nach)); throw new DOMException('x', window.teilFehler.name); } } });
});
const p = await ctx.newPage(); p.setDefaultTimeout(8000);
let geladen = 0; p.on('download', () => geladen++);
await p.goto(server.url); await p.waitForSelector('.baum-zeile');
const teile = async () => { await p.tap('.dlg [data-x=ok]:has-text("Teilen")'); await p.waitForTimeout(400); };
const offen = () => p.locator('dialog[open]').count();

await p.tap('[data-a=neu]'); await p.tap('.menue [data-k=aufmass]'); await p.waitForSelector('.am-main');
for (let i = 0; i < 2; i++) { await p.tap('[data-a=back]'); await p.waitForSelector('.karte'); await p.tap('.karte .karte-bild'); await p.waitForSelector('.am-main'); }
await p.tap('[data-a=export]'); await teile();
pruefe(await offen() === 0 && await p.evaluate(() => window.geteilt) === 1, 'Aufmaß dreimal geöffnet, einmal geteilt: kein Fenster bleibt stehen');
pruefe(await p.locator('#hinweis.sichtbar').innerText() === 'Geteilt', 'Hinweis „Geteilt“');
await p.tap('[data-a=back]'); await p.waitForSelector('.karte');

await p.tap('[data-a=neu]'); await p.tap('.menue [data-k="notiz:liniert"]'); await p.waitForSelector('.ed-page canvas.base');
await p.evaluate(() => { window.geteilt = 0; const b = document.querySelector('.ed [data-a=export]'); b.click(); b.click(); });
await teile();
pruefe(await offen() === 0 && await p.evaluate(() => window.geteilt) === 1, 'Notiz: doppelt getippt, trotzdem nur ein Fenster');
await p.evaluate(() => { window.teilFehler = { name: 'DataError', nach: 1300 }; });
await p.tap('[data-a=export]'); await teile(); await p.waitForTimeout(1300);
pruefe(await offen() === 0 && geladen === 0, 'App meldet nach dem Versenden einen Fehler: kein zweites Angebot');
await p.evaluate(() => { window.teilFehler = { name: 'NotAllowedError', nach: 0 }; });
await p.tap('[data-a=export]'); await teile();
pruefe(geladen === 1, 'Teilen geht gar nicht auf: PDF wird heruntergeladen');
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
