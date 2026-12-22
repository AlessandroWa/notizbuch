// Test Papierkorb: Ordner löschen → Rückgängig, Notiz löschen → aus Papierkorb wiederherstellen, endgültig löschen.
// node test/papierkorb.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const SHOT = process.env.SHOT_DIR;
fs.mkdirSync('/tmp/nbk', { recursive: true });
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
const logs = [];
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');

const daten = () => page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = s => new Promise(r => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  const x = { folders: await alle('folders'), notes: await alle('notes'), pages: await alle('pages'), files: await alle('files'), korb: await alle('papierkorb') };
  d.close();
  const pfad = f => { const p = []; for (let g = f; g; g = x.folders.find(h => h.id === g.parentId)) p.unshift(g.name); return p.join('/'); };
  return { ...x, pfade: x.folders.map(pfad), notizen: x.notes.map(n => pfad(x.folders.find(f => f.id === n.folderId)) + '/' + n.title) };
});

// Aufbau: Auftrag/BV Test/Plan (PDF) + Notiz mit Handschrift
const pg = await browser.newPage(); await pg.setContent('<h1>Plan</h1>'); fs.writeFileSync('/tmp/nbk/Plan.pdf', await pg.pdf({ format: 'A4' })); await pg.close();
await page.click('.baum-zeile:has-text("Auftrag") .nm');
await page.click('[data-a=neu]'); await page.click('.menue [data-k=ordner]');
await page.fill('.dlg input', 'BV Test'); await page.click('.dlg .primaer');
await page.waitForSelector('h1:has-text("BV Test")');
const [w] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a=importieren]')]);
await w.setFiles('/tmp/nbk/Plan.pdf');
await page.waitForSelector('.dlg:not(.fortschritt) .primaer'); await page.click('.dlg .primaer');
await page.click('[data-a=neu]'); await page.click('.menue [data-k="notiz:liniert"]');
await page.waitForSelector('.ed-page canvas.base');
await page.fill('.ed-title', 'Aufmaß'); await page.press('.ed-title', 'Enter');
await page.evaluate(() => {
  const v = document.querySelector('.ed-view');
  const ev = (t, x) => v.dispatchEvent(new PointerEvent(t, { pointerType: 'pen', pointerId: 3, clientX: x, clientY: 300, pressure: .5, bubbles: true, cancelable: true }));
  ev('pointerdown', 200); for (let i = 1; i < 15; i++) ev('pointermove', 200 + i * 10); ev('pointerup', 350);
});
await page.waitForTimeout(600);
await page.click('[data-a=back]');
await page.waitForSelector('.karte:has-text("Aufmaß")');
let d = await daten();
pruefe(d.notizen.includes('Auftrag/BV Test/Plan') && d.notizen.includes('Auftrag/BV Test/Aufmaß'), 'Aufbau: Ordner mit PDF und Handschrift');

// 1. Ordner löschen → Rückgängig
await page.click('[data-a=ordner-menue]'); await page.click('.menue [data-k=del]');
pruefe((await page.locator('.dlg-text').innerText()).includes('Papierkorb'), 'Abfrage nennt den Papierkorb');
await page.click('.dlg .gefahr');
await page.waitForSelector('#rueckgaengig.sichtbar');
d = await daten();
pruefe(!d.pfade.includes('Auftrag/BV Test') && d.korb.length === 1, 'Ordner weg, liegt im Papierkorb');
await page.click('#rueckgaengig button');
await page.waitForSelector('h1:has-text("BV Test")');
d = await daten();
const aufmass = d.notes.find(n => n.title === 'Aufmaß');
pruefe(d.notizen.includes('Auftrag/BV Test/Plan') && d.notizen.includes('Auftrag/BV Test/Aufmaß') && d.korb.length === 0, 'Rückgängig: Ordner mit Notizen wieder da');
pruefe(d.pages.find(p => p.noteId === aufmass.id)?.strokes.length === 1, 'Handschrift wieder da');
const plan = d.notes.find(n => n.title === 'Plan');
pruefe(d.files.some(f => f.id === d.pages.find(p => p.noteId === plan.id).bg.fileId), 'PDF wieder da');
await page.click('.karte:has-text("Plan") [data-a=oeffnen]');
await page.waitForTimeout(1200);
const dunkel = await page.evaluate(() => { const c = document.querySelector('.ed-page canvas.bg'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < x.length; i += 16) if (x[i] < 100) n++; return n; });
pruefe(dunkel > 30, 'Wiederhergestellte PDF wird angezeigt');
await page.click('[data-a=back]');

// 2. Notiz löschen → im Papierkorb wiederherstellen
await page.waitForSelector('.karte:has-text("Aufmaß")');
await page.click('.karte:has-text("Aufmaß") [data-a=notiz-menue]'); await page.click('.menue [data-k=del]'); await page.click('.dlg .gefahr');
await page.waitForTimeout(300);
pruefe((await daten()).notes.every(n => n.title !== 'Aufmaß'), 'Notiz gelöscht');
await page.click('[data-a=papierkorb]');
await page.waitForSelector('.korb-eintrag:has-text("Aufmaß")');
pruefe((await page.locator('#korb-anz').innerText()) === '1', 'Papierkorb zeigt Anzahl in der Seitenleiste');
if (SHOT) await page.screenshot({ path: SHOT + '/16-papierkorb.png' });
await page.click('.korb-eintrag:has-text("Aufmaß") [data-a=korb-zurueck]');
await page.waitForSelector('.karte:has-text("Aufmaß")');
pruefe((await daten()).notizen.includes('Auftrag/BV Test/Aufmaß'), 'Notiz aus dem Papierkorb zurück am alten Platz');

// 3. Endgültig löschen
await page.click('.karte:has-text("Aufmaß") [data-a=notiz-menue]'); await page.click('.menue [data-k=del]'); await page.click('.dlg .gefahr');
await page.click('[data-a=papierkorb]');
await page.click('.korb-eintrag [data-a=korb-weg]'); await page.click('.dlg .gefahr');
await page.waitForTimeout(300);
pruefe((await daten()).korb.length === 0 && await page.locator('.leer:has-text("leer")').count() === 1, 'Endgültig gelöscht, Papierkorb leer');

// 4. Nach 30 Tagen wird automatisch aufgeräumt
await page.click('.baum-zeile:has-text("BV Test") .nm');
await page.click('[data-a=ordner-menue]'); await page.click('.menue [data-k=del]'); await page.click('.dlg .gefahr');
for (let i = 0; i < 30 && (await daten()).korb.length === 0; i++) await page.waitForTimeout(100);
await page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const a = await new Promise(r => { const q = d.transaction('papierkorb').objectStore('papierkorb').getAll(); q.onsuccess = () => r(q.result); });
  const t = d.transaction('papierkorb', 'readwrite');
  for (const e of a) t.objectStore('papierkorb').put({ ...e, am: Date.now() - 31 * 86400000 });
  await new Promise(r => { t.oncomplete = r; }); d.close();
});
await page.reload(); await page.waitForSelector('.baum-zeile'); await page.waitForTimeout(1500);
pruefe((await daten()).korb.length === 0, 'Einträge älter als 30 Tage werden entfernt');

pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ':\n  ' + logs.join('\n  ') : ''));
await browser.close();
server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
