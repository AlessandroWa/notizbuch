// Test „Fensterbänke aufmessen“: Ausführung, Maße, Kanten, Wassernase, Summen, Text, PDF, Speichern.
// node test/fensterbank.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const p = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })).newPage();
p.setDefaultTimeout(8000);
const logs = []; p.on('pageerror', e => logs.push(e.message)); p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await p.goto(server.url); await p.waitForSelector('.baum-zeile');
await p.click('[data-a=neu]');
pruefe((await p.locator('.menue button').allInnerTexts()).slice(0, 2).join('|') === 'Aufmaß Fliesen|Fensterbänke aufmessen', 'Eintrag im Menü „Neu“ unter Aufmaß Fliesen');
await p.click('.menue [data-k=fensterbank]'); await p.waitForSelector('.fb');
const gr = n => p.locator('.fb-gr').nth(n), bank = (g, n) => gr(g).locator('.fb-bank').nth(n);
const fuelle = async (b, raum, stk, l, br) => { await b.locator('[data-f=raum]').fill(raum); await b.locator('[data-f=stk]').fill(stk); await b.locator('[data-f=l]').fill(l); await b.locator('[data-f=b]').fill(br); };
const summe = async () => (await p.locator('.am-sum').innerText()).replace(/\s+/g, ' ');

// Innen
pruefe(!(await p.locator('[data-a=nase]').count()), 'Innen: keine Wassernase');
await gr(0).locator('[data-a=wahl-material][data-v=Marmor]').click(); await gr(0).locator('[data-gf=material]').fill('Marmor Carrara');
await gr(0).locator('[data-a=wahl-oberflaeche][data-v=poliert]').click(); await gr(0).locator('[data-a=wahl-staerke][data-v="2"]').click();
await fuelle(bank(0, 0), 'Küche', '2', '1,255', '0,22');
await bank(0, 0).locator('[data-v=vk]').click(); await bank(0, 0).locator('[data-v=rk]').click();
pruefe((await bank(0, 0).locator('.fb-info').innerText()) === '2,51 lfm · 0,552 m²', 'Küche: 2 x 1,255 x 0,22 = 2,51 lfm, 0,552 m²');
await p.press('.fb-bank [data-f=b]', 'Enter');
pruefe(await gr(0).locator('.fb-bank').count() === 2 && await p.evaluate(() => document.activeElement.dataset.f) === 'raum' && await bank(0, 1).locator('[data-f=b]').inputValue() === '0,22' && await bank(0, 1).locator('.am-c.an').count() === 2, 'Enter nach der Breite: neue Bank mit gleicher Breite und gleichen Kanten');
await fuelle(bank(0, 1), 'Bad', '1', '', '0,22');
pruefe((await bank(0, 1).locator('.fb-info').innerText()).includes('Länge fehlt') && (await summe()).includes('fehlt noch ein Maß'), 'Fehlendes Maß wird gemeldet');
await bank(0, 1).locator('[data-f=l]').fill('0.90'); await bank(0, 1).locator('[data-v=rk]').click(); await bank(0, 1).locator('[data-v=lk]').click();
let s = await summe();
pruefe(/INNEN · MARMOR CARRARA · POLIERT · 2 CM STARK/.test(s) && /Fensterbänke 3 Stk Länge gesamt 3,41 lfm Fläche 0,75 m² Kante VK 3,41 lfm Kante RK 0,44 lfm Kante LK 0,22 lfm/.test(s), 'Summe Innen: 3 Stk, 3,41 lfm, 0,75 m², Kanten VK 3,41 / RK 0,44 / LK 0,22');

// Außen
await p.click('[data-a=gr-neu]');
pruefe(await gr(1).locator('[data-a=ort][data-v=aussen].an').count() === 1 && await gr(1).locator('[data-a=nase]').count() === 3, 'Außen: Wassernase unten, Kopf links, Kopf rechts');
await gr(1).locator('[data-a=wahl-material][data-v=Granit]').click(); await gr(1).locator('[data-a=wahl-oberflaeche][data-v=geflammt]').click(); await gr(1).locator('[data-gf=staerke]').fill('3,5');
await fuelle(bank(1, 0), 'Wohnen Süd', '1', '2,00', '0,30');
for (const v of ['vk', 'unten', 'links', 'rechts']) await bank(1, 0).locator(`[data-v=${v}]`).click();
s = await summe();
pruefe(/AUSSEN|AUßEN/.test(s) && /Wassernase unten 2,00 lfm Wassernase Kopf links 0,30 lfm Wassernase Kopf rechts 0,30 lfm/.test(s) && /GESAMT Fensterbänke 4 Stk Länge gesamt 5,41 lfm/.test(s), 'Summe Außen mit Wassernasen und Gesamt 4 Stk, 5,41 lfm');
await gr(1).locator('[data-a=ort][data-v=innen]').click();
pruefe(!(await summe()).includes('Wassernase') && !(await p.locator('[data-a=nase]').count()), 'Auf Innen gestellt: Wassernase zählt nicht');
await gr(1).locator('[data-a=ort][data-v=aussen]').click();

