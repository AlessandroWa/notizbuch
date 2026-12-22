// Test Aufmaß: Ablagen in lfm, Fensterbänke, Silikonfuge, Reihenfolge der Bereiche, „in Rechnung übernommen“.
// node test/aufmass-rechnung.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
page.setDefaultTimeout(8000);
const logs = []; page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url); await page.waitForSelector('.baum-zeile');

// 1. Rechnen
const [abl, fb] = await page.evaluate(async () => {
  const { rechne, rechneZeile } = await import('./js/aufmass.js');
  const soll = [['1,20x0,20', .24, 1.2], ['0,20x1,20', .24, 1.2], ['(1,20x0,20)', .24, 1.2], ['(1,20x0,20) als Ablage', .24, 1.2], ['2x1,20x0,20', .48, 2.4], ['1,20x0,20x2', .48, 2.4], ['2x(1,20x0,20)', .48, 2.4],
    ['2x(1,20x0,20+0,80x0,20)', .8, 4], ['(1,20+0,80)x0,20', .4, 2], ['1,20x0,20+0,80x0,20', .4, 2], ['1x0,20', .2, 1], ['2x1x0,20', .4, 2], ['-0,30x0,20', -.06, -.3], ['1,20x0,20-0,30x0,20', .18, .9], ['-(1,20x0,20)', -.24, -1.2]];
  const bank = [['1,20', 1.2], ['3x1,20', 3.6], ['1,20x0,25', 1.2], ['2x1,20x0,25 Küche', 2.4], ['1,20+0,90', 2.1], ['2', 2], ['-1,20', -1.2], ['2x(1,20+0,80)', 4], ['(1,20x0,25)', 1.2]];
  return [soll.map(([t, w, l]) => { const e = rechne(t); return e.wert === w && e.lfm === l ? '' : `${t}: ${e.wert} / ${e.lfm} statt ${w} / ${l}`; }).filter(Boolean),
    bank.map(([t, l]) => { const e = rechneZeile('fensterbank', t); return e.wert === l ? '' : `${t}: ${e.wert} statt ${l}`; }).filter(Boolean)];
});
pruefe(!abl.length, 'Ablagen: Fläche und lfm in allen Schreibweisen ' + abl.join(' · '));
pruefe(!fb.length, 'Fensterbänke: Stückzahl x Länge, Tiefe zählt nicht ' + fb.join(' · '));

// 2. Bad: Zähler unter dem Dichtband, Silikonfuge zuschaltbar
await page.click('[data-a=neu]'); await page.click('.menue [data-k=aufmass]'); await page.waitForSelector('.am-main');
const tippe = (pos, nr, t) => page.locator(`[data-pos=${pos}] .am-f`).nth(nr).fill(t);
const ok = async () => { await page.click('.am-dlg .primaer'); await page.waitForSelector('.am-dlg', { state: 'detached' }); };
pruefe(await page.evaluate(() => { const n = document.querySelector('[data-pos=dichtband]').nextElementSibling; return [...n.querySelectorAll('[data-stk]')].map(x => x.dataset.stk).join() === 'dichtecken,manschetten' && document.querySelectorAll('[data-stk=bohrloecher]').length === 1; }), 'Dichtecken und Manschetten direkt unter dem Dichtband');
pruefe(!(await page.locator('[data-pos=silikon]').count()) && !(await page.locator('.am-sum').innerText()).includes('Silikon'), 'Silikonfuge zuerst nicht dabei');
await page.click('[data-a=opt-an]'); await tippe('silikon', 0, '2x2,50+1,80');
pruefe(/Silikonfuge\s*6,80 lfm/.test(await page.locator('.am-sum').innerText()), 'Silikonfuge zugeschaltet: 6,80 lfm');
await page.click('[data-a=opt-weg]'); await page.click('.dlg .gefahr');
await page.waitForSelector('[data-pos=silikon]', { state: 'detached' });
pruefe(await page.locator('[data-a=opt-an]').count() === 1, 'Silikonfuge wieder entfernt');

