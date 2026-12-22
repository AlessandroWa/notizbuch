// Test Animation: läuft in der Übersicht, nie beim Schreiben, in den Einstellungen wählbar und abschaltbar.
// node test/animation.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer(), browser = await chromium.launch(), S = process.env.SHOT_DIR;
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
const p = await ctx.newPage(); p.setDefaultTimeout(8000);
const logs = []; p.on('pageerror', e => logs.push(e.message));
await p.clock.install();
await p.goto(server.url); await p.waitForSelector('.baum-zeile');
const da = () => p.locator('.laeufer').count();
const mitte = async () => { await p.evaluate(() => { for (const a of document.querySelector('.laeufer').getAnimations({ subtree: true })) { a.pause(); a.currentTime = a.animationName === 'lf-weg' ? a.effect.getTiming().duration * .475 : a.animationName === 'lf-wolke' ? 2400 : 60; } }); };
await p.clock.runFor(4500);
pruefe(await p.locator('.laeufer.fliese').count() === 1, 'Nach dem Start läuft der Fliesenleger');
pruefe(await p.evaluate(() => getComputedStyle(document.querySelector('.laeufer')).pointerEvents === 'none' && document.documentElement.scrollWidth <= innerWidth), 'Stört nicht: nicht antippbar, keine Scrollleiste');
pruefe(await p.evaluate(() => [...document.querySelectorAll('.laeufer svg')].map(e => Math.round(parseFloat(getComputedStyle(e).height))).join()) === '40,86', 'Figuren in voller Größe');
await mitte(); if (S) await p.screenshot({ path: S + '/anim-start.png' });
await p.evaluate(() => { const a = document.querySelector('.laeufer').getAnimations()[0]; a.play(); a.finish(); }); await p.waitForFunction(() => !document.querySelector('.laeufer'));
pruefe(true, 'Verschwindet nach dem Durchlauf');
await p.click('[data-a=neu]'); await p.click('.menue [data-k=fensterbank]'); await p.waitForSelector('.fb'); await p.clock.runFor(200000);
pruefe(await da() === 0, 'In einer offenen Notiz läuft nichts');
await p.click('[data-a=back]'); await p.waitForSelector('.karte'); await p.clock.runFor(181000);
pruefe(await da() === 1, 'Zurück in der Übersicht läuft er wieder');
await p.click('[data-a=einstellungen]');
for (const k of ['wanne', 'turm', 'fliege', 'flucht', 'staub', 'surfer', 'schnecke', 'nikolaus', 'schlitten', 'fliese']) {
  await p.click(`[data-a=animation][data-v=${k}]`);
  pruefe(await p.locator(`.laeufer.${k}`).count() === 1 && await da() === 1 && await p.getAttribute(`[data-a=animation][data-v=${k}]`, 'aria-checked') === 'true', 'Gewählt und sofort zu sehen: ' + k);
await mitte(); if (S && k === 'fliese') await p.screenshot({ path: S + '/anim-einstellungen.png' });
}
await p.click('[data-a=animation][data-v=wechsel]'); const erste = await p.getAttribute('.laeufer', 'class');
await p.click('[data-a=animation][data-v=wechsel]'); pruefe(await p.getAttribute('.laeufer', 'class') !== erste, 'Abwechselnd: nächste Figur');
await p.click('[data-a=animation][data-v=aus]'); pruefe(await da() === 0, 'Aus: verschwindet sofort');
await p.reload(); await p.waitForSelector('.baum-zeile'); await p.clock.runFor(400000);
pruefe(await da() === 0, 'Aus bleibt nach dem Neuladen aus');
if (S) { await p.click('.baum-zeile'); await p.waitForSelector('.karte'); }
if (S) for (const k of ['turm', 'fliege', 'flucht', 'staub', 'surfer', 'schnecke']) {
  await p.evaluate(async k => { document.querySelector('.laeufer')?.remove(); (await import('./js/laeufer.js')).setzeAuswahl(k); }, k); await mitte();
  await p.screenshot({ path: `${S}/anim-${k}.png`, clip: { x: 400, y: 700, width: 560, height: 120 } });
}
pruefe(!logs.length, 'keine Fehler ' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK'); process.exit(fehler ? 1 : 0);