// Einheit
await p.click('[data-a=einheit][data-v=cm]');
pruefe(await bank(0, 0).locator('[data-f=l]').inputValue() === '125,5' && await bank(0, 0).locator('[data-f=b]').inputValue() === '22' && await summe() === s, 'Umschalten auf cm rechnet um (125,5 x 22), Summen bleiben gleich');
await bank(0, 1).locator('[data-f=l]').fill('0,90');
pruefe((await bank(0, 1).locator('.fb-info').innerText()).includes('Maß prüfen'), 'Verwechselte Einheit wird gemeldet');
await bank(0, 1).locator('[data-f=l]').fill('90');

// Text
await p.fill('.am-sonst', 'Montage KW 3');
await p.click('[data-a=kopieren]'); const t = await p.evaluate(() => navigator.clipboard.readText()); await p.click('.dlg .primaer');
pruefe(t.includes('1. Küche: 2 Stk 125,5 cm x 22 cm | Kanten: VK, RK') && t.includes('Außen · Granit · geflammt · 3,5 cm stark') && t.includes('| Wassernase: unten, Kopf links, Kopf rechts') && t.includes('Bemerkung: Montage KW 3'), 'Text kopiert');
// PDF
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=export]')]);
const pdf = fs.readFileSync(await dl.path(), 'latin1');
pruefe(pdf.startsWith('%PDF') && /\/Count 1\b/.test(pdf), 'PDF erstellt (1 Seite)');
if (process.env.SHOT_DIR) {
  await p.screenshot({ path: process.env.SHOT_DIR + '/fb-oben.png' });
  await gr(1).scrollIntoViewIfNeeded(); await p.locator('.am-main').evaluate(e => e.scrollTop = 1e5); await p.emulateMedia({ colorScheme: 'dark' }); await p.screenshot({ path: process.env.SHOT_DIR + '/fb-unten.png' }); await p.emulateMedia({ colorScheme: 'light' });
}
// Speichern, viele Bänke über mehrere Seiten
await p.click('[data-a=back]'); await p.waitForSelector('.karte'); await p.reload(); await p.waitForSelector('.karte');
await p.waitForSelector('.karte img:not([hidden])');
await p.click('.karte .karte-bild'); await p.waitForSelector('.fb');
pruefe(await bank(0, 0).locator('[data-f=raum]').inputValue() === 'Küche' && await bank(1, 0).locator('.am-c.an').count() === 4, 'Nach dem Neuladen alles noch da, Vorschaubild vorhanden');
const [anz, bilder] = await p.evaluate(async () => {
  const { seiten } = await import('./js/fensterbank.js'); const { state } = await import('./js/store.js');
  const n = [...state.notes.values()].find(x => x.art === 'fensterbank'), d = structuredClone(n.fensterbank);
  const a = await seiten(n.title, 'Auftrag › Test', d); const viel = structuredClone(d); for (let i = 0; i < 40; i++) viel.gruppen[0].baenke.push({ ...viel.gruppen[0].baenke[0], id: 'x' + i });
  return [(await seiten('x', '', viel)).length, a.map(c => c.toDataURL())];
});
pruefe(anz === 3, '42 Fensterbänke laufen sauber auf weitere Seiten (' + anz + ')');
if (process.env.SHOT_DIR) fs.writeFileSync(process.env.SHOT_DIR + '/fb-pdf.png', Buffer.from(bilder[0].split(',')[1], 'base64'));
await bank(0, 1).locator('[data-a=bank-weg]').click(); await p.click('.dlg .gefahr'); await p.waitForTimeout(200);
pruefe(await gr(0).locator('.fb-bank').count() === 1, 'Fensterbank entfernt');
if (process.env.SHOT_DIR) { const h = await (await browser.newContext({ ...devices['iPhone 14'] })).newPage(); await h.goto(server.url); await h.waitForSelector('[data-a=neu]'); await h.tap('[data-a=neu]'); await h.tap('.menue [data-k=fensterbank]'); await h.waitForSelector('.fb'); await h.tap('[data-a=ort][data-v=aussen]'); await h.screenshot({ path: process.env.SHOT_DIR + '/fb-handy.png', fullPage: true }); }
pruefe(!logs.length, 'keine Fehler ' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
