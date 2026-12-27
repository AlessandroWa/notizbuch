// Test OneDrive-Abgleich mit zwei Geräten und einem nachgestellten Microsoft-Dienst (Anmeldung + Graph).
// node test/onedrive.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();

// ---------- Nachgestellter Microsoft-Dienst ----------
const ablage = new Map(); // Pfad -> {daten: Buffer, typ, ver}
const uploads = new Map();
let anfragen = 0;
const linkAnfragen = [];
let refreshAbgelaufen = false, stillGeht = true, stillVersuche = 0, letzterPrompt, letzterHint;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const item = (p, e) => ({ name: p.split('/').pop(), eTag: `"${e.ver}"`, size: e.daten.length, file: { mimeType: e.typ }, '@microsoft.graph.downloadUrl': 'https://download.fake/' + encodeURIComponent(p) });
const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
let ver = 0;
async function microsoft(route) {
  const req = route.request(), url = new URL(req.url()), m = req.method();
  anfragen++;
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  if (url.host === 'login.microsoftonline.com') {
    if (url.pathname.endsWith('/authorize')) {
      letzterPrompt = url.searchParams.get('prompt'); letzterHint = url.searchParams.get('login_hint');
      if (url.searchParams.get('prompt') === 'none') { stillVersuche++; if (!stillGeht) return route.fulfill({ status: 302, headers: { location: url.searchParams.get('redirect_uri') + '?error=login_required&state=' + url.searchParams.get('state') } }); }
      const ziel = url.searchParams.get('redirect_uri') + '?code=TESTCODE&state=' + url.searchParams.get('state');
      return route.fulfill({ status: 302, headers: { location: ziel } });
    }
    const f = new URLSearchParams(req.postData() || '');
    if (f.get('grant_type') === 'authorization_code' && (!f.get('code_verifier') || f.get('code') !== 'TESTCODE')) return json(route, 400, { error: 'invalid_grant' });
    if (f.get('grant_type') === 'refresh_token' && refreshAbgelaufen) return json(route, 400, { error: 'invalid_grant', error_description: 'AADSTS700084: refresh token expired' });
    if (f.get('grant_type') === 'authorization_code') refreshAbgelaufen = false;
    return json(route, 200, { access_token: 'AT' + Date.now(), refresh_token: 'RT', expires_in: 3600, refresh_token_expires_in: 86400 });
  }
  if (url.host === 'download.fake') {
    const e = ablage.get(decodeURIComponent(url.pathname.slice(1)));
    return e ? route.fulfill({ status: 200, headers: { ...CORS, 'content-type': e.typ }, body: e.daten }) : route.fulfill({ status: 404, headers: CORS });
  }
  if (url.host === 'upload.fake') {
    const p = decodeURIComponent(url.pathname.slice(1)), [, a, , g] = req.headers()['content-range'].match(/bytes (\d+)-(\d+)\/(\d+)/);
    const teile = uploads.get(p) || []; teile.push(req.postDataBuffer()); uploads.set(p, teile);
    const daten = Buffer.concat(teile);
    if (daten.length < +g) return json(route, 202, { nextExpectedRanges: [daten.length + '-'] });
    uploads.delete(p);
    const e = { daten, typ: 'application/octet-stream', ver: ++ver }; ablage.set(p, e);
    return json(route, 201, item(p, e));
  }
  if (!req.headers().authorization?.startsWith('Bearer AT')) return json(route, 401, { error: 'unauthenticated' });
  if (url.pathname === '/v1.0/me') return json(route, 200, { userPrincipalName: 'test@beispiel.de' });
  const roh = decodeURIComponent(url.pathname.replace('/v1.0/me/drive/root:/', ''));
  const [p, aktion] = roh.split(':/');
  if (aktion === 'content' && m === 'PUT') {
    const alt = ablage.get(p), im = req.headers()['if-match'];
    if (im && alt && im !== `"${alt.ver}"`) return json(route, 412, { error: 'precondition' });
    const e = { daten: req.postDataBuffer() || Buffer.alloc(0), typ: req.headers()['content-type'] || 'application/octet-stream', ver: ++ver };
    ablage.set(p, e);
    return json(route, 201, item(p, e));
  }
  if (aktion === 'createLink' && m === 'POST') { linkAnfragen.push({ p, body: JSON.parse(req.postData()) }); return json(route, 200, { link: { webUrl: 'https://link.fake/' + encodeURIComponent(p) } }); }
  if (aktion === 'createUploadSession') return json(route, 200, { uploadUrl: 'https://upload.fake/' + encodeURIComponent(p) });
  if (aktion === 'children') {
    const unter = [...ablage.entries()].filter(([k]) => k.startsWith(p + '/'));
    if (!unter.length) return json(route, 404, { error: 'itemNotFound' });
    const dateien = unter.filter(([k]) => !k.slice(p.length + 1).includes('/')).map(([k, e]) => item(k, e));
    const ordner = [...new Set(unter.map(([k]) => k.slice(p.length + 1)).filter(r => r.includes('/')).map(r => r.split('/')[0]))].map(name => ({ name, folder: { childCount: 1 } }));
    return json(route, 200, { value: [...ordner, ...dateien] });
  }
  if (m === 'DELETE') {
    const alt = ablage.get(p), im = req.headers()['if-match'];
    if (!alt) return json(route, 404, { error: 'itemNotFound' });
    if (im && im !== `"${alt.ver}"`) return json(route, 412, { error: 'precondition' });
    ablage.delete(p); return route.fulfill({ status: 204, headers: CORS });
  }
  const e = ablage.get(p);
  return e ? json(route, 200, item(p, e)) : json(route, 404, { error: 'itemNotFound' });
}

