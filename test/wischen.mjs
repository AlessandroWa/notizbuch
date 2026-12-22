// Test Wischen im Editor: ruhender Daumen, hängen gebliebener Finger und Zwei-Finger-Wischen zoomen nicht, echtes Zoomen schon.
// node test/wischen.mjs  (braucht Playwright)
import { createRequire } from 'node:module';
import { starteServer } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let fehler = 0;
const pruefe = (ok, text) => { console.log((ok ? 'OK   ' : 'FEHLER ') + text); if (!ok) fehler++; };
const server = starteServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
page.setDefaultTimeout(8000);
const logs = []; page.on('pageerror', e => logs.push(e.message));
await page.goto(server.url); await page.waitForSelector('.baum-zeile');
await page.click('[data-a=neu]'); await page.click('.menue [data-k="notiz:liniert"]'); await page.waitForSelector('.ed-page canvas.base');
const f = (liste) => page.evaluate(l => { const v = document.querySelector('.ed-view'); for (const [t, id, x, y, erster] of l) v.dispatchEvent(new PointerEvent('pointer' + t, { pointerType: 'touch', pointerId: id, isPrimary: !!erster, clientX: x, clientY: y, pressure: .5, bubbles: true, cancelable: true })); }, liste);
const lage = () => page.evaluate(() => { const s = new DOMMatrix(getComputedStyle(document.querySelector('.ed-stack')).transform); return { y: Math.round(s.f), massstab: +s.a.toFixed(3), knopf: !document.querySelector('.ed-zoom').hidden }; });
const zug = (id, x, y0, y1, erster) => Array.from({ length: 10 }, (_, i) => ['move', id, x, y0 + (y1 - y0) * (i + 1) / 10, erster]);
const ruhe = () => page.waitForTimeout(500);

let vor = await lage();
await f([['down', 11, 60, 600, true]]); await ruhe(); // Daumen liegt auf
await f([['down', 12, 600, 600], ...zug(12, 600, 600, 400)]);
let nach = await lage();
pruefe(nach.massstab === 1 && nach.y < vor.y - 150, `Daumen liegt auf, anderer Finger wischt: blättert (${vor.y} → ${nach.y}), kein Zoom`);
await f([['up', 12, 600, 400], ['up', 11, 60, 600, true]]); await ruhe();
pruefe(!(await lage()).knopf, 'danach weiter 100 %');

await f([['down', 21, 500, 500, true]]); // Loslassen wird nie gemeldet
vor = await lage();
await f([['down', 22, 600, 400, true], ...zug(22, 600, 400, 550, true)]);
nach = await lage();
pruefe(nach.massstab === 1 && nach.y > vor.y, 'Hängen gebliebener Finger stört nicht: blättert, kein Zoom');
await f([['up', 22, 600, 550, true]]); await ruhe();
pruefe(!(await lage()).knopf, 'danach weiter 100 %');

vor = await lage();
await f([['down', 31, 400, 600, true], ['down', 32, 600, 600]]);
for (let i = 1; i <= 10; i++) await f([['move', 31, 400 - i, 600 - 15 * i, true], ['move', 32, 600 + i * .9, 600 - 15 * i]]);
nach = await lage();
pruefe(nach.massstab === 1 && nach.y < vor.y, 'Mit zwei Fingern wischen (Abstand schwankt leicht): blättert, kein Zoom');
await f([['up', 31, 390, 450, true], ['up', 32, 609, 450]]); await ruhe();
pruefe(!(await lage()).knopf, 'danach weiter 100 %');

await f([['down', 41, 400, 400, true], ['down', 42, 600, 400]]);
for (let i = 1; i <= 10; i++) await f([['move', 42, 600 + 10 * i, 400]]);
await f([['up', 41, 400, 400, true], ['up', 42, 700, 400]]); await ruhe();
pruefe(await page.locator('.ed-zoom').innerText() === '150 %', 'Echtes Zoomen: 150 %');
await page.click('.ed-zoom');
await f([['down', 51, 400, 400, true]]); await ruhe(); // erster Finger wartet, dann beide auseinander
await f([['down', 52, 600, 400]]);
for (let i = 1; i <= 10; i++) await f([['move', 51, 400 - 10 * i, 400, true], ['move', 52, 600 + 10 * i, 400]]);
await f([['up', 51, 300, 400, true], ['up', 52, 700, 400]]); await ruhe();
pruefe((await lage()).knopf, 'Langsam angesetzter Zweifinger-Zoom klappt weiter: ' + await page.locator('.ed-zoom').innerText());
pruefe(!logs.length, 'keine Fehler' + logs.join(' | '));
await browser.close(); server.close();
console.log(fehler ? `\n${fehler} Fehler` : '\nAlles OK');
process.exit(fehler ? 1 : 0);
