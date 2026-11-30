// Test: Notizen aus Notability im To Do automatisch einsortieren.  node test/todo.mjs
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
const logs = [];
page.on('pageerror', e => logs.push(e.message));
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');
await page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = await new Promise(r => { const q = d.transaction('folders').objectStore('folders').getAll(); q.onsuccess = () => r(q.result); });
  const abg = alle.find(f => f.name === 'Abgeschlossene BV'), todo = alle.find(f => f.system === 'todo');
  const j = Date.now(), t = d.transaction(['folders', 'notes', 'pages'], 'readwrite');
  // Der Nutzer hat "BV Alt" nach "Abgeschlossene BV" verschoben
  t.objectStore('folders').put({ id: 'bv', name: 'BV Alt', color: '#577590', parentId: abg.id, sort: 0, createdAt: j, updatedAt: j });
  t.objectStore('folders').put({ id: 'pl', name: 'Pläne', color: '#577590', parentId: 'bv', sort: 0, createdAt: j, updatedAt: j });
  const notiz = (id, ordner, quelle) => {
    t.objectStore('notes').put({ id, folderId: ordner, title: id, pageIds: ['p' + id], createdAt: j, updatedAt: j, syncAt: j, ...(quelle ? { quelle } : {}) });
    t.objectStore('pages').put({ id: 'p' + id, noteId: id, w: 1000, h: 1414, paper: 'blanko', strokes: [], objects: [] });
  };
  notiz('EG', 'pl', 'notability:Auftrag/BV Alt/Pläne/EG.pdf');      // liegt richtig
  notiz('OG', todo.id, 'notability:Auftrag/BV Alt/Pläne/OG.pdf');   // im To Do, Geschwister in Abg. BV/BV Alt/Pläne
  notiz('Angebot', todo.id, 'notability:Offen/Kunde Neu/Angebot.pdf'); // im To Do, Ordner gibt es nicht
  notiz('Eigene', todo.id, null);                                     // eigene Notiz
  await new Promise(r => { t.oncomplete = r; }); d.close();
});
await page.reload();
await page.click('.baum-zeile:has-text("To Do") .nm');
await page.waitForSelector('.einsortier-hinweis');
pruefe((await page.locator('.einsortier-hinweis').innerText()).includes('2 Notizen'), 'Hinweis im To Do: 2 Notizen aus Notability');
await page.click('[data-a=todo-einsortieren]');
await page.waitForSelector('.dlg:not(.fortschritt) .primaer');
console.log('     ' + await page.locator('.dlg .dlg-text').innerText());
await page.click('.dlg .primaer');
const ort = await page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const a = await new Promise(r => { const q = d.transaction('folders').objectStore('folders').getAll(); q.onsuccess = () => r(q.result); });
  const n = await new Promise(r => { const q = d.transaction('notes').objectStore('notes').getAll(); q.onsuccess = () => r(q.result); });
  d.close();
  const pfad = f => { const p = []; for (let g = f; g; g = a.find(h => h.id === g.parentId)) p.unshift(g.name); return p.join('/'); };
  return Object.fromEntries(n.map(x => [x.title, pfad(a.find(f => f.id === x.folderId))]));
});
pruefe(ort.OG === 'Abgeschlossene BV/BV Alt/Pläne', 'Notiz folgt ihren Geschwistern (auch in verschobenes BV)');
pruefe(ort.Angebot === 'Offen/Kunde Neu', 'Ohne Geschwister: nach Notability-Pfad');
pruefe(ort.Eigene === 'To Do', 'Eigene Notiz bleibt im To Do');
pruefe(await page.locator('.einsortier-hinweis').count() === 0, 'Hinweis verschwindet danach');
pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