async function geraet(name) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await ctx.route(/login\.microsoftonline\.com|graph\.microsoft\.com|download\.fake|upload\.fake/, microsoft);
  const page = await ctx.newPage();
  page.logs = [];
  page.on('pageerror', e => page.logs.push(name + ' pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page.logs.push(name + ': ' + m.text()); });
  await page.goto(server.url);
  await page.waitForSelector('.baum-zeile');
  return { ctx, page };
}
async function anmelden(page) {
  await page.click('[data-a=einstellungen]');
  await page.fill('#sync-client', '11111111-2222-3333-4444-555555555555');
  await page.click('[data-a=sync-konfig]');
  await page.click('.dlg .primaer');
  await page.click('[data-a=sync-an]');
  await page.waitForFunction(() => /abgeglichen \d/.test(document.getElementById('sync-zeile')?.textContent || ''), null, { timeout: 20000 });
}
async function abgleich(page) {
  if (page.url().includes('#/notiz/')) { await page.goto(server.url + '#/einstellungen'); await page.waitForSelector('#sync-status'); }
  const f = await page.evaluate(async () => { await window.notizbuchSync.abgleichen(); await window.notizbuchSync.abgleichen(); return window.notizbuchSync.status.fehler; });
  if (f) console.log('     Status: ' + f);
}
const daten = page => page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = s => new Promise(r => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  const x = { folders: await alle('folders'), notes: await alle('notes'), pages: await alle('pages'), files: (await alle('files')).map(f => ({ id: f.id, size: f.blob.size })) };
  d.close();
  return x;
});
async function schreibe(page, y, id) {
  await page.evaluate(({ y, id }) => {
    const v = document.querySelector('.ed-view');
    const ev = (t, x) => v.dispatchEvent(new PointerEvent(t, { pointerType: 'pen', pointerId: id, clientX: x, clientY: y, pressure: 0.5, bubbles: true, cancelable: true }));
    ev('pointerdown', 200); for (let i = 1; i < 20; i++) ev('pointermove', 200 + i * 12); ev('pointerup', 440);
  }, { y, id });
  await page.waitForTimeout(600);
}

