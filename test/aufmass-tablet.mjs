// Test Zahlentastatur im Aufmaß auf dem Tablet: bleibt offen, auch wenn das Feld beim Tippen den Fokus verliert (Safari).
// node test/aufmass-tablet.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const p = await (await browser.newContext({ ...devices['iPad Pro 11 landscape'] })).newPage();
const logs = []; p.on('pageerror', e => logs.push(e.message));
await p.goto(server.url); await p.waitForSelector('.baum-zeile');
await p.tap('[data-a=neu]'); await p.tap('.menue [data-k=aufmass]'); await p.waitForSelector('.am-main');
await p.tap('[data-pos=wand] .am-f');
pruefe(await p.locator('.am-pad').isVisible(), 'Tastatur geht auf');
// Safari-Verhalten nachstellen: jede Taste nimmt dem Feld den Fokus
await p.evaluate(() => document.querySelector('.am-pad').addEventListener('touchstart', () => document.activeElement?.blur(), true));
for (const t of ['(', '1', ',', '4', '5', '+', '3', ',', '2', '3', ')', 'x', '1', ',', '2', '0']) await p.tap(`.am-pad [data-t="${t}"]`);
pruefe(await p.locator('.am-pad').isVisible(), 'Tastatur bleibt offen nach vielen Tasten (auch ohne Fokus)');
pruefe(await p.inputValue('[data-pos=wand] .am-f >> nth=0') === '(1,45+3,23)x1,20', 'alle Zeichen im Feld: ' + await p.inputValue('[data-pos=wand] .am-f >> nth=0'));
await p.tap('.am-pad [data-t="⌫"]'); await p.tap('.am-pad [data-t="5"]');
pruefe(await p.inputValue('[data-pos=wand] .am-f >> nth=0') === '(1,45+3,23)x1,25', 'Löschen und weitertippen');
await p.tap('.am-pad [data-t="Zeile +"]');
await p.tap('.am-pad [data-t="2"]');
pruefe(await p.locator('[data-pos=wand] .am-z').count() === 2 && await p.inputValue('[data-pos=wand] .am-f >> nth=1') === '2', 'Zeile + und weiter in der neuen Zeile');
await p.tap('[data-pos=boden] .am-f'); await p.tap('.am-pad [data-t="3"]');
pruefe(await p.inputValue('[data-pos=boden] .am-f') === '3' && await p.locator('.am-pad').isVisible(), 'Wechsel in anderes Feld, Tastatur bleibt');
await p.tap('.am-raumname');
await p.waitForSelector('.dlg'); await p.tap('.dlg [data-x=abbrechen]');
await p.tap('.am-tipp');
pruefe(!(await p.locator('.am-pad').isVisible()), 'Tippen außerhalb schließt die Tastatur');
await p.tap('[data-pos=boden] .am-f'); await p.tap('.am-pad [data-t=fertig]');
pruefe(!(await p.locator('.am-pad').isVisible()), '„Fertig“ schließt die Tastatur');
pruefe(!logs.length, 'keine Fehler' + (logs.length ? ': ' + logs.join(' | ') : ''));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
