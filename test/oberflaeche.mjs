// Test 0.7: Dateien hereinziehen, Importieren-Knopf (PDF + Foto), Vorschaubilder, Farben, Seitenleiste.
// node test/oberflaeche.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const SHOT = process.env.SHOT_DIR;
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
const logs = [];
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });

// Altbestand: Ordner mit den früheren gedämpften Farben, dann neue Version starten
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');
await page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = await new Promise(r => { const q = d.transaction('folders').objectStore('folders').getAll(); q.onsuccess = () => r(q.result); });
  const t = d.transaction(['folders', 'meta'], 'readwrite');
  for (const f of alle) t.objectStore('folders').put({ ...f, color: '#8a8687' });
  const auftrag = alle.find(f => f.name === 'Auftrag');
  t.objectStore('folders').put({ id: 'bv1', name: 'BV Lindenstraße', color: '#8a8687', parentId: auftrag.id, sort: 0, createdAt: 1, updatedAt: 1 });
  t.objectStore('meta').delete('farben2');
  await new Promise(r => { t.oncomplete = r; });
  d.close();
});
await page.reload();
await page.waitForSelector('.baum-zeile');
const farben = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.baum-zeile')].map(z => [z.querySelector('.nm').textContent, z.style.getPropertyValue('--farbe')])));
pruefe(farben['Auftrag'] === '#3a7bd5' && farben['Offen'] === '#e09f3e' && farben['Abgeschlossene BV'] === '#6a994e', 'Farben nach Namen umgestellt (Auftrag blau, Offen orange, Abg. BV grün)');
await page.click('.baum-zeile:has-text("Auftrag") .nm');
await page.waitForSelector('.kachel:has-text("BV Lindenstraße")');
pruefe((await page.getAttribute('.kachel:has-text("BV Lindenstraße")', 'style')).includes('#3a7bd5'), 'Unterordner zeigt Farbe des Hauptordners');

// PDF erzeugen
const pdfSeite = await browser.newPage();
await pdfSeite.setContent('<h1 style="font:60px Helvetica">Rechnung Muster</h1><p style="font:30px Helvetica">Fliesen 60x60</p>');
const pdf = await pdfSeite.pdf({ format: 'A4', landscape: true });
const png = await pdfSeite.screenshot({ clip: { x: 0, y: 0, width: 600, height: 400 } });
await pdfSeite.close();
fs.writeFileSync('/tmp/nb-foto.png', png);

// 1. PDF in die Ordneransicht hereinziehen
const ablegen = (ziel, name, b64, typ) => page.evaluate(async ({ ziel, name, b64, typ }) => {
  const daten = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const dt = new DataTransfer();
  dt.items.add(new File([daten], name, { type: typ }));
  const el = document.querySelector(ziel);
  const r = el.getBoundingClientRect();
  const opt = { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 20 };
  el.dispatchEvent(new DragEvent('dragenter', opt));
  el.dispatchEvent(new DragEvent('dragover', opt));
  const markiert = el.classList.contains('datei-ziel') || document.querySelector('#main').classList.contains('datei-ziel');
  el.dispatchEvent(new DragEvent('drop', opt));
  return markiert;
}, { ziel, name, b64, typ });
const markiert = await ablegen('#main .unterzeile', 'Rechnung Muster.pdf', pdf.toString('base64'), 'application/pdf');
await page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 15000 });
await page.click('.dlg .primaer');
pruefe(markiert, 'Beim Hereinziehen wird der Zielbereich markiert');
await page.waitForTimeout(500);
const notizen = () => page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const a = await new Promise(r => { const q = d.transaction('folders').objectStore('folders').getAll(); q.onsuccess = () => r(q.result); });
  const n = await new Promise(r => { const q = d.transaction('notes').objectStore('notes').getAll(); q.onsuccess = () => r(q.result); });
  d.close();
  return n.map(x => a.find(f => f.id === x.folderId)?.name + '/' + x.title);
});
pruefe((await notizen()).includes('Auftrag/Rechnung Muster'), 'PDF in offenen Ordner gezogen → dort angelegt');

// 2. PDF auf einen Ordner in der Seitenleiste ziehen
await ablegen('.baum-zeile[data-ordner]:nth-child(3)', 'Plan.pdf', pdf.toString('base64'), 'application/pdf');
await page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 15000 });
await page.click('.dlg .primaer');
const zielName = await page.evaluate(() => document.querySelector('.baum-zeile[data-ordner]:nth-child(3) .nm').textContent);
pruefe((await notizen()).includes(zielName + '/Plan'), `PDF auf Seitenleisten-Ordner gezogen → in „${zielName}“`);

// 3. Importieren-Knopf mit Foto
await page.click('.baum-zeile:has-text("Auftrag") .nm');
const [wahl] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a=importieren]')]);
await wahl.setFiles('/tmp/nb-foto.png');
await page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 15000 });
await page.click('.dlg .primaer');
pruefe((await notizen()).includes('Auftrag/nb-foto'), 'Importieren-Knopf: Foto als Notiz angelegt');

// 4. Vorschaubilder: ganze Seite, fehlende werden erzeugt
await page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const t = d.transaction(['thumbs', 'notes'], 'readwrite');
  const n = await new Promise(r => { const q = t.objectStore('notes').getAll(); q.onsuccess = () => r(q.result); });
  for (const x of n) { delete x.thumbAt; t.objectStore('notes').put(x); }
  t.objectStore('thumbs').clear();
  await new Promise(r => { t.oncomplete = r; });
  d.close();
});
await page.reload();
await page.waitForSelector('.karte');
await page.waitForFunction(() => [...document.querySelectorAll('.karte img')].every(i => !i.hidden && i.naturalWidth > 0), null, { timeout: 15000 });
const fit = await page.evaluate(() => getComputedStyle(document.querySelector('.karte img')).objectFit);
pruefe(fit === 'contain', 'Fehlende Vorschaubilder erzeugt, ganze Seite sichtbar (object-fit: contain)');
if (SHOT) await page.screenshot({ path: SHOT + '/15-design-b.png' });

pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ':\n  ' + logs.join('\n  ') : ''));
await browser.close();
server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