// ---------- Gerät A: anmelden, Ordner + Notiz anlegen ----------
const A = await geraet('A');
await anmelden(A.page);
pruefe(ablage.has('Notizbuch/index.json'), 'A: angemeldet, Ordnerliste in OneDrive');
pruefe((await A.page.locator('#sync-zeile').innerText()).includes('abgeglichen'), 'Statuszeile zeigt „abgeglichen“');
await A.page.click('.baum-zeile:has-text("Auftrag")');
await A.page.click('[data-a=neu]'); await A.page.click('.menue [data-k=ordner]');
await A.page.fill('.dlg input', 'BV Synctest'); await A.page.click('.dlg .primaer');
await A.page.waitForSelector('h1:has-text("BV Synctest")');
await A.page.click('[data-a=neu]'); await A.page.click('.menue [data-k="notiz:kariert"]');
await A.page.waitForSelector('.ed-page canvas.base');
await A.page.fill('.ed-title', 'Aufmaß Bad'); await A.page.press('.ed-title', 'Enter');
await schreibe(A.page, 300, 3);
await schreibe(A.page, 360, 4);
await abgleich(A.page);
let dA = await daten(A.page);
const notiz = dA.notes.find(n => n.title === 'Aufmaß Bad');
pruefe(notiz && ablage.has(`Notizbuch/notizen/${notiz.id}.json`), 'A: Notiz in OneDrive hochgeladen');

// PDF auf A importieren (Datei > 4 MB, damit das Hochladen in Stücken geprüft wird)
const pdfSeite = await A.ctx.newPage();
await pdfSeite.setContent('<h1>Plan</h1>' + '<p>' + 'x'.repeat(200) + '</p>'.repeat(1));
let pdf = await pdfSeite.pdf({ format: 'A4' });
await pdfSeite.close();
pdf = Buffer.concat([pdf, Buffer.from('\n%' + 'p'.repeat(4.5 * 1024 * 1024) + '\n')]); // Kommentar am Ende = größer, bleibt gültig
fs.writeFileSync('/tmp/nb-gross.pdf', pdf);
await A.page.goto(server.url + '#/ordner/' + notiz.folderId);
await A.page.click('[data-a=neu]');
const [wahl] = await Promise.all([A.page.waitForEvent('filechooser'), A.page.click('.menue [data-k=pdf]')]);
await wahl.setFiles('/tmp/nb-gross.pdf');
await A.page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 20000 });
await A.page.click('.dlg .primaer');
await abgleich(A.page);
dA = await daten(A.page);
const pdfDatei = dA.files[0];
pruefe(pdfDatei && ablage.get('Notizbuch/dateien/' + pdfDatei.id)?.daten.length === pdfDatei.size, 'A: große PDF in Stücken hochgeladen (' + Math.round(pdfDatei.size / 1048576 * 10) / 10 + ' MB)');

// ---------- Gerät B: anmelden, alles kommt an ----------
const B = await geraet('B');
await anmelden(B.page);
let dB = await daten(B.page);
const pfade = x => x.folders.map(f => { const p = []; for (let g = f; g; g = x.folders.find(h => h.id === g.parentId)) p.unshift(g.name); return p.join('/'); }).sort();
pruefe(pfade(dB).includes('Auftrag/BV Synctest'), 'B: Ordner von A angekommen');
pruefe(dB.folders.length === dA.folders.length && new Set(pfade(dB)).size === pfade(dB).length, 'B: Startordner nicht doppelt (' + dB.folders.length + ' Ordner)');
const nB = dB.notes.find(n => n.id === notiz.id);
pruefe(nB && dB.pages.find(p => p.noteId === notiz.id)?.strokes.length === 2, 'B: Notiz mit Handschrift angekommen');
pruefe(dB.files.some(f => f.id === pdfDatei.id && f.size === pdfDatei.size), 'B: PDF angekommen');
await B.page.goto(server.url + '#/ordner/' + notiz.folderId);
await B.page.waitForSelector('.karte');
pruefe(await B.page.locator('.karte').count() === 2, 'B: beide Notizen in der Ordneransicht');

