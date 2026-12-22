// Test Aufmaß Fliesen: Rechnen wie auf Papier, Zeilen, Markierungen (Dusche/Ablage), Räume, Zusammenfassung, PDF.
// node test/aufmass.mjs  (braucht Playwright)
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
const logs = [];
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');

// 1. Rechnen
const r = await page.evaluate(async () => {
  const { rechne } = await import('./js/aufmass.js');
  return ['(1,45+3,23+1,45)x1,20', '(1,40+1,0) x 2,50', '1,20x0,20', '-0,80x2,05 Tür', '2,70 X 2,20', '1,2*0,2+0,8x0,2', '(1,4+', '3,5', '1.5x2'].map(t => rechne(t));
});
pruefe(r[0].wert === 7.36 && r[1].wert === 6 && r[2].wert === 0.24, 'Rechnet wie auf Papier: 7,36 / 6,00 / 0,24');
pruefe(r[3].wert === -1.64 && r[3].bem === 'Tür', 'Abzug mit Minus und Bemerkung „Tür“');
pruefe(r[4].wert === 5.94, 'Großes X als Mal');
pruefe(r[2].lfm === 1.2 && r[5].lfm === 2, 'Ablage: längstes Maß als lfm (1,20 und 1,20+0,80)');
pruefe(r[6].fehler && r[7].wert === 3.5 && r[8].wert === 3, 'Fehler erkannt, einfache Zahl und Punkt als Komma');

// 2. Aufmaß anlegen
await page.click('.baum-zeile:has-text("Auftrag") .nm');
await page.click('[data-a=neu]'); await page.click('.menue [data-k=aufmass]');
await page.waitForSelector('.am-main');
pruefe(await page.locator('.am-r').count() === 1 && (await page.locator('.am-chip').first().innerText()).includes('Bad'), 'Neues Aufmaß mit Raum „Bad“');
const tippe = async (pos, nr, text) => { const i = page.locator(`[data-pos=${pos}] .am-f`).nth(nr); await i.fill(text); };
await tippe('wand', 0, '(1,45+3,23+1,45)x1,20');
await page.press('[data-pos=wand] .am-f >> nth=0', 'Enter'); // neue Zeile
await tippe('wand', 1, '(1,40+1,0)x2,50');
await page.click('[data-pos=wand] .am-plus');
await tippe('wand', 2, '1,20x0,20');
await page.click('[data-pos=wand] .am-plus');
await tippe('wand', 3, '-0,80x2,05 Tür');
pruefe(await page.locator('[data-pos=wand] .am-z').count() === 4, 'Zeilen mit Enter und „+ Zeile“ hinzugefügt');
// Markieren: Zeile 2 Dusche, Zeile 3 Ablage
await page.click('[data-pos=wand] .am-z >> nth=1 >> .am-marke'); await page.click('.menue [data-k=dusche]');
await page.click('[data-pos=wand] .am-z >> nth=2 >> .am-marke'); await page.click('.menue [data-k=ablage]');
pruefe((await page.locator('[data-pos=wand] .am-z >> nth=2 >> .am-marke').innerText()).includes('1,20 lfm'), 'Ablage-Zeile zeigt 1,20 lfm');
// Boden mit zwei Zeilen, Sockel
await tippe('boden', 0, '2,70x2,20');
await page.click('[data-pos=boden] .am-plus');
await tippe('boden', 1, '0,90x0,40');
await tippe('sockel', 0, '2,70+2,20');
await tippe('dichtband', 0, '2,50+2,50+1,40+1,0');
await page.click('[data-stk=dichtecken] [data-a=plus]'); await page.click('[data-stk=dichtecken] [data-a=plus]');
await page.fill('.am-sonst', 'Bodengleiche Dusche, Duschmaß 1,40 x 1,00 m');
const sum = async n => (await page.locator(`.am-s:has-text("${n}") b`).first().innerText()).trim();
pruefe(await page.locator('[data-pos=wand] .am-pos-kopf em').innerText() === '11,96 m²', 'Wandfläche 7,36 + 6,00 + 0,24 − 1,64 = 11,96 m²');
pruefe(await page.locator('[data-pos=boden] .am-pos-kopf em').innerText() === '6,30 m²', 'Boden mit zwei Zeilen: 5,94 + 0,36 = 6,30 m²');
pruefe(await sum('Voranstrich') === '18,26 m²', 'Voranstrich = Wand + Boden (18,26 m²)');
pruefe(await sum('Abdichtung') === '12,30 m²', 'Abdichtung = Dusche 6,00 + Boden 6,30 = 12,30 m²');
pruefe(await sum('Ablagen') === '1,20 lfm' && await sum('Sockel') === '4,90 lfm' && await sum('Dichtband') === '7,40 lfm', 'Ablagen 1,20 lfm, Sockel 4,90 lfm, Dichtband 7,40 lfm');
pruefe(await sum('Dichtecken') === '2 Stk', 'Dichtecken gezählt');
// Voranstrich von Hand
await page.click('.am-s[data-fest=voranstrich]'); await page.click('.menue [data-k=hand]');
await page.fill('.dlg input', '20'); await page.click('.dlg .primaer'); await page.waitForTimeout(150);
pruefe(await sum('Voranstrich') === '20,00 m²', 'Voranstrich von Hand überschrieben');
await page.click('.am-s[data-fest=voranstrich]'); await page.click('.menue [data-k=auto]');
pruefe(await sum('Voranstrich') === '18,26 m²', 'zurück auf automatisch');

