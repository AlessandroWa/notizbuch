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
// Agglo mit Farbe, Kantenbearbeitung, Kopf nur vorne
await p.click('[data-a=gr-neu]');
await gr(2).locator('[data-a=ort][data-v=innen]').click();
pruefe(!(await p.locator('[data-v=Quarzkomposit]').count()) && !(await gr(2).locator('[data-gf=farbe]').count()), 'Quarzkomposit raus, Farbfeld erst bei Agglo');
await gr(2).locator('[data-a=wahl-material][data-v=Agglo]').click(); await gr(2).locator('[data-gf=farbe]').fill('Bianco Venato');
await gr(2).locator('[data-a=wahl-oberflaeche][data-v=poliert]').click(); await gr(2).locator('[data-a=wahl-staerke][data-v="2"]').click();
await gr(2).locator('[data-a=fase]').click(); await gr(2).locator('[data-a=wahl-kante][data-v=poliert]').click();
await fuelle(bank(2, 0), 'Schlafen', '2', '150', '25');
for (const v of ['vk', 'rk', 'lk']) await bank(2, 0).locator(`[data-v=${v}]`).click();
await bank(2, 0).locator('[data-kopf=rk]').fill('3'); await bank(2, 0).locator('[data-kopf=lk]').fill('2,5');
s = await summe();
pruefe(/INNEN · AGGLO BIANCO VENATO · POLIERT · 2 CM STARK Fensterbänke 2 Stk Länge gesamt 3,00 lfm Fläche 0,75 m² Kante VK 3,00 lfm Kante RK 0,06 lfm Kante LK 0,05 lfm/.test(s), 'Agglo mit Farbe; Köpfe nur 3 / 2,5 cm: RK 0,06 lfm, LK 0,05 lfm');
await bank(2, 0).locator('[data-kopf=rk]').fill('30');
pruefe((await bank(2, 0).locator('.fb-info').innerText()).includes('RK prüfen'), 'cm am Kopf größer als die Breite: Hinweis');
await bank(2, 0).locator('[data-kopf=rk]').fill('3');
for (const n of [0, 1]) await gr(n).locator('[data-a=wahl-kante][data-v=poliert]').click();