// ---------- B ändert, A holt ----------
await B.page.goto(server.url + '#/notiz/' + notiz.id);
await B.page.waitForSelector('.ed-page canvas.base');
await schreibe(B.page, 420, 5);
await B.page.fill('.ed-title', 'Aufmaß Bad OG'); await B.page.press('.ed-title', 'Enter');
await abgleich(B.page);
await abgleich(A.page);
dA = await daten(A.page);
pruefe(dA.notes.find(n => n.id === notiz.id)?.title === 'Aufmaß Bad OG' && dA.pages.find(p => p.noteId === notiz.id).strokes.length === 3, 'A: Änderung von B angekommen');

// ---------- Konflikt: beide offline ändern ----------
await A.ctx.setOffline(true);
await A.page.goto(server.url + '#/notiz/' + notiz.id);
await A.page.waitForSelector('.ed-page canvas.base');
await schreibe(A.page, 480, 6);
await A.page.goto(server.url + '#/ordner/' + notiz.folderId);
await B.page.goto(server.url + '#/notiz/' + notiz.id);
await B.page.waitForSelector('.ed-page canvas.base');
await schreibe(B.page, 540, 7);
await abgleich(B.page);
await A.ctx.setOffline(false);
await abgleich(A.page);
dA = await daten(A.page);
const kopie = dA.notes.find(n => n.title.includes('(Konflikt)'));
pruefe(kopie, 'Konflikt: beide Fassungen bleiben erhalten (Kopie „(Konflikt)“)');
await abgleich(B.page);
dB = await daten(B.page);
pruefe(dB.notes.some(n => n.title.includes('(Konflikt)')), 'Konflikt-Kopie auch auf B');

// ---------- Löschen auf A kommt auf B an ----------
await A.page.goto(server.url + '#/suche/Konflikt');
await A.page.click('.karte [data-a=notiz-menue]');
await A.page.click('.menue [data-k=del]');
await A.page.click('.dlg .gefahr');
await abgleich(A.page);
await abgleich(B.page);
dB = await daten(B.page);
pruefe(!dB.notes.some(n => n.title.includes('(Konflikt)')), 'Löschen kommt auf dem anderen Gerät an');
pruefe(dB.files.some(f => f.id === pdfDatei.id), 'Geteilte PDF bleibt erhalten');

// ---------- Ordner verschieben auf B kommt auf A an ----------
await B.page.goto(server.url + '#/ordner/' + notiz.folderId);
await B.page.click('[data-a=ordner-menue]');
await B.page.click('.menue [data-k=move]');
await B.page.click('.dlg .baum-zeile:has-text("Abgeschlossene BV")');
await abgleich(B.page);
await abgleich(A.page);
dA = await daten(A.page);
pruefe(pfade(dA).includes('Abgeschlossene BV/BV Synctest'), 'Ordner verschoben (B → A)');