// 3. Räume: Dialog „Raum bearbeiten“ / „Neuer Raum“
const dlgOk = async () => { await page.click('.am-dlg .primaer'); await page.waitForTimeout(150); };
await page.click('.am-raumname');
pruefe(await page.locator('.am-dlg [data-dt=typ]').allInnerTexts().then(t => t.map(x => x.replace(/^\S+\s/, '')).join('|') === 'Raum|Gäste-WC|Treppenlauf|Fensterbänke|Bad'), 'Dialog: Raumarten Raum, Gäste-WC, Treppenlauf, Fensterbänke, Bad');
await page.fill('.am-dlg-name', 'Bad OG'); await dlgOk();
pruefe(await page.locator('.am-r.aktiv .am-r-name').innerText().then(t => t.includes('Bad OG')), 'Raum umbenannt');
await page.click('[data-a=raum-neu]');
await page.click('.am-dlg [data-dt=typ][data-v=raum]');
pruefe(await page.inputValue('.am-dlg-name') === 'Flur', 'Neuer Raum: Name „Flur“ vorgeschlagen');
await dlgOk();
pruefe(await page.locator('[data-pos]').count() === 2 && !(await page.locator('[data-pos=wand]').count()), 'Raum: nur Boden und Sockel');
await tippe('boden', 0, '4,10x1,20');
await tippe('sockel', 0, '2x(4,10+1,20)-0,90');
await page.click('.am-r:has-text("Flur") [data-a=raum-menue]'); await page.click('.menue [data-k=name]');
await page.click('.am-dlg [data-dt=gs][data-v=EG]');
pruefe(await page.inputValue('.am-dlg-name') === 'Flur EG', 'Geschoss EG antippen → Name „Flur EG“');
await dlgOk();
pruefe(await page.locator('.am-r:has-text("Flur EG")').count() === 1, 'Raum über Menü bearbeitet');
const ges = await page.locator('.am-ges ~ .am-s').allInnerTexts();
pruefe(ges.some(t => t.includes('Bodenfliesen') && t.includes('11,22 m²')) && ges.some(t => t.includes('Sockel') && t.includes('14,60 lfm')), 'Gesamt: Boden 6,30 + 4,92 = 11,22 m², Sockel 4,90 + 9,70 = 14,60 lfm');

