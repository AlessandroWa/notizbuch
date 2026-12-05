// Test Schnell-Knöpfe beim Überfahren: Notiz X / Teilen, Ordner X / Teilen (ganzer Ordner als PDF).
// node test/schnellknoepfe.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, acceptDownloads: true });
const logs = [];
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(server.url);
await page.waitForSelector('.baum-zeile');
const daten = () => page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = s => new Promise(r => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  const x = { notes: await alle('notes'), folders: await alle('folders'), korb: await alle('papierkorb') }; d.close(); return x;
});
const neueNotiz = async titel => {
  await page.click('[data-a=neu]'); await page.click('.menue [data-k="notiz:liniert"]');
  await page.waitForSelector('.ed-page canvas.base');
  await page.fill('.ed-title', titel); await page.press('.ed-title', 'Enter');
  await page.click('[data-a=back]'); await page.waitForSelector(`.karte:has-text("${titel}")`);
};

// Aufbau: Auftrag/BV X mit 2 Notizen, dazu eine Notiz direkt in Auftrag
await page.click('.baum-zeile:has-text("Auftrag") .nm');
await neueNotiz('Lose');
await page.click('[data-a=neu]'); await page.click('.menue [data-k=ordner]');
await page.fill('.dlg input', 'BV X'); await page.click('.dlg .primaer');
await page.waitForSelector('h1:has-text("BV X")');
await neueNotiz('Eins'); await neueNotiz('Zwei');
await page.click('.krumen a:has-text("Auftrag")');
await page.waitForSelector('.kachel:has-text("BV X")');

// Unsichtbar ohne Maus, sichtbar beim Überfahren
const knopf = page.locator('.karte:has-text("Lose") [data-a=notiz-x]');
pruefe(await knopf.evaluate(b => getComputedStyle(b.parentElement).opacity) === '0', 'Knöpfe ohne Maus unsichtbar');
await page.hover('.karte:has-text("Lose")');
await page.waitForTimeout(200);
pruefe(await knopf.evaluate(b => getComputedStyle(b.parentElement).opacity) === '1', 'Knöpfe beim Überfahren sichtbar');

// Notiz teilen → PDF
let [dl] = await Promise.all([page.waitForEvent('download'), page.click('.karte:has-text("Lose") [data-a=notiz-teilen]')]);
pruefe(dl.suggestedFilename().endsWith('.pdf'), 'Notiz-Teilen erzeugt PDF');

// Notiz X → ohne Nachfrage weg, Rückgängig
await page.hover('.karte:has-text("Lose")');
await knopf.click();
await page.waitForSelector('#rueckgaengig.sichtbar');
let d = await daten();
pruefe(!(await page.locator('dialog[open]').count()) && !d.notes.some(n => n.title === 'Lose') && d.korb.length === 1, 'Notiz-X: ohne Nachfrage im Papierkorb');
await page.click('#rueckgaengig button');
await page.waitForSelector('.karte:has-text("Lose")');

// Ordner teilen → ein PDF mit beiden Notizen
await page.hover('.kachel:has-text("BV X")');
[dl] = await Promise.all([page.waitForEvent('download'), page.click('.kachel:has-text("BV X") [data-a=ordner-teilen]')]);
const pfad = await dl.path(); const fs = await import('node:fs');
const inhalt = fs.readFileSync(pfad, 'latin1');
pruefe(dl.suggestedFilename().includes('BV X') && /\/Count 2\b/.test(inhalt), 'Ordner-Teilen: ein PDF mit 2 Seiten');

// Ordner X → ohne Nachfrage weg, Rückgängig
await page.hover('.kachel:has-text("BV X")');
await page.click('.kachel:has-text("BV X") [data-a=ordner-x]');
await page.waitForSelector('#rueckgaengig.sichtbar');
d = await daten();
pruefe(!d.folders.some(f => f.name === 'BV X') && !(await page.locator('.kachel:has-text("BV X")').count()), 'Ordner-X: ohne Nachfrage weg, bleibt im Ordner Auftrag');
await page.click('#rueckgaengig button');
await page.waitForSelector('h1:has-text("BV X")');
d = await daten();
pruefe(d.folders.some(f => f.name === 'BV X') && d.notes.filter(n => ['Eins', 'Zwei'].includes(n.title)).length === 2, 'Rückgängig holt Ordner mit Inhalt zurück');

// Klick auf Kachel öffnet weiter den Ordner
await page.click('.krumen a:has-text("Auftrag")');
await page.waitForSelector('h1:has-text("Auftrag")');
await page.click('.kachel:has-text("BV X") b');
await page.waitForTimeout(300);
pruefe(await page.locator('h1:has-text("BV X")').count() === 1, 'Klick auf Kachel öffnet Ordner');
pruefe(!logs.length, 'keine Fehler in der Konsole' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
