// Test Löschen-Knopf im Editor: ohne Nachfrage in den Papierkorb, zurück zum Ordner, Rückgängig holt sie zurück.
// node test/editorloeschen.mjs  (braucht Playwright)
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
const daten = () => page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = s => new Promise(r => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  const x = { notes: await alle('notes'), korb: await alle('papierkorb') }; d.close(); return x;
});

await page.click('.baum-zeile:has-text("Auftrag") .nm');
await page.click('[data-a=neu]'); await page.click('.menue [data-k="notiz:liniert"]');
await page.waitForSelector('.ed-page canvas.base');
await page.fill('.ed-title', 'Wegwerf'); await page.press('.ed-title', 'Enter');
await page.evaluate(() => {
  const v = document.querySelector('.ed-view');
  const ev = (t, x) => v.dispatchEvent(new PointerEvent(t, { pointerType: 'pen', pointerId: 3, clientX: x, clientY: 300, pressure: .5, bubbles: true, cancelable: true }));
  ev('pointerdown', 200); for (let i = 1; i < 15; i++) ev('pointermove', 200 + i * 10); ev('pointerup', 350);
});
await page.waitForTimeout(300);
pruefe(await page.locator('.ed-bar [data-a=loeschen]').isVisible(), 'Löschen-Knopf oben sichtbar');
await page.click('.ed-bar [data-a=loeschen]');
await page.waitForSelector('#rueckgaengig.sichtbar');
pruefe(!(await page.locator('dialog[open]').count()), 'keine Nachfrage');
pruefe(await page.locator('h1:has-text("Auftrag")').count() === 1 && !(await page.locator('.ed').count()), 'zurück im Ordner Auftrag');
let d = await daten();
pruefe(!d.notes.some(n => n.title === 'Wegwerf') && d.korb.length === 1, 'Notiz liegt im Papierkorb');
await page.click('#rueckgaengig button');
await page.waitForSelector('.karte:has-text("Wegwerf")');
d = await daten();
pruefe(d.notes.some(n => n.title === 'Wegwerf') && d.korb.length === 0, 'Rückgängig holt sie zurück');
pruefe(!logs.length, 'keine Fehler in der Konsole' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
