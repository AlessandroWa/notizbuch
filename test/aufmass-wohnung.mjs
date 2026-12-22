// Test Aufmaß im Mehrfamilienhaus: Wohnung + Geschoss je Raum, Gruppen, Wohnung kopieren, Summen, Text.
// node test/aufmass-wohnung.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const logs = []; page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url); await page.waitForSelector('.baum-zeile');
await page.click('[data-a=neu]'); await page.click('.menue [data-k=aufmass]'); await page.waitForSelector('.am-main');
const ok = async () => { await page.click('.dlg .primaer'); await page.waitForTimeout(150); };
const tippe = (pos, nr, t) => page.locator(`[data-pos=${pos}] .am-f`).nth(nr).fill(t);

pruefe(!(await page.locator('.am-we').count()), 'Ohne Wohnung: Liste wie bisher, keine Gruppen');
const dlgOk = async () => { await page.click('.am-dlg .primaer'); await page.waitForTimeout(150); };
await page.click('.am-raumname'); await page.click('.am-dlg [data-dt=bereich][data-v=neu]');
pruefe(await page.inputValue('.am-dlg-whg') === '1', 'Neue Wohnung: Nummer 1 vorgeschlagen');
await page.click('.am-dlg [data-dt=gs][data-v=EG]'); await dlgOk();
await tippe('wand', 0, '2,00x2,50'); await tippe('boden', 0, '2,00x1,50');
pruefe(await page.locator('.am-we').first().innerText() === 'WOHNUNG 1 · EG', 'Gruppe „Wohnung 1 · EG“');
// neuer Raum übernimmt Wohnung
await page.click('[data-a=raum-neu]');
pruefe(await page.locator('.am-dlg [data-dt=whg].an').innerText() === 'Wohnung 1 · EG', 'Neuer Raum: Wohnung 1 · EG vorgewählt');
await page.click('.am-dlg [data-dt=typ][data-v=raum]'); await dlgOk();
await tippe('boden', 0, '4,00x1,00');
// Treppenlauf aus einer Wohnung heraus → landet im Treppenhaus
await page.click('[data-a=raum-neu]'); await page.click('.am-dlg [data-dt=typ][data-v=treppe]');
pruefe(await page.locator('.am-dlg [data-dt=bereich][data-v=treppe].an').count() === 1 && await page.locator('.am-dlg [data-dt=bis]').count() > 0, 'Treppenlauf wechselt automatisch in den Bereich Treppenhaus (mit von → bis)');
await page.click('.am-dlg [data-x=abbrechen]');
// Raum ohne Zuordnung
await page.click('[data-a=raum-neu]'); await page.click('.am-dlg [data-dt=bereich][data-v=""]'); await page.click('.am-dlg [data-dt=typ][data-v=raum]');
await page.fill('.am-dlg-name', 'Kellerflur'); await dlgOk();
await tippe('boden', 0, '10');
pruefe((await page.locator('.am-we').allInnerTexts()).join('|') === 'WOHNUNG 1 · EG|OHNE ZUORDNUNG', 'Gruppen: Wohnung 1 und „Ohne Zuordnung“');
// Wohnung kopieren
await page.click('.am-we:has-text("Wohnung 1") [data-a=whg-menue]'); await page.click('.menue [data-k=kopie]');
pruefe(await page.inputValue('.dlg input') === '2', 'Nächste Nummer wird vorgeschlagen (2)');
await ok(); await page.fill('.dlg input', '1. OG'); await ok();
const gr = await page.locator('.am-we').allInnerTexts();
pruefe(gr.join('|') === 'WOHNUNG 1 · EG|WOHNUNG 2 · 1. OG|OHNE ZUORDNUNG', 'Wohnung 2 · 1. OG kopiert: ' + gr.join(', '));
pruefe(await page.locator('.am-r').count() === 5 && await page.inputValue('[data-pos=wand] .am-f >> nth=0') === '2,00x2,50', 'Räume samt Maßen kopiert');
const sum = await page.locator('.am-sum').innerText();
pruefe(/SUMME WOHNUNG 2 · 1\. OG[\s\S]*Bodenfliesen\s*7,00 m²/.test(sum) && /GESAMT HAUS[\s\S]*Bodenfliesen\s*24,00 m²/.test(sum), 'Summe Wohnung 2 = 7,00 m², Gesamt Haus = 24,00 m²');
// Text
await page.click('[data-a=kopieren]');
const text = await page.evaluate(() => navigator.clipboard.readText()); await page.click('.dlg .primaer');
pruefe(text.includes('=== Wohnung 1 · EG ===') && text.includes('Summe Wohnung 2 · 1. OG') && text.includes('=== Ohne Zuordnung ===') && text.includes('Gesamt Haus'), 'Text mit Wohnungen, Zwischensummen und Gesamt Haus');
// Nummer ändern für alle Räume der Wohnung
await page.click('.am-we:has-text("Wohnung 2") [data-a=whg-menue]'); await page.click('.menue [data-k=aendern]');
await page.fill('.dlg input', 'WE 2a'); await ok(); await ok();
pruefe((await page.locator('.am-we').allInnerTexts()).includes('WE 2A · 1. OG'), 'Nummer für die ganze Wohnung geändert (freier Text „WE 2a“)');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a=export]')]);
pruefe(fs.readFileSync(await dl.path(), 'latin1').startsWith('%PDF'), 'PDF erstellt');
if (process.env.SHOT_DIR) {
  await page.screenshot({ path: process.env.SHOT_DIR + '/aufmass-whg.png' });
  const u = await page.evaluate(async () => { const { seiten } = await import('./js/aufmass.js'); const st = await import('./js/store.js'); const n = [...st.state.notes.values()].find(x => x.art === 'aufmass'); const s = await seiten(n.title, 'MFH', n.aufmass); return s.map(c => c.toDataURL('image/png')); });
  u.forEach((d, i) => fs.writeFileSync(process.env.SHOT_DIR + `/aufmass-whg-pdf${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
}
// Erneut öffnen: „+ Raum“ darf nur EIN Fenster öffnen (früher sammelten sich Klick-Empfänger)
await page.click('[data-a=back]'); await page.waitForSelector('.karte');
for (let i = 0; i < 2; i++) { await page.click('.karte .karte-bild'); await page.waitForSelector('.am-main'); if (i === 0) { await page.click('[data-a=back]'); await page.waitForSelector('.karte'); } }
await page.click('[data-a=raum-neu]'); await page.waitForTimeout(300);
pruefe(await page.locator('dialog.am-dlg').count() === 1, 'Nach mehrmaligem Öffnen geht „Neuer Raum“ nur einmal auf');
await page.click('.am-dlg [data-x=abbrechen]');
pruefe(!logs.length, 'keine Fehler' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
