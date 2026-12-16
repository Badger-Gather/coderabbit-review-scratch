import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
for (const [label, file] of [['OLD client (mints its own id)','rig-oldclient.html'], ['FIXED client (no id)','rig.html']]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 1300 } });
  let toast = '';
  await p.goto('file:///tmp/rig/' + file);
  await p.evaluate(() => { window.__ROLE__='super'; window.__MOUNT__('list'); });
  await p.waitForTimeout(500);
  await p.click('[data-key="events:act:add"]'); await p.waitForTimeout(400);
  await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(250);
  await p.click('text=Use The Full Form'); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const rows=[...document.querySelectorAll('.frow')];
    const set=(l,v)=>{const r=rows.find(x=>x.querySelector('label').textContent.trim()===l);
      const i=r.querySelector('input'); i.value=v; i.dispatchEvent(new Event('input',{bubbles:true}));};
    set('Name','Creation Proof'); set('Where','Room'); set('Date','2026-12-05'); set('Starts','17:00'); set('Ends','18:00');
    const sg=document.querySelector('[data-signsel]'); sg.value='none'; sg.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await p.click('#ev-dialog-foot .btn-primary'); await p.waitForTimeout(1200);
  const there = await p.evaluate(() => (window.__PAYREF__||[]).some(e=>e.name==='Creation Proof'));
  const msg = await p.evaluate(() => { const t=document.querySelector('.toast, [class*=toast]'); return t?t.textContent.slice(0,90):''; });
  console.log(label.padEnd(30), there ? 'SAVED' : 'REFUSED', msg ? '| ' + msg : '');
  await p.close();
}
await b.close();