// Gäste-WC: wie Bad, aber ohne Abdichtung
await page.click('[data-a=raum-neu]'); await page.click('.am-dlg [data-dt=typ][data-v=wc]');
pruefe(await page.inputValue('.am-dlg-name') === 'Gäste-WC', 'Name „Gäste-WC“ vorgeschlagen');
await dlgOk();
pruefe(await page.locator('[data-pos=wand]').count() === 1 && !(await page.locator('[data-pos=dichtband]').count()) && !(await page.locator('[data-stk=dichtecken]').count()), 'Gäste-WC: Wand, Boden, Sockel – ohne Dichtband/Dichtecken');
await tippe('wand', 0, '(1,0+1,2)x1,20');
await page.click('[data-pos=wand] .am-marke');
const wcMenue = await page.locator('.menue button').allInnerTexts();
await page.click('.menue [data-k=ablage]');
pruefe(!wcMenue.some(t => t.startsWith('Dusche')) && wcMenue.some(t => t.startsWith('Ablage')), 'Gäste-WC: nur Ablage markierbar, keine Dusche/Wanne');
const wcSum = await page.evaluate(() => { const o = []; for (const e of document.querySelector('.am-sum').children) { if (e.classList.contains('am-ges')) break; if (e.classList.contains('am-s')) o.push(e.innerText); } return o; });
pruefe(wcSum.some(t => t.startsWith('Voranstrich')) && !wcSum.some(t => t.startsWith('Abdichtung')), 'Gäste-WC: Voranstrich ja, Abdichtung nein');
await page.click('.am-r:has-text("Gäste-WC") [data-a=raum-menue]'); await page.click('.menue [data-k=weg]'); await page.click('.dlg .gefahr'); await page.waitForTimeout(150);

// Treppenlauf im Treppenhaus
await page.click('[data-a=raum-neu]'); await page.click('.am-dlg [data-dt=typ][data-v=treppe]');
pruefe(await page.locator('.am-dlg [data-dt=bereich][data-v=treppe].an').count() === 1, 'Treppenlauf → Bereich Treppenhaus vorgewählt');
await page.click('.am-dlg [data-dt=gs][data-v=EG]'); await page.click('.am-dlg [data-dt=bis][data-v="1. OG"]');
pruefe(await page.inputValue('.am-dlg-name') === 'Treppe EG → 1. OG', 'Name „Treppe EG → 1. OG“ vorgeschlagen');
await dlgOk();
pruefe((await page.locator('.am-pos-kopf b').allInnerTexts()).slice(0, 6).join('|') === 'Trittstufen|Setzstufen|Treppensockel (gestuft)|Zwischenpodest|Sockelleisten|Stufen- / Kantenprofile', 'Treppenlauf: Stufen, Treppensockel, Zwischenpodest mit Sockel, Profile');
pruefe((await page.locator('.am-we').allInnerTexts()).includes('TREPPENHAUS'), 'Eigener Bereich „Treppenhaus“ in der Liste');
await tippe('podest', 0, '2,40x1,30'); await tippe('tritt', 0, '14x1,20'); await tippe('setz', 0, '15x1,20');
for (let i = 0; i < 14; i++) await page.click('[data-stk=stufen] [data-a=plus]');
const tSum = await page.locator('.am-sum').innerText();
pruefe(/Zwischenpodest\s*3,12 m²/.test(tSum) && /Trittstufen\s*16,80 lfm/.test(tSum) && /Setzstufen\s*18,00 lfm/.test(tSum) && /Stufen\s*14 Stk/.test(tSum), 'Treppenlauf rechnet: Podest 3,12 m², Tritt 16,80 lfm, Setz 18,00 lfm, 14 Stufen');
const tInfo = await page.locator('.am-r:has-text("Treppe EG") small').innerText(); pruefe(tInfo.includes('14 Stufen · 3,12 m² Podest'), 'Raumliste: 14 Stufen · 3,12 m² Podest');
// Flur im Treppenhaus
await page.click('[data-a=raum-neu]');
pruefe(await page.locator('.am-dlg [data-dt=bereich][data-v=treppe].an').count() === 1, 'Neuer Raum übernimmt Bereich Treppenhaus');
await page.click('.am-dlg [data-dt=typ][data-v=raum]'); await page.click('.am-dlg [data-dt=gs][data-v="1. OG"]');
pruefe(await page.inputValue('.am-dlg-name') === 'Flur 1. OG', 'Name „Flur 1. OG“');
await dlgOk();
// Raumart umstellen benennt um (solange nicht selbst benannt)
await page.click('.am-raumname'); await page.click('.am-dlg [data-dt=typ][data-v=bad]');
pruefe(await page.inputValue('.am-dlg-name') === 'Bad', 'Raumart wechseln → Name wechselt mit');
await page.click('.am-dlg [data-x=abbrechen]');
await page.click('.am-r:has-text("Bad OG") .am-r-name'); await page.click('.am-raumname'); await page.click('.am-dlg [data-dt=typ][data-v=wc]');
pruefe(await page.inputValue('.am-dlg-name') === 'Bad OG', 'Eigener Name bleibt beim Umstellen');
await page.click('.am-dlg [data-x=abbrechen]');
for (const n of ['Treppe EG', 'Flur 1. OG']) { await page.click(`.am-r:has-text("${n}") [data-a=raum-menue]`); await page.click('.menue [data-k=weg]'); await page.click('.dlg .gefahr'); await page.waitForTimeout(150); }