// ---------- Aus OneDrive übernehmen (Notability-Ordner, nur lesen) ----------
const nbPdf = (pfad, daten) => ablage.set(pfad, { daten, typ: 'application/pdf', ver: ++ver });
nbPdf('Notability/Auftrag/BV Cloud/Plan EG.pdf', pdf.subarray(0, 4000).length ? fs.readFileSync('/tmp/nb-gross.pdf') : pdf);
const klein = await (async () => { const pg = await A.ctx.newPage(); await pg.setContent('<h1>Angebot</h1>'); const b = await pg.pdf({ format: 'A4' }); await pg.close(); return b; })();
nbPdf('Notability/Offen/Kunde Cloud/Angebot.pdf', klein);
nbPdf('Notability/Offen/Kunde Cloud/NBMetadataCache.pdf', klein);
nbPdf('Notability/Privat/Garten/Skizze.pdf', klein);
const vorher = JSON.stringify([...ablage.entries()].filter(([k]) => k.startsWith('Notability/')).map(([k, e]) => [k, e.ver]));
await A.page.goto(server.url + '#/einstellungen');
await A.page.click('[data-a=notability-od]');
await A.page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 30000 });
let bericht = await A.page.locator('.dlg .dlg-text').innerText();
await A.page.click('.dlg .primaer');
console.log('     Bericht: ' + bericht.replace(/\n/g, ' | '));
dA = await daten(A.page);
pruefe(/In der Auswahl: 3 PDFs/.test(bericht) && /Neu übernommen: 3/.test(bericht), 'Aus OneDrive übernommen: 3 PDFs (NBMetadataCache übersprungen)');
pruefe(pfade(dA).includes('Auftrag/BV Cloud') && pfade(dA).includes('Offen/Kunde Cloud') && pfade(dA).includes('Privat/Garten'), 'Ordner wie in Notability angelegt');
pruefe(JSON.stringify([...ablage.entries()].filter(([k]) => k.startsWith('Notability/')).map(([k, e]) => [k, e.ver])) === vorher, 'Notability-Ordner in OneDrive unverändert (nur gelesen)');
await A.page.click('[data-a=notability-od]');
await A.page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 30000 });
bericht = await A.page.locator('.dlg .dlg-text').innerText();
await A.page.click('.dlg .primaer');
pruefe(/Neu übernommen: 0/.test(bericht) && /Schon vorhanden: 3/.test(bericht), 'Zweites Mal: nichts doppelt');

// B drückt danach auch "Aus OneDrive übernehmen": erst Abgleich, dann nichts doppelt
await B.page.goto(server.url + '#/einstellungen');
await B.page.click('[data-a=notability-od]');
await B.page.waitForSelector('.dlg:not(.fortschritt) .primaer', { timeout: 30000 });
bericht = await B.page.locator('.dlg .dlg-text').innerText();
await B.page.click('.dlg .primaer');
pruefe(/Neu übernommen: 0/.test(bericht), 'Zweites Gerät übernimmt nichts doppelt (' + bericht.split('\n')[1] + ')');
dB = await daten(B.page);
pruefe(dB.notes.filter(n => n.quelle?.includes('BV Cloud')).length === 1, 'Notiz aus OneDrive nur einmal vorhanden');

// ---------- Knopf "Jetzt aktualisieren" ----------
await B.page.goto(server.url + '#/ordner/' + notiz.folderId);
await B.page.click('[data-a=neu]'); await B.page.click('.menue [data-k="notiz:liniert"]');
await B.page.waitForSelector('.ed-title');
await B.page.fill('.ed-title', 'Neu auf B'); await B.page.press('.ed-title', 'Enter');
await B.page.click('[data-a=back]');
await B.page.click('#aktualisieren');
await B.page.waitForSelector('#hinweis.sichtbar');
pruefe((await B.page.locator('#hinweis').innerText()).startsWith('Alles aktuell'), 'B: Knopf „Aktualisieren“ meldet „Alles aktuell“');
await A.page.goto(server.url + '#/ordner/' + notiz.folderId);
await A.page.click('#aktualisieren');
await A.page.waitForSelector('.karte:has-text("Neu auf B")', { timeout: 15000 });
pruefe(true, 'A: nach „Aktualisieren“ ist die neue Notiz von B sofort da');

