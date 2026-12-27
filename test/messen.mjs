// Test Messen (Laser als Tastatur) und Maß bis Mauerwerk (VOB). node test/messen.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer(), browser = await chromium.launch(), logs = [];
const BILD = process.env.SHOT_DIR;

await Promise.all([['PC', { viewport: { width: 1366, height: 900 } }], ['iPad', devices['iPad Pro 11']], ['iPhone', devices['iPhone 14']]].map(async ([name, opt]) => {
  const ctx = await browser.newContext({ ...opt, ...(name === 'PC' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) }), p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => logs.push(name + ': ' + e.message));
  await p.goto(server.url); await p.waitForSelector('.baum-zeile', { state: 'attached' });
  await p.click('[data-a=neu]'); await p.click('.menue [data-k=aufmass]'); await p.waitForSelector('.am-main');
  const bild = async n => { if (BILD) await p.screenshot({ path: `${BILD}/messen-${name}-${n}.png` }); };
  const laser = async (t, enter) => { await p.keyboard.type(t, { delay: 4 }); if (enter) await p.keyboard.press('Enter'); else await p.waitForTimeout(500); };
  const feld = (pos, n = 0) => p.locator(`[data-pos=${pos}] .am-f`).nth(n).inputValue();
  const kopf = pos => p.locator(`[data-pos=${pos}] .am-pos-kopf em`).innerText();
  const code = () => p.locator('.ms-ergebnis code').innerText();
  const messen = async pos => { await p.click(`[data-pos=${pos}] [data-a=messen]`); await p.waitForSelector('.ms'); };

  // 1. Wand: Laser ohne Enter, mit Einheit, mit Enter
  await messen('wand');
  await laser('1.452'); await laser('3,23 m'); await laser('1.45', true);
  pruefe(await code() === '1,45+3,23+1,45', name + ': drei Längen vom Laser (ohne Enter, mit Einheit, mit Enter) → ' + await code());
  pruefe(await p.locator('.ms [data-m=ok]').isDisabled(), name + ': ohne Höhe nicht übernehmbar');
  await p.click('[data-m=zwei]'); await laser('1.2');
  // "1.2" hat nur 3 Zeichen, zählt auch als Messung
  pruefe(await code() === '(1,45+3,23+1,45)x1,20' && (await p.locator('.ms-ergebnis b').innerText()).includes('7,36'), name + ': Klammer und Mal setzt die App, 7,36 m²');
  await bild('wand');
  await laser('9.99', true);
  pruefe(await code() === '(1,45+3,23+1,45)x1,20' && (await p.locator('.ms-hinweis').innerText()).includes('nicht verwendet'), name + ': überzählige Messung ändert nichts');
  await p.click('[data-m=abzug]');
  await laser('0.80', true); await laser('1.20', true); await p.click('[data-v="Tür"]');
  pruefe(await code() === '-0,80x1,20 Tür', name + ': Abzug mit Minus');
  await bild('abzug');
  pruefe(await p.locator('.ms [data-m=ok]').evaluate(e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth && document.elementFromPoint(r.x + 5, r.y + 5) === e; }), name + ': „Übernehmen“ ist immer zu sehen');
  await p.click('.ms [data-m=ok]');
  pruefe(await p.locator('.ms').count() === 0 && await feld('wand') === '(1,45+3,23+1,45)x1,20' && await feld('wand', 1) === '-0,80x1,20 Tür' && await kopf('wand') === '6,40 m²', name + ': beide Zeilen im Aufmaß, 6,40 m²');

  // 2. Von Hand, falsche Einheit, zurück
  await messen('boden');
  if (name === 'PC') { await p.keyboard.type('200', { delay: 150 }); await p.keyboard.press('Enter'); }
  else { for (const t of '200') await p.click(`.ms [data-taste="${t}"]`); await p.click('[data-m=weiter]'); }
  pruefe((await p.locator('.ms-hinweis').innerText()).includes('zu groß') && await code() === 'noch kein Maß', name + ': 200 m wird abgelehnt');
  if (name === 'PC') { await p.keyboard.type('2,00', { delay: 150 }); await p.keyboard.press('Enter'); }
  else { for (const t of '2,00') await p.click(`.ms [data-taste="${t}"]`); await p.click('[data-m=weiter]'); }
  await laser('3.33', true); await p.click('[data-m=zurueck]');
  await p.click('[data-m=zwei]'); await laser('2.50', true);
  pruefe(await code() === '2,00x2,50', name + ': getippt, letztes Maß zurück, Breite → 2,00x2,50');
  await p.click('.ms [data-m=ok]');
  pruefe(await kopf('boden') === '5,00 m²' && await p.locator('.am-vob button').count() === 0, name + ': Vorgabe bleibt die gemessene Fläche (5,00 m²)');

  // 3. VOB einschalten: vorhandene Zeilen bleiben ohne Zuschlag, bis Wandseiten angegeben sind
  await p.click('[data-a=abrechnung]'); await p.click('[data-w=an]'); await bild('vob'); await p.click('.am-dlg .primaer');
  pruefe(await kopf('boden') === '5,00 m²', name + ': VOB an, noch ohne Wandseiten: 5,00 m²');
  await p.click('[data-pos=boden] [data-a=wandseiten]');
  for (const i of [0, 0, 0, 1, 1]) await p.click(`[data-ws="${i}"][data-um="1"]`); // höchstens 2 je Maß
  await bild('wandseiten'); await p.click('.am-dlg .primaer');
  pruefe(await kopf('boden') === '5,25 m²', name + ': 2,054 x 2,554 = 5,25 m²');
  const sum = async n => (await p.locator(`.am-s:has-text("${n}") b`).first().innerText()).trim();
  pruefe(await sum('Bodenfliesen') === '5,25 m²' && await sum('Voranstrich') === '11,40 m²', name + ': Zusammenfassung 5,25, Voranstrich ohne Zuschlag 11,40');
  await p.click('[data-a=wandart]'); await p.click('.menue [data-k=trocken]');
  pruefe(await kopf('boden') === '5,11 m²', name + ': Trockenbau (1,2 cm): 2,024 x 2,524 = 5,11 m²');
  await p.click('[data-a=wandart]'); await p.click('.menue [data-k=fliese]');

  // 4. Messen mit VOB: je Maß 2 Wände, umstellbar
  await messen('wand');
  await laser('1.00', true); await laser('2.00', true); await p.click('.ms-wand >> nth=0'); await p.click('[data-m=zwei]'); await laser('2.50', true);
  pruefe(await p.locator('.ms-wand').count() === 2 && await p.locator('.ms-wand >> nth=0').innerText() === '1 Wand', name + ': Wandseiten je Länge, nicht für die Höhe');
  await bild('vob-messen'); await p.click('.ms [data-m=ok]');
  pruefe((await p.locator('[data-pos=wand] .am-z').nth(2).locator('.am-vob').innerText()).includes('+0,20 m²'), name + ': 3 Wandseiten x 2,7 cm x 2,50 = +0,20 m²');

  // 5. Kleine Abzüge
  await p.click('[data-pos=wand] [data-a=zeile-neu]'); await p.locator('[data-pos=wand] .am-f').last().fill('-2x0,30x0,30');
  pruefe((await p.locator('[data-pos=wand] .am-vob').last().innerText()).includes('0,1 m²'), name + ': Hinweis bei Aussparung bis 0,1 m² je Stück');
  await p.locator('[data-pos=wand] .am-f').last().fill('-0,80x2,05');
  pruefe(await p.locator('[data-pos=wand] .am-vob').last().innerText() === '', name + ': kein Hinweis bei der Tür');
  await p.locator('[data-pos=wand] .am-weg').last().click();
  await p.locator('[data-pos=sockel] .am-f').first().fill('-0,90');
  pruefe((await p.locator('[data-pos=sockel] .am-vob').innerText()).includes('bis 1 m'), name + ': Hinweis Unterbrechung Sockel bis 1 m');
  await p.locator('[data-pos=sockel] .am-f').first().fill('');
  await p.locator('.am-main').evaluate(e => e.scrollTo(0, 0)); await bild('aufmass');
  const quer = await p.evaluate(() => document.querySelector('.am-main').scrollWidth - document.querySelector('.am-main').clientWidth);
  pruefe(quer <= 0, name + ': nichts ragt seitlich heraus');

  // 6. Gespeichert, Text, PDF-Seite
  await p.waitForTimeout(600); await p.reload(); await p.waitForSelector('.am-main');
  pruefe(await kopf('boden') === '5,25 m²', name + ': nach dem Neuladen noch 5,25 m²');
  const t = await p.evaluate(async () => {
    const s = await import('./js/store.js'), m = await import('./js/aufmass.js'); const n = [...s.state.notes.values()].find(x => x.aufmass);
    const [c] = await m.seiten('Aufmaß Musterhaus', 'Auftrag', n.aufmass, { breite: 1000 });
    return { text: m.alsText('T', '', n.aufmass), aus: m.alsText('T', '', { ...n.aufmass, vob: { ...n.aufmass.vob, an: false } }), png: c.toDataURL() };
  });
  pruefe(t.text.includes('2,00x2,50 = 5,00 m²') && t.text.includes('bis Mauerwerk 2,054x2,554  (4 Wandseiten je 2,7 cm) = +0,25 m²') && t.text.includes('DIN 18352'), name + ': Text zeigt Maß und Zuschlag getrennt');
  pruefe(!/VOB|Mauerwerk|Zuschlag/.test(t.aus) && t.aus.includes('Bodenfliesen: 5,00 m²'), name + ': ausgeschaltet zählt nur das Gemessene');
  if (BILD && name === 'PC') (await import('node:fs')).writeFileSync(BILD + '/messen-pdf.png', Buffer.from(t.png.split(',')[1], 'base64'));

  // 7. Abbrechen fragt nach
  await messen('sockel'); await laser('2.10', true); await p.click('[data-m=zu]'); await p.click('.dlg [data-x=ok]'); await p.waitForTimeout(200);
  pruefe(await p.locator('dialog').count() === 0 && await feld('sockel') === '', name + ': Schließen verwirft nur nach Rückfrage');
  await ctx.close();
}));
// Zerlegen und Lesen
const p = await (await browser.newContext()).newPage(); await p.goto(server.url);
const x = await p.evaluate(async () => {
  const { liesMass, zeilenText } = await import('./js/messen.js'), { rechne, zeileVoll } = await import('./js/aufmass.js');
  const vob = { an: true, putz: 1.5, kleber: 0.4, fliese: 0.8 };
  return { l: ['1452 mm', '145,2 cm', '1.4523.230', '4\'9"', '0', '1.455'].map(t => liesMass(t).wert ?? 'x'), s: zeilenText({ laengen: [1.2, 0.8], stueck: 3 }),
    m: ['2x1,20x0,80', '1,20x0,80+1x2', '(1,20+0,80)x2,00/2', '2x(1,20x0,80)', '3,5'].map(t => rechne(t).masse), ab: zeileVoll({ typ: 'bad' }, 'wand', { t: '1,20x0,20', m: 'ablage', ws: [2, 0] }, vob).zu, raum: zeileVoll({ typ: 'raum' }, 'boden', { t: '2,00x2,50', ws: [2, 2] }, vob).zu };
});
pruefe(JSON.stringify(x.l) === '[1.45,1.45,"x","x","x",1.46]', 'Messwerte lesen: ' + JSON.stringify(x.l));
pruefe(x.s === '3x(1,20+0,80)', 'Stückzahl mit Klammer');
pruefe(x.m[0].stueck === 2 && x.m[1] === null && x.m[2] === null && x.m[4].dims.length === 1, 'Nur einfache Zeilen bekommen Wandseiten');
pruefe(x.ab === 0 && x.raum === 0.14, 'Ablage ohne Zuschlag; Wohnraum nur Putz: 2,03 x 2,53 = +0,14 m² → ' + x.raum);
pruefe(!logs.length, 'keine Fehler ' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK'); process.exit(fehler ? 1 : 0);