// 3. Abhaken
await tippe('wand', 0, '2,00x2,50'); await tippe('boden', 0, '2,00x1,50');
const stand = () => page.locator('.am-r.aktiv .am-stand').innerText();
pruefe(await stand() === '0 / 4', 'Stand 0 / 4 (nur Positionen mit Wert zählen)');
await page.click('[data-a=haken][data-k=boden]');
pruefe(await page.getAttribute('[data-a=haken][data-k=boden]', 'aria-checked') === 'true' && await stand() === '1 / 4', 'Bodenfliesen abgehakt: 1 / 4');
await page.click('[data-a=haken][data-k=voranstrich]');
pruefe(!(await page.locator('.menue').count()) && await stand() === '2 / 4', 'Haken am Voranstrich öffnet nicht das Menü „von Hand“');
await tippe('boden', 0, '2,00x1,60');
const sum = await page.locator('.am-sum').innerText();
pruefe(await stand() === '0 / 4' && /geändert, in Rechnung: 3,00 m²/.test(sum) && /geändert, in Rechnung: 8,00 m²/.test(sum), 'Maß geändert → Haken weg, alter Rechnungswert steht dabei');
await page.click('[data-a=haken-alle]');
pruefe((await stand()).includes('fertig'), '„alle abhaken“ → fertig');
const alsText = await page.evaluate(async () => { const { alsText, neuesAufmass } = await import('./js/aufmass.js'); const a = neuesAufmass(); a.raeume[0].zeilen.boden[0].t = '2x1,5'; a.raeume[0].uebernommen = { boden: 3 }; return alsText('T', '', a); });
pruefe(!/✓|übernommen|geändert/.test(alsText), 'Haken stehen nicht im kopierten Text');
await page.click('.am-r [data-a=raum-menue]'); await page.click('.menue [data-k=kopie]');
pruefe(await stand() === '0 / 4', 'Kopierter Raum ist noch nicht in der Rechnung');

// 4. Reihenfolge: Wohnungen nach Nummer, Treppenhaus, Innenfensterbänke, ohne
const anlegen = async (typ, bereich, nr) => {
  await page.click('[data-a=raum-neu]'); await page.click(`.am-dlg [data-dt=typ][data-v=${typ}]`);
  if (bereich != null) await page.click(`.am-dlg [data-dt=bereich][data-v="${bereich}"]`);
  if (nr) await page.fill('.am-dlg-whg', nr);
  await ok();
};
await anlegen('fenster');
await tippe('fensterbank', 0, '3x1,20'); await tippe('gehrung', 0, '1,20');
pruefe((await page.locator('.am-r.aktiv small').innerText()).includes('3,60 lfm') && (await page.locator('.am-pos-kopf b').allInnerTexts()).join('|') === 'Fensterbänke|Gehrung (Jolly)|Sonstiges', 'Fensterbänke: 3x1,20 = 3,60 lfm, Gehrung (Jolly)');
await anlegen('treppe'); await anlegen('bad', 'neu', '10'); await anlegen('bad', 'neu', '2'); await anlegen('bad', 'neu', 'WE 2a'); await anlegen('raum', 'neu', '1');
const gr = (await page.locator('.am-we').allInnerTexts()).map(t => t.trim()).join('|');
pruefe(gr === 'WOHNUNG 1|WOHNUNG 2|WE 2A|WOHNUNG 10|TREPPENHAUS|INNENFENSTERBÄNKE|OHNE ZUORDNUNG', 'Automatisch sortiert: ' + gr);
await page.click('[data-a=raum-neu]');
const chips = await page.locator('.am-dlg [data-dt=whg]').allInnerTexts();
pruefe(chips.join('|') === 'Wohnung 1|Wohnung 2|WE 2a|Wohnung 10', 'Auch im Dialog sortiert');
await page.click('.am-dlg [data-dt=typ][data-v=fenster]');
pruefe(await page.locator('.am-dlg [data-dt=bereich]').count() === 1, 'Fensterbänke immer im Bereich Innenfensterbänke');
await page.click('.am-dlg [data-dt=typ][data-v=raum]');
pruefe(await page.locator('.am-dlg [data-dt=bereich][data-v=""].an').count() === 1, 'Zurück auf Raum: Bereich wieder frei wählbar');
await page.click('.am-dlg [data-x=abbrechen]');

// 5. Bleibt gespeichert
await page.click('[data-a=back]'); await page.waitForSelector('.karte'); await page.reload(); await page.waitForSelector('.karte');
await page.click('.karte .karte-bild'); await page.waitForSelector('.am-main');
pruefe((await page.locator('.am-stand').allInnerTexts()).some(t => t.includes('fertig')), 'Haken bleiben nach dem Neuladen');
if (process.env.SHOT_DIR) { await page.click('.am-r:has(.am-stand.fertig) .am-r-name'); await tippe('boden', 0, '2,00x1,70'); await page.click('[data-a=haken][data-k=boden]'); await page.screenshot({ path: process.env.SHOT_DIR + '/rechnung-hell.png' }); await page.emulateMedia({ colorScheme: 'dark' }); await page.screenshot({ path: process.env.SHOT_DIR + '/rechnung-dunkel.png' }); }
pruefe(!logs.length, 'keine Fehler' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