// ---------- Eingang: Dateien in OneDrive/Notizbuch-Eingang/<Ordner>/ ----------
pruefe(ablage.has('Notizbuch-Eingang/LIES MICH.txt'), 'Eingangsordner mit Erklärung angelegt');
nbPdf('Notizbuch-Eingang/Auftrag/BV Synctest/Rechnung Eingang.pdf', klein);
nbPdf('Notizbuch-Eingang/Offen/Kunde Eingang/Angebot Eingang.pdf', klein);
nbPdf('Notizbuch-Eingang/Lose.pdf', klein);
// beide Geräte gleichen fast gleichzeitig ab: trotzdem nichts doppelt
await Promise.all([A.page.evaluate(() => window.notizbuchSync.abgleichen()), B.page.evaluate(() => window.notizbuchSync.abgleichen())]);
await abgleich(A.page); await abgleich(B.page); await abgleich(A.page);
dA = await daten(A.page); dB = await daten(B.page);
const ortA = x => x.notes.filter(n => /Eingang|Lose/.test(n.title)).map(n => { const p = []; for (let g = x.folders.find(f => f.id === n.folderId); g; g = x.folders.find(h => h.id === g.parentId)) p.unshift(g.name); return p.join('/') + '/' + n.title; }).sort();
console.log('     A: ' + ortA(dA).join(' | '));
pruefe(ortA(dA).length === 3 && ortA(dA).some(p => p.endsWith('BV Synctest/Rechnung Eingang')) && ortA(dA).includes('Offen/Kunde Eingang/Angebot Eingang') && ortA(dA).includes('To Do/Lose'), 'Eingang: Dateien in die richtigen Ordner übernommen (BV auch nach Verschieben gefunden)');
pruefe(JSON.stringify(ortA(dA)) === JSON.stringify(ortA(dB)), 'Eingang: auf beiden Geräten gleich, nichts doppelt');
pruefe(![...ablage.keys()].some(k => k.startsWith('Notizbuch-Eingang/') && k.endsWith('.pdf')), 'Eingang danach leer');

// ---------- Anmeldung nach 24 h abgelaufen ----------
// a) stille Erneuerung klappt: App holt sich beim Abgleich selbst eine neue Anmeldung
await A.page.goto(server.url + '#/ordner/' + notiz.folderId);
await A.page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const t = d.transaction('meta', 'readwrite'); const s = t.objectStore('meta');
  const tok = await new Promise(r => { const q = s.get('onedrive'); q.onsuccess = () => r(q.result); });
  s.put({ ...tok, exp: 0 }); await new Promise(r => { t.oncomplete = r; }); d.close();
  localStorage.removeItem('nb.stillVersuch');
});
refreshAbgelaufen = true;
await A.page.reload();
await A.page.waitForFunction(() => /abgeglichen \d/.test(document.getElementById('sync-zeile')?.textContent || ''), null, { timeout: 20000 });
pruefe(stillVersuche >= 1 && !refreshAbgelaufen, 'Abgelaufene Anmeldung wird beim Öffnen still erneuert (ohne Passwort)');
// b) stille Erneuerung geht nicht: deutlicher Hinweis mit "Neu anmelden"
stillGeht = false; refreshAbgelaufen = true;
await A.page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const t = d.transaction('meta', 'readwrite'); const s = t.objectStore('meta');
  const tok = await new Promise(r => { const q = s.get('onedrive'); q.onsuccess = () => r(q.result); });
  s.put({ ...tok, exp: 0 }); await new Promise(r => { t.oncomplete = r; }); d.close();
  localStorage.removeItem('nb.stillVersuch');
});
await A.page.reload();
await A.page.waitForSelector('#anmelde-banner', { timeout: 20000 });
pruefe(await A.page.locator('#anmelde-banner').isVisible(), 'Wenn es nicht still geht: deutlicher Hinweis „Anmeldung abgelaufen“');
pruefe(/abgelaufen/.test(await A.page.locator('#anmelde-banner').innerText()) && await A.page.evaluate(async () => { const s = await import('./js/store.js'), y = await import('./js/sync.js'); const a = await y.offeneNotizen(); const n = [...s.state.notes.values()][0]; await s.updateNote(n.id, { title: n.title }, { touch: false }); return (await y.offeneNotizen()) === a + 1; }), 'Zahl der Notizen, die noch nicht in OneDrive sind');
stillGeht = true;
await A.page.click('#anmelde-banner button');
await A.page.waitForFunction(() => /abgeglichen \d/.test(document.getElementById('sync-zeile')?.textContent || ''), null, { timeout: 20000 });
pruefe(await A.page.locator('#anmelde-banner').count() === 0, 'Nach „Neu anmelden“ läuft der Abgleich wieder');

