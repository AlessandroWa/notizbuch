// Test Suche im Inhalt, Seitenübersicht, Radierer „Nur die Stelle“. node test/seiten.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer(), browser = await chromium.launch(), logs = [];
const BILD = process.env.SHOT_DIR;

const q = await browser.newPage();
await q.setContent('<h1>Testplan</h1><div style="break-after:page"></div><p>Zweite Seite</p><div style="break-after:page"></div><p>Walk-in Dusche 90/120 mit Ablauf</p>');
const plan = await q.pdf({ format: 'A4' }); await q.close();

await Promise.all([['PC', { viewport: { width: 1366, height: 900 } }], ['iPad', devices['iPad Pro 11']], ['iPhone', devices['iPhone 14']]].map(async ([name, opt]) => {
  const ctx = await browser.newContext(opt), p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => logs.push(name + ': ' + e.message));
  const bild = async n => { if (BILD) await p.screenshot({ path: `${BILD}/seiten-${name}-${n}.png` }); };
  await p.goto(server.url); await p.waitForSelector('.baum-zeile', { state: 'attached' });

  // Daten: PDF-Notiz mit 3 Seiten, Aufmaß, Textfeld
  await p.evaluate(async bytes => {
    const s = await import('./js/store.js'), a = await import('./js/aufmass.js');
    const f = s.todoId();
    const { seitenInfo } = await import('./js/pdf.js');
    const u = new Uint8Array(bytes), info = await seitenInfo(new Blob([u]));
    await s.createPdfNote({ folderId: f, title: 'Musterplan', blob: new Blob([u], { type: 'application/pdf' }), seiten: info.seiten });
    const n = await s.createNote(f); await s.updateNote(n.id, { title: 'Besprechung' }); const pg = (await s.loadPages(n))[0];
    pg.objects.push({ id: 't1', typ: 'text', x: 300, y: 300, w: 300, h: 60, gr: 30, text: 'Kunde möchte <b>Dusche</b> bodeneben', c: '#111', rot: 0 }); await s.savePage(pg);
    const m = await s.createNote(f); const d = a.neuesAufmass(); d.raeume[0].name = 'Bad'; d.raeume[0].zeilen.boden = [{ id: 'z', t: '2,10x2,20 Dusche' }];
    await s.updateNote(m.id, { title: 'Aufmaß EG', art: 'aufmass', aufmass: d });
  }, [...plan]).catch(e => logs.push(name + ' Daten: ' + e.message));

  const suche = async t => {
    await p.evaluate(x => { location.hash = '#/suche/' + encodeURIComponent(x); }, t);
    await p.waitForFunction(() => { const e = document.querySelector('#treffer'); return e && !e.querySelector('.such-stand'); }, null, { timeout: 15000 }); await p.waitForTimeout(100);
  };
  // 1. Suche
  await suche('dusche');
  const texte = await p.locator('.treffer-liste button').allInnerTexts();
  pruefe(texte.length === 3 && await p.locator('.treffer-liste mark').count() >= 3, name + ': Dusche in PDF, Textfeld und Aufmaß gefunden und markiert');
  pruefe(texte.some(t => t.includes('Musterplan') && t.includes('Seite 3')), name + ': PDF-Treffer nennt Seite 3');
  pruefe(texte.some(t => t.includes('Bad') && t.includes('2,10x2,20 Dusche')), name + ': Aufmaß-Treffer nennt Raum und Zeile');
  pruefe(texte.some(t => t.includes('<b>Dusche</b>')), name + ': HTML im Text wird nicht ausgeführt');
  await bild('suche');
  await suche('musterplan ablauf'); pruefe(await p.locator('.treffer-liste button').count() === 1, name + ': Wort aus Titel und Wort aus Inhalt zusammen');
  await suche('gibtesnicht'); pruefe((await p.locator('#treffer').innerText()).includes('nicht in Handschrift'), name + ': ohne Treffer: Hinweis Handschrift');
  await suche('dusche'); await p.locator('.treffer-liste button:has-text("Musterplan")').click();
  await p.waitForSelector('.ed-page'); await p.waitForTimeout(300);
  pruefe((await p.locator('.ed-seitenzahl').innerText()).startsWith('Seite 3'), name + ': Treffer öffnet gleich Seite 3');

  // 2. Seitenübersicht
  const seiten = () => p.evaluate(async () => { const s = await import('./js/store.js'); const n = [...s.state.notes.values()].find(x => x.title === 'Musterplan'); const db = await new Promise(r => { const o = indexedDB.open('notizbuch'); o.onsuccess = () => r(o.result); });
    const g = (st, k) => new Promise(r => { const o = db.transaction(st).objectStore(st)[k === undefined ? 'getAll' : 'get'](k); o.onsuccess = () => r(o.result); });
    const nn = await g('notes', n.id), alle = (await g('pages')).filter(x => x.noteId === n.id); db.close();
    return nn.pageIds.map(id => { const x = alle.find(y => y.id === id); return x ? x.bg?.seite || 'leer' : 'fehlt'; }).join(',') + '|' + alle.length; });
  await p.click('.ed-seitenzahl'); await p.waitForSelector('.seiten-dlg');
  const karte = i => p.locator('.seiten-karte').nth(i).click(), knopf = async k => { await p.click(`.seiten-dlg [data-s=${k}]`); await p.waitForTimeout(250); };
  pruefe(await p.locator('.seiten-karte').count() === 3 && await p.locator('.seiten-karte').nth(2).getAttribute('aria-pressed') === 'true', name + ': 3 Seiten, aktuelle ausgewählt');
  await knopf('vor'); pruefe(await seiten() === '1,3,2|3', name + ': nach vorne: ' + await seiten());
  await knopf('kopie'); pruefe(await seiten() === '1,3,3,2|4', name + ': kopiert: ' + await seiten());
  await knopf('leer'); pruefe(await seiten() === '1,3,leer,3,2|5', name + ': leere Seite davor: ' + await seiten());
  await p.waitForFunction(() => document.querySelectorAll('.seiten-bild canvas').length === 5).catch(() => {});
  pruefe(await p.locator('.seiten-bild canvas').count() === 5, name + ': alle Vorschaubilder da');
  await bild('uebersicht');
  pruefe(await p.locator('.seiten-dlg').evaluate(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth && [...e.querySelectorAll('button[data-s]')].every(b => b.getBoundingClientRect().bottom <= innerHeight); }), name + ': Übersicht passt auf den Bildschirm');
  await knopf('weg'); pruefe(await seiten() === '1,3,3,2|4', name + ': leere Seite ohne Nachfrage gelöscht');
  await karte(0); await karte(3); await p.click('.seiten-dlg [data-s=weg]');
  await p.locator('dialog[open]').last().locator('button', { hasText: 'Löschen' }).click(); await p.waitForTimeout(250);
  pruefe(await seiten() === '3,3|2', name + ': zwei Seiten gelöscht: ' + await seiten());
  await knopf('undo'); pruefe(await seiten() === '1,3,3,2|4', name + ': Rückgängig holt beide zurück: ' + await seiten());
  for (let i = 0; i < 4; i++) if (await p.locator('.seiten-karte').nth(i).getAttribute('aria-pressed') !== 'true') await karte(i);
  pruefe(await p.locator('.seiten-dlg [data-s=weg]').isDisabled(), name + ': alle Seiten löschen geht nicht');
  await knopf('fertig');
  await p.reload(); await p.waitForSelector('.ed-page');
  pruefe(await seiten() === '1,3,3,2|4' && (await p.locator('.ed-seitenzahl').innerText()).endsWith('von 4'), name + ': nach Neuladen gleich');
  await p.click('.ed-add'); await p.waitForTimeout(400); pruefe(await seiten() === '1,3,3,2,leer|5', name + ': „Neue Seite“ hängt hinten an');

  // 3. Radierer: nur die Stelle (Playwright rollt beim Klick auf „Neue Seite“ die Ansicht, das macht kein Finger)
  if (process.env.DIAG) console.log(name, await p.locator('.ed-view').evaluate(e => e.scrollTop));
  await p.locator('.ed-view').evaluate(e => { e.scrollTop = 0; });
  const r = await p.locator('.ed-page').last().boundingBox();
  const zug = (von, bis) => p.evaluate(([a, b]) => { const v = document.querySelector('.ed-view'); const ev = (t, x, y) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 5, isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 1, pressure: .5 }));
    ev('pointerdown', ...a); for (let i = 1; i <= 12; i++) ev('pointermove', a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12); ev('pointerup', ...b); }, [von, bis]);
  const striche = async () => { await p.waitForTimeout(650); return p.evaluate(async () => { const db = await new Promise(x => { const o = indexedDB.open('notizbuch'); o.onsuccess = () => x(o.result); }); const l = await new Promise(x => { const o = db.transaction('pages').objectStore('pages').getAll(); o.onsuccess = () => x(o.result); }); db.close(); return l.flatMap(y => y.strokes.map(s => s.pts.length / 3)); }); };
  const y = r.y + 120, x0 = r.x + r.width * .2, x1 = r.x + r.width * .8, xm = (x0 + x1) / 2;
  await p.click('[data-tool=pen]'); await zug([x0, y], [x1, y]);
  pruefe((await striche()).length === 1, name + ': ein Strich');
  await p.click('[data-tool=eraser]'); await p.click('[data-radierer=stelle]'); await zug([xm, y - 30], [xm, y + 30]);
  pruefe((await striche()).length === 2, name + ': in der Mitte aufgetrennt → 2 Striche'); await bild('radierer');
  await p.click('[data-a=undo]'); pruefe((await striche()).length === 1, name + ': Rückgängig → wieder 1');
  await p.click('[data-a=redo]'); pruefe((await striche()).length === 2, name + ': Wiederholen → 2');
  await zug([x0 - 15, y], [x1 + 15, y]); pruefe((await striche()).length === 0, name + ': entlang radiert → alles weg');
  await p.click('[data-a=undo]'); await p.click('[data-radierer=strich]'); await zug([x0 + 20, y - 30], [x0 + 20, y + 30]);
  pruefe((await striche()).length === 1, name + ': „Ganzer Strich“ nimmt das ganze Stück');
  await ctx.close();
}));
pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ':\n  ' + logs.join('\n  ') : ''));
await browser.close(); server.close();
console.log(fehler ? `${fehler} FEHLER` : 'Alles OK'); process.exit(fehler ? 1 : 0);
