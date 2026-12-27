// Test Seitenleiste: lange und tief verschachtelte Ordner scrollen nur senkrecht, nie seitlich.
// node test/seitenleiste.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer(), browser = await chromium.launch();
const logs = [];
for (const [name, geraet] of [['iPad quer', 'iPad Pro 11 landscape'], ['iPad hoch', 'iPad Pro 11'], ['iPhone', 'iPhone 14']]) {
  const ctx = await browser.newContext({ ...devices[geraet] }), p = await ctx.newPage();
  p.setDefaultTimeout(8000); p.on('pageerror', e => logs.push(e.message));
  await p.goto(server.url); await p.waitForSelector('.baum-zeile', { state: 'attached' });
  await p.evaluate(async () => {
    const s = await import('./js/store.js'); const wurzel = [...s.state.folders.values()].find(f => f.name === 'Auftrag');
    let eltern = wurzel.id; const ids = [eltern];
    for (let i = 0; i < 6; i++) { const f = await s.createFolder({ name: 'HA - 394 Musterstadt mit sehr langem Bauvorhabennamen ' + i, parentId: eltern }); eltern = f.id; ids.push(eltern); }
    for (let i = 0; i < 25; i++) await s.createFolder({ name: 'Bauvorhaben ' + i, parentId: wurzel.id });
    localStorage.setItem('nb.offen', JSON.stringify(ids));
  });
  await p.reload(); await p.waitForSelector('.baum-zeile', { state: 'attached' });
  const m = await p.evaluate(() => {
    const e = document.getElementById('side'), r = e.getBoundingClientRect(); e.scrollLeft = 200; e.scrollTop = 150; scrollTo(200, 0);
    const c = getComputedStyle(e);
    return { zeilen: e.querySelectorAll('.baum-zeile').length, x: e.scrollLeft, y: e.scrollTop, seite: scrollX, ta: c.touchAction, breit: e.scrollWidth - e.clientWidth,
      raus: [...e.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > r.right + 1).map(x => x.className?.baseVal ?? x.className).slice(0, 5) };
  });
  console.log('     ', name, JSON.stringify(m));
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/seite-' + geraet.replaceAll(' ', '-') + '.png' });
  pruefe(m.zeilen > 30 && m.y > 0, name + ': scrollt senkrecht');
  pruefe(m.x === 0 && m.seite === 0 && m.breit <= 0 && m.ta === 'pan-y', name + ': bewegt sich nicht seitlich');
}
pruefe(!logs.length, 'keine Fehler ' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK'); process.exit(fehler ? 1 : 0);