// PDF: Bestellung und Lieferschein
const pdfHolen = async art => { await p.click('[data-a=export]'); await p.click(`.menue [data-k=${art}]`); };
await pdfHolen('bestellung');
pruefe(/fehlt noch: Name, Ort\. /.test(await p.locator('dialog .dlg-text').innerText()), 'Fehlende Angaben werden vor dem Erstellen gemeldet');
await p.click('dialog [data-x=abbrechen]');
const kunde = { name: 'Familie Muster', ort: 'Musterstadt', strasse: 'Geheimweg 7', plz: '99999', telefon: '0123 456789', hinweis: 'Schlüssel beim Nachbarn', lieferant: 'Steinwerk Beispiel', termin: 'KW 5' };
for (const [k, v] of Object.entries(kunde)) await p.fill(`[data-kunde=${k}]`, v);
await p.fill('.ed-title', 'Muster Geheimweg 7'); await p.locator('.ed-title').blur();
const namen = {};
await p.evaluate(() => { window.dateien = []; const alt = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.dateien.push(this.download); return alt.call(this); }; });
for (const art of ['bestellung', 'lieferschein']) {
  const [dl] = await Promise.all([p.waitForEvent('download'), pdfHolen(art)]);
  const roh = fs.readFileSync(await dl.path()), pdf = roh.toString('latin1') + roh.toString('utf16le') + Buffer.from(roh.subarray(1)).toString('utf16le') + dl.suggestedFilename();
  namen[art] = await p.evaluate(() => window.dateien.at(-1));
  pruefe(pdf.startsWith('%PDF') && (art !== 'bestellung' || !/Geheimweg/.test(pdf)), 'PDF ' + namen[art]);
}
pruefe(/^Bestellung Fensterb.nke Familie Muster Musterstadt\.pdf$/.test(namen.bestellung) && /^Lieferschein/.test(namen.lieferschein), 'Dateinamen nach Dokument und Bauvorhaben');
const texte = await p.evaluate(async () => {
  const { seiten, alsText } = await import('./js/fensterbank.js'); const { state } = await import('./js/store.js');
  const n = [...state.notes.values()].find(x => x.art === 'fensterbank'), aus = {}, alt = CanvasRenderingContext2D.prototype.fillText;
  for (const art of ['', 'bestellung', 'lieferschein']) {
    const t = []; CanvasRenderingContext2D.prototype.fillText = function (z, ...r) { t.push(z); return alt.call(this, z, ...r); };
    const c = await seiten(n.title, 'Auftrag › Geheimordner', n.fensterbank, { art }); CanvasRenderingContext2D.prototype.fillText = alt;
    aus[art || 'allgemein'] = { t: t.join('|'), bild: c.map(x => x.toDataURL()) };
  }
  return { ...aus, text: alsText('T', '', n.fensterbank) };
});
const geheim = /Geheim|99999|0123|Nachbarn/, be = texte.bestellung.t, li = texte.lieferschein.t;
pruefe(!geheim.test(be) && be.includes('Familie Muster, Musterstadt') && be.includes('Steinwerk Beispiel') && be.includes('KW 5'), 'Bestellung: nur Name und Ort, keine Anschrift, kein Telefon, kein Ordner, kein Notiztitel');
pruefe(be.includes('Agglo Bianco Venato') && be.includes('Kantenbearbeitung: gefast und poliert') && be.includes('VK, RK 3 cm, LK 2,5 cm') && !be.includes('…'), 'Bestellung: Material, Kanten und cm vollständig, nichts abgeschnitten');
pruefe(li.includes('Geheimweg 7, 99999 Musterstadt') && li.includes('0123 456789') && li.includes('Schlüssel beim Nachbarn') && li.includes('Unterschrift') && !li.includes('Steinwerk'), 'Lieferschein: volle Anschrift, Telefon, Hinweis, Unterschrift');
pruefe(!/99999|0123|Nachbarn/.test(texte.allgemein.t + texte.text) && texte.text.includes('Bauvorhaben: Familie Muster, Musterstadt'), 'Allgemeines PDF und kopierter Text ohne Anschrift');
if (process.env.SHOT_DIR) for (const art of ['bestellung', 'lieferschein']) texte[art].bild.forEach((b, i) => fs.writeFileSync(`${process.env.SHOT_DIR}/fb-${art}${i + 1}.png`, Buffer.from(b.split(',')[1], 'base64')));
// Ältere Aufmaße ohne die neuen Felder
pruefe(await p.evaluate(async () => { const { seiten, alsText } = await import('./js/fensterbank.js'); const alt = { version: 1, einheit: 'm', bemerkung: '', gruppen: [{ id: 'a', ort: 'innen', material: 'Quarzkomposit', oberflaeche: '', staerke: '2', baenke: [{ id: 'b', raum: 'Bad', stk: '1', l: '1', b: '0,2', kanten: { rk: true }, nase: {} }] }] }; return (await seiten('x', '', alt)).length === 1 && /Quarzkomposit[\s\S]*Kante RK: 0,20 lfm/.test(alsText('x', '', alt)); }), 'Älteres Aufmaß bleibt lesbar');
if (process.env.SHOT_DIR) {
  await p.screenshot({ path: process.env.SHOT_DIR + '/fb-oben.png' });
  await gr(2).evaluate(e => e.scrollIntoView()); await p.screenshot({ path: process.env.SHOT_DIR + '/fb-agglo.png' }); await p.locator('.am-main').evaluate(e => e.scrollTop = 1e5); await p.emulateMedia({ colorScheme: 'dark' }); await p.screenshot({ path: process.env.SHOT_DIR + '/fb-unten.png' }); await p.emulateMedia({ colorScheme: 'light' });
}
// Speichern, viele Bänke über mehrere Seiten
await p.click('[data-a=back]'); await p.waitForSelector('.karte'); await p.reload(); await p.waitForSelector('.karte');
await p.waitForSelector('.karte img:not([hidden])');
await p.click('.karte .karte-bild'); await p.waitForSelector('.fb');
pruefe(await p.inputValue('[data-kunde=strasse]') === 'Geheimweg 7' && await bank(2, 0).locator('[data-kopf=lk]').inputValue() === '2,5' && await gr(2).locator('[data-gf=farbe]').inputValue() === 'Bianco Venato', 'Kundendaten, cm und Farbe gespeichert');
pruefe(await bank(0, 0).locator('[data-f=raum]').inputValue() === 'Küche' && await bank(1, 0).locator('.am-c.an').count() === 4, 'Nach dem Neuladen alles noch da, Vorschaubild vorhanden');
const [anz, bilder] = await p.evaluate(async () => {
  const { seiten } = await import('./js/fensterbank.js'); const { state } = await import('./js/store.js');
  const n = [...state.notes.values()].find(x => x.art === 'fensterbank'), d = structuredClone(n.fensterbank);
  const a = await seiten(n.title, 'Auftrag › Test', d); const viel = structuredClone(d); for (let i = 0; i < 40; i++) viel.gruppen[0].baenke.push({ ...viel.gruppen[0].baenke[0], id: 'x' + i });
  return [(await seiten('x', '', viel)).length, a.map(c => c.toDataURL())];
});
pruefe(anz >= 3, '42 Fensterbänke laufen sauber auf weitere Seiten (' + anz + ')');
if (process.env.SHOT_DIR) fs.writeFileSync(process.env.SHOT_DIR + '/fb-pdf.png', Buffer.from(bilder[0].split(',')[1], 'base64'));
await bank(0, 1).locator('[data-a=bank-weg]').click(); await p.click('.dlg .gefahr'); await p.waitForTimeout(200);
pruefe(await gr(0).locator('.fb-bank').count() === 1, 'Fensterbank entfernt');
if (process.env.SHOT_DIR) { const h = await (await browser.newContext({ ...devices['iPhone 14'] })).newPage(); await h.goto(server.url); await h.waitForSelector('[data-a=neu]'); await h.tap('[data-a=neu]'); await h.tap('.menue [data-k=fensterbank]'); await h.waitForSelector('.fb'); await h.tap('[data-a=ort][data-v=aussen]'); await h.screenshot({ path: process.env.SHOT_DIR + '/fb-handy.png', fullPage: true }); }
pruefe(!logs.length, 'keine Fehler ' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