// ---------- Hinweis, bevor die Anmeldung abläuft ----------
await A.page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const t = d.transaction('meta', 'readwrite'), s = t.objectStore('meta');
  const tok = await new Promise(r => { const q = s.get('onedrive'); q.onsuccess = () => r(q.result); });
  s.put({ ...tok, rtEnde: Date.now() + 2 * 3600000 }); await new Promise(r => { t.oncomplete = r; }); d.close();
});
await A.page.goto(server.url + '#/ordner/' + notiz.folderId); await A.page.reload();
await A.page.waitForSelector('[data-a=ablauf-verlaengern]', { timeout: 20000 });
pruefe(/läuft um \d\d:\d\d Uhr ab/.test(await A.page.locator('#hinweise').innerText()), '2 Stunden vor Ablauf: Hinweis mit Uhrzeit');
await A.page.click('[data-a=ablauf-spaeter]');
pruefe(await A.page.locator('[data-a=ablauf-verlaengern]').count() === 0, '„Später“ blendet den Hinweis aus');
await A.page.evaluate(() => localStorage.removeItem('nb.ablaufSpaeter')); await A.page.reload();
await A.page.click('[data-a=ablauf-verlaengern]');
await A.page.waitForFunction(() => /abgeglichen \d/.test(document.getElementById('sync-zeile')?.textContent || ''), null, { timeout: 20000 });
pruefe(letzterPrompt === null && letzterHint === 'test@beispiel.de' && await A.page.locator('[data-a=ablauf-verlaengern]').count() === 0, 'Verlängern: ohne Kontoauswahl, danach kein Hinweis mehr');

// ---------- Doppelte Ordner (z. B. auf zwei Geräten getrennt übernommen) zusammenführen ----------
await A.page.evaluate(async () => {
  const d = await new Promise(r => { const q = indexedDB.open('notizbuch'); q.onsuccess = () => r(q.result); });
  const alle = await new Promise(r => { const q = d.transaction('folders').objectStore('folders').getAll(); q.onsuccess = () => r(q.result); });
  const auftrag = alle.find(f => f.name === 'Auftrag' && !f.parentId);
  const t = d.transaction(['folders', 'notes', 'pages'], 'readwrite');
  const j = Date.now();
  t.objectStore('folders').put({ id: 'dop1', name: 'BV Doppelt', color: '#577590', parentId: auftrag.id, sort: 50, createdAt: j, updatedAt: j });
  t.objectStore('folders').put({ id: 'dop2', name: 'BV Doppelt', color: '#577590', parentId: auftrag.id, sort: 51, createdAt: j + 1, updatedAt: j });
  t.objectStore('folders').put({ id: 'dop2a', name: 'Pläne', color: '#577590', parentId: 'dop2', sort: 0, createdAt: j, updatedAt: j });
  t.objectStore('folders').put({ id: 'dop1a', name: 'Pläne', color: '#577590', parentId: 'dop1', sort: 0, createdAt: j, updatedAt: j });
  for (const [id, f, q, s] of [['n1', 'dop1a', 'notability:Auftrag/BV Doppelt/Pläne/EG.pdf', []], ['n2', 'dop2a', 'notability:Auftrag/BV Doppelt/Pläne/EG.pdf', []], ['n3', 'dop2', 'notability:Auftrag/BV Doppelt/Info.pdf', [{ id: 's', t: 'pen', c: '#000', w: 2, pts: [1, 1, .5, 5, 5, .5] }]]]) {
    t.objectStore('notes').put({ id, folderId: f, title: id, pageIds: ['p' + id], createdAt: j, updatedAt: j, syncAt: j, quelle: q });
    t.objectStore('pages').put({ id: 'p' + id, noteId: id, w: 1000, h: 1414, paper: 'blanko', strokes: s, objects: [] });
  }
  await new Promise(r => { t.oncomplete = r; }); d.close();
});
await A.page.goto(server.url + '#/einstellungen');
await A.page.reload();
await A.page.waitForSelector('[data-a=doppelte]');
await A.page.click('[data-a=doppelte]'); await A.page.click('.dlg .primaer');
await A.page.waitForSelector('.dlg:not(.fortschritt) .primaer'); 
const zf = await A.page.locator('.dlg .dlg-text').innerText();
await A.page.click('.dlg .primaer');
dA = await daten(A.page);
const p2 = pfade(dA);
pruefe(p2.filter(p => p === 'Auftrag/BV Doppelt').length === 1 && p2.filter(p => p === 'Auftrag/BV Doppelt/Pläne').length === 1, 'Doppelte Ordner zusammengelegt (' + zf + ')');
pruefe(dA.notes.filter(n => ['n1', 'n2'].includes(n.id)).length === 1 && dA.notes.some(n => n.id === 'n3'), 'Doppelte Notiz ohne Handschrift entfernt, Notiz mit Handschrift bleibt');

