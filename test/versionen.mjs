// Test ältere Versionen und Erinnerung an die Sicherung. node test/versionen.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer(), browser = await chromium.launch(), logs = [];
const BILD = process.env.SHOT_DIR;

await Promise.all([['PC', { viewport: { width: 1366, height: 900 } }], ['iPad', devices['iPad Pro 11']], ['iPhone', devices['iPhone 14']]].map(async ([name, opt]) => {
  const ctx = await browser.newContext({ ...opt, acceptDownloads: true }), p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => logs.push(name + ': ' + e.message));
  await p.addInitScript(() => { delete Navigator.prototype.canShare; });
  const bild = async n => { if (BILD) await p.screenshot({ path: `${BILD}/versionen-${name}-${n}.png` }); };
  await p.goto(server.url); await p.waitForSelector('.baum-zeile', { state: 'attached' });
  pruefe(await p.locator('.erinnerung').count() === 0, name + ': leeres Notizbuch erinnert nicht');

  // Notiz mit zwei Seiten, gestern bearbeitet; dazu Aufmaß
  const ids = await p.evaluate(async () => {
    const s = await import('./js/store.js'), a = await import('./js/aufmass.js'), db = await import('./js/db.js'), f = s.todoId();
    const n = await s.createNote(f); const p1 = (await s.loadPages(n))[0], p2 = s.newPage(n.id);
    p1.strokes.push({ id: 's1', t: 'pen', c: '#111', w: 4, pts: [100, 200, .5, 500, 260, .5, 800, 200, .5] }); await s.savePage(p1);
    p2.strokes.push({ id: 's2', t: 'pen', c: '#c00', w: 6, pts: [100, 300, .5, 800, 900, .5] }); await s.addPage(p2);
    await s.updateNote(n.id, { title: 'Skizze Bad' });
    const m = await s.createNote(f), d = a.neuesAufmass(); d.raeume[0].zeilen.boden = [{ id: 'z', t: '2,00x3,00' }];
    await s.updateNote(m.id, { title: 'Aufmaß OG', art: 'aufmass', aufmass: d });
    const gestern = Date.now() - 86400000;
    for (const id of [n.id, m.id]) await db.put('notes', { ...s.note(id), createdAt: gestern - 1e6, updatedAt: gestern });
    return { n: n.id, m: m.id };
  });
  const daten = () => p.evaluate(async i => { const d = await new Promise(r => { const o = indexedDB.open('notizbuch'); o.onsuccess = () => r(o.result); }); const g = (s, k) => new Promise(r => { const o = d.transaction(s).objectStore(s).get(k); o.onsuccess = () => r(o.result); });
    const n = await g('notes', i.n), m = await g('notes', i.m), ps = await Promise.all(n.pageIds.map(k => g('pages', k))); d.close();
    return { titel: n.title, striche: ps.map(x => x ? x.strokes.length : 'fehlt').join(','), boden: m.aufmass.raeume[0].zeilen.boden.map(z => z.t).join(' ') }; }, ids);
  const zahl = id => p.evaluate(async i => (await (await import('./js/versionen.js')).versionen(i)).length, id);
  const menue = async titel => { await p.locator(`.karte:has-text("${titel}") [data-a=notiz-menue]`).click(); await p.click('.menue [data-k=versionen]'); };
  const zurueck = async () => { await p.click('[data-a=back]'); await p.waitForSelector('.karte'); };

  // 1. Öffnen ohne Änderung legt nichts an, Löschen einer Seite schon
  await p.reload(); await p.locator('.karte:has-text("Skizze Bad") .karte-bild').click(); await p.waitForSelector('.ed-page'); await zurueck();
  pruefe(await zahl(ids.n) === 0, name + ': nur ansehen legt keine Version an');
  await menue('Skizze Bad'); pruefe((await p.locator('dialog[open]').innerText()).includes('noch keine ältere Version'), name + ': Hinweis, wenn es keine gibt'); await p.click('dialog[open] button');
  await p.locator('.karte:has-text("Skizze Bad") .karte-bild').click(); await p.waitForSelector('.ed-page');
  await p.click('[data-a=seiten]'); await p.locator('.seiten-karte').nth(0).click(); await p.locator('.seiten-karte').nth(1).click();
  await p.click('.seiten-dlg [data-s=weg]'); await p.locator('dialog[open]').last().locator('button', { hasText: 'Löschen' }).click(); await p.click('.seiten-dlg [data-s=fertig]');
  await p.waitForTimeout(300); await zurueck();
  pruefe((await daten()).striche === '1' && await zahl(ids.n) === 1, name + ': Seite 2 gelöscht, vorher eine Version angelegt');

  // 2. Dialog und Zurückholen
  await menue('Skizze Bad'); await p.waitForFunction(() => document.querySelectorAll('.ver-bild canvas, .ver-bild span').length === 2);
  pruefe((await p.locator('.ver-liste button').innerText()).includes('Gestern') && (await p.locator('.ver-bilder .alt').innerText()).includes('Seite 2 fehlt heute'), name + ': „Gestern“ und „Seite 2 fehlt heute“');
  await p.click('[data-v=vor]'); await p.waitForFunction(() => document.querySelectorAll('.ver-bild canvas').length === 2); await bild('dialog');
  pruefe(await p.locator('.ver-dlg').evaluate(e => { const r = e.getBoundingClientRect(), b = e.querySelector('[data-v=holen]').getBoundingClientRect(); return r.right <= innerWidth && b.bottom <= innerHeight && e.scrollWidth <= e.clientWidth; }), name + ': Dialog passt auf den Bildschirm');
  await p.click('[data-v=holen]'); await p.waitForSelector('.ver-dlg', { state: 'detached' });
  pruefe((await daten()).striche === '1,1' && (await daten()).titel === 'Skizze Bad' && await zahl(ids.n) === 2, name + ': gelöschte Seite wieder da, Stand davor ist eine Version');
  await menue('Skizze Bad'); await p.waitForSelector('.ver-bild canvas'); await p.click('[data-v=kopie]'); await p.waitForSelector('.ver-dlg', { state: 'detached' });
  await p.waitForSelector('.karte:has-text("Skizze Bad (Version")');
  pruefe((await daten()).striche === '1,1', name + ': Kopie angelegt, Original unverändert');

  // 3. Aufmaß
  await p.locator('.karte:has-text("Aufmaß OG") .karte-bild').click(); await p.waitForSelector('.am-main');
  await p.locator('[data-pos=boden] .am-f').first().fill('9,00x9,00'); await p.waitForTimeout(700); await zurueck();
  pruefe((await daten()).boden === '9,00x9,00' && await zahl(ids.m) === 1, name + ': Aufmaß geändert, Version da');
  await menue('Aufmaß OG'); await p.waitForFunction(() => document.querySelectorAll('.ver-bild canvas').length === 2); await bild('aufmass');
  await p.click('[data-v=holen]'); await p.waitForSelector('.ver-dlg', { state: 'detached' });
  pruefe((await daten()).boden === '2,00x3,00', name + ': altes Aufmaß zurück');

  // 4. Grenzen: 10 Versionen, 30 Tage, gelöschte Notiz
  const g = await p.evaluate(async i => {
    const v = await import('./js/versionen.js'), s = await import('./js/store.js'), n = s.note(i); const start = Date.now() - 20 * 86400000;
    for (let k = 0; k < 16; k++) { s.state.notes.set(i, { ...n, updatedAt: start + (k < 4 ? k * 86400000 * 4 : 18 * 86400000 + k * 1000) }); const x = v.sitzung(i); x.vorher(); await new Promise(r => setTimeout(r, 60)); }
    s.state.notes.set(i, n); const l = await v.versionen(i); await v.aufraeumen(-1); const danach = (await v.versionen(i)).length;
    return { n: l.length, tage: new Set(l.map(x => new Date(x.am).toDateString())).size, danach };
  }, ids.n);
  pruefe(g.n === 10 && g.tage >= 5 && g.danach === 0, name + `: höchstens 10 (${g.n}), ältere Tage bleiben dabei (${g.tage}), Aufräumen leert alte (${g.danach})`);

  // 5. Sicherung: Erinnerung
  const setze = o => p.evaluate(x => { for (const [k, v] of Object.entries(x)) v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }, o);
  await setze({ 'nb.sicherungAb': '1' }); await p.reload(); await p.waitForSelector('.erinnerung');
  pruefe((await p.locator('.erinnerung').innerText()).includes('Noch keine Sicherung'), name + ': noch nie gesichert → Hinweis');
  await setze({ 'nb.sicherung': JSON.stringify({ am: Date.now() - 16 * 86400000, notizen: 3, bytes: 5e6 }) }); await p.reload(); await p.waitForSelector('.erinnerung');
  pruefe((await p.locator('.erinnerung').innerText()).includes('vor 16 Tagen') && /Seitdem \d+ Notizen/.test(await p.locator('.erinnerung').innerText()), name + ': „Letzte Sicherung vor 16 Tagen“ mit Anzahl'); await bild('erinnerung');
  await p.click('[data-a=sicherung-spaeter]'); pruefe(await p.locator('.erinnerung').count() === 0, name + ': „Morgen“ blendet aus');
  await setze({ 'nb.sicherungSpaeter': null }); await p.reload(); await p.waitForSelector('.erinnerung');
  await Promise.all([p.waitForEvent('download'), p.click('.erinnerung [data-a=sicherung]')]); await p.waitForFunction(() => !document.querySelector('.erinnerung'));
  pruefe(true, name + ': nach dem Sichern ist der Hinweis weg');
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await p.waitForSelector('#sicherung-stand');
  pruefe((await p.locator('#sicherung-stand').innerText()).startsWith('Letzte Sicherung:'), name + ': Einstellungen zeigen die letzte Sicherung');
  await setze({ 'nb.sicherung': JSON.stringify({ am: Date.now() - 90 * 86400000, notizen: 3, bytes: 5e6 }) }); await p.locator('[data-a=sicherung-abstand]', { hasText: 'Nie' }).click();
  await p.evaluate(() => { location.hash = ''; }); await p.waitForSelector('.karte'); pruefe(await p.locator('.erinnerung').count() === 0, name + ': „Nie“ erinnert nicht');
  await ctx.close();
}));
pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ':\n  ' + logs.join('\n  ') : ''));
await browser.close(); server.close();
console.log(fehler ? `${fehler} FEHLER` : 'Alles OK'); process.exit(fehler ? 1 : 0);
