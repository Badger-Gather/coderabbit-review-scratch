import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto('file://' + process.cwd() + '/EVENTS-WIZARD-PREVIEW.html');
await p.waitForTimeout(300);
const out = await p.evaluate(() => {
  function L(c){const [r,g,b]=c.match(/[\d.]+/g).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b;}
  function ratio(a,b){const l1=L(a),l2=L(b);return Math.round(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05))*100)/100;}
  const teams = ['ws','workshops','craft','eng','biz','exec','training','other'];
  const cs = getComputedStyle(document.documentElement);
  const hex2rgb = h => { const s = h.trim(); const n = parseInt(s.slice(1),16); return `rgb(${(n>>16)&255}, ${(n>>8)&255}, ${n&255})`; };
  return teams.map(t => {
    const acc = hex2rgb(cs.getPropertyValue('--own-'+t));
    const tint = hex2rgb(cs.getPropertyValue('--own-'+t+'-tint'));
    return { team: t,
      whiteOnAcc: ratio('rgb(255,255,255)', acc),   // hero date block, sheet band, highlight badge
      accOnTint:  ratio(acc, tint),                 // kind line, strips, need pills, choice cards
      accOnWhite: ratio(acc, 'rgb(255,255,255)') }; // choice card titles, peek kind
  });
});
console.log(JSON.stringify(out, null, 1));
const bad = out.filter(o => o.whiteOnAcc < 4.5 || o.accOnTint < 4.5 || o.accOnWhite < 4.5);
console.log(bad.length ? 'FAILS: ' + JSON.stringify(bad) : 'CONTRAST OK on all seven');
await b.close();