// ---------- Ordner an Teams senden ----------
await A.page.goto(server.url + '#/ordner/' + dA.folders.find(f => f.name === 'BV Doppelt').id);
await A.page.waitForSelector('h1:has-text("BV Doppelt")');
const geoeffnet = [];
await A.page.exposeFunction('merkeOeffnen', u => geoeffnet.push(u));
await A.page.evaluate(() => { window.open = u => { window.merkeOeffnen(u); return {}; }; });
await A.page.click('[data-a=ordner-menue]'); await A.page.click('.menue [data-k=teams]');
await A.page.click('.dlg .primaer'); // Weiter
await A.page.waitForSelector('.dlg:not(.fortschritt) .primaer:has-text("In Teams teilen")', { timeout: 20000 });
await A.page.click('.dlg .primaer');
await A.page.waitForTimeout(300);
const versand = [...ablage.keys()].filter(k => k.startsWith('Notizbuch-Versand/'));
pruefe(versand.length === 2 && versand.some(k => /^Notizbuch-Versand\/BV Doppelt \d{4}-\d\d-\d\d \d\d\.\d\d\/n3\.pdf$/.test(k)) && versand.some(k => k.endsWith('/Pläne/n1.pdf') || k.endsWith('/Pläne/n2.pdf')),
  'Teams: Einzel-PDFs mit Unterordner in Notizbuch-Versand (' + versand.join(', ') + ')');
pruefe(versand.every(k => ablage.get(k).daten.slice(0, 5).toString() === '%PDF-'), 'Teams: Dateien sind PDFs');
pruefe(linkAnfragen.length === 1 && linkAnfragen[0].body.scope === 'organization' && linkAnfragen[0].body.type === 'view', 'Teams: Link nur für die Firma, nur ansehen');
pruefe(geoeffnet.length === 1 && geoeffnet[0].startsWith('https://teams.microsoft.com/share?href=https%3A%2F%2Flink.fake%2F'), 'Teams: „In Teams teilen“ wird geöffnet');

const logs = [...A.page.logs, ...B.page.logs].filter(l => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::/.test(l));
pruefe(logs.length === 0, 'Keine JavaScript-Fehler' + (logs.length ? ':\n  ' + logs.join('\n  ') : ''));
console.log('     (' + anfragen + ' Anfragen an den nachgestellten Microsoft-Dienst)');
await browser.close();
server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