// 4. Text kopieren
await page.click('[data-a=kopieren]');
const text = await page.evaluate(() => navigator.clipboard.readText());
await page.click('.dlg .primaer'); await page.waitForTimeout(150);
pruefe(text.includes('(1,40+1,0)x2,50 [Dusche · Abdichtung] = 6,00 m²') && text.includes('Ablagen: 1,20 lfm') && text.includes('Gesamt alle Räume'), 'Als Text kopiert (mit Rechenwegen und Gesamt)');

// 5. Bleibt nach dem Schließen erhalten, Vorschau, PDF
await page.click('[data-a=back]');
await page.waitForSelector('.karte:has-text("Aufmaß Fliesen")');
await page.reload(); await page.waitForSelector('.karte:has-text("Aufmaß Fliesen")');
await page.click('.karte:has-text("Aufmaß Fliesen") .karte-bild');
await page.waitForSelector('.am-main');
pruefe(await page.locator('.am-r').count() === 2 && await page.inputValue('[data-pos=wand] .am-f >> nth=1') === '(1,40+1,0)x2,50', 'Nach Neuladen alles noch da');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a=export]')]);
const pdf = fs.readFileSync(await dl.path(), 'latin1');
pruefe(pdf.startsWith('%PDF') && /\/Count [12]\b/.test(pdf), 'PDF für die Rechnung erstellt (' + (pdf.match(/\/Count (\d+)/) || [])[1] + ' Seite)');
await page.click('[data-a=back]');
await page.waitForFunction(() => { const i = document.querySelector('.karte img[data-thumb]'); return i && !i.hidden; }, null, { timeout: 8000 }).catch(() => {});
pruefe(await page.locator('.karte:has-text("Aufmaß Fliesen") img:not([hidden])').count() === 1, 'Vorschaubild vorhanden');
if (process.env.SHOT_DIR) {
  await page.click('.karte:has-text("Aufmaß Fliesen") .karte-bild'); await page.waitForSelector('.am-main');
  await page.screenshot({ path: process.env.SHOT_DIR + '/aufmass.png' });
  const seiten = await page.evaluate(async () => {
    const { seiten } = await import('./js/aufmass.js'); const db = await import('./js/store.js');
    const n = [...db.state.notes.values()].find(x => x.art === 'aufmass');
    const [c] = await seiten(n.title, 'Auftrag', n.aufmass); return c.toDataURL('image/png');
  });
  fs.writeFileSync(process.env.SHOT_DIR + '/aufmass-pdf.png', Buffer.from(seiten.split(',')[1], 'base64'));
}
pruefe(!logs.length, 'keine Fehler in der Konsole' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
