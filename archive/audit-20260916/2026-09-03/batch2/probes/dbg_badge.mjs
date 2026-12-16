import { open, signIn, goto } from './lib.mjs';
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/area/business');
await page.waitForTimeout(900);
const out = await page.evaluate(() => {
  const b = document.querySelector('#view .card-badge');
  if (!b) return 'no badge';
  const cs = getComputedStyle(b);
  return { outer: b.outerHTML.slice(0, 200), color: cs.color, bg: cs.backgroundColor, parent: b.parentElement.className,
           parentColor: getComputedStyle(b.parentElement).color };
});
console.log(JSON.stringify(out, null, 1));
const hero = await page.evaluate(() => {
  const h = document.querySelector('#view h1');
  if (!h) return 'none';
  const cs = getComputedStyle(h);
  let n = h, chain = [];
  while (n && n !== document.documentElement) { const c = getComputedStyle(n); chain.push(n.tagName + '.' + (typeof n.className === 'string' ? n.className : '') + ' bg=' + c.backgroundColor + ' img=' + (c.backgroundImage || '').slice(0, 40)); n = n.parentElement; }
  return { color: cs.color, chain: chain.slice(0, 6) };
});
console.log(JSON.stringify(hero, null, 1));
await browser.close();
