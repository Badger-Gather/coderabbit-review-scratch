/* the three new signals, driven rather than asserted */
import { chromium } from 'playwright';
const url = 'file:///home/claude/ev/EVENTS-WIZARD-PREVIEW.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const bad = [], note = [];
const T = (n, c, d) => { (c ? note : bad).push((c ? 'ok   ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const p = await b.newPage({ viewport: { width: 1280, height: 1300 } });
p.on('pageerror', e => bad.push('JS ' + e.message));
await p.goto(url); await p.waitForTimeout(300);
await p.click('[data-role="super"]'); await p.waitForTimeout(200);

/* the foot count */
const foot = await p.locator('[data-key="events:chip:pastcount"]').innerText().catch(() => '');
T('the foot names how many the list is hiding', /already happened/.test(foot), foot);
await p.click('[data-key="events:chip:pastcount"]'); await p.waitForTimeout(400);
const chip = await p.evaluate(() => document.querySelector('[data-key="events:chip:past"]').getAttribute('aria-pressed'));
T('and clicking it goes to Past Events', chip === 'true', String(chip));

/* the wizard warns while the date is still being chosen */
await p.click('#pv-screens >> text=Wizard — new'); await p.waitForTimeout(400);
await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(200);
await p.click('#ev-dialog-foot .btn-primary'); await p.waitForTimeout(300);   // Next -> Name
await p.evaluate(() => {
  const i = document.querySelector('#ev-dialog input[type="text"]');
  i.value = 'Past Date Test'; i.dispatchEvent(new Event('input', { bubbles: true }));
});
await p.click('#ev-dialog-foot .btn-primary'); await p.waitForTimeout(400);   // Next -> When
await p.evaluate(() => {
  const d = document.getElementById('ev-w-date');
  d.value = '2025-08-25'; d.dispatchEvent(new Event('input', { bubbles: true }));
});
await p.waitForTimeout(400);
const warn = await p.locator('#ev-dialog .msg-warn').first().innerText().catch(() => '');
T('a past date is said, on the step that chose it', /already passed/.test(warn), warn.slice(0, 70));
T('and it is a warning, not a refusal — the date is legal',
  !(await p.locator('#ev-dialog-foot .btn-primary').isDisabled()));
/* and again on the review */
await p.evaluate(() => {
  const d = document.getElementById('ev-w-date');
  d.value = '2025-08-25'; d.dispatchEvent(new Event('input', { bubbles: true }));
});
await p.waitForTimeout(200);
/* walk to Review, answering each step's required field on the way — the first
   draft just pressed Next five times and parked on Sign-ups. */
for (let i = 0; i < 10; i++) {
  const step = await p.evaluate(() => {
    const n = document.querySelector('.wiz-node[data-state="now"] .nm'); return n ? n.textContent : '?';
  });
  if (step === 'Review') break;
  if (step === 'Name') await p.evaluate(() => {
    const ins = [...document.querySelectorAll('#ev-dialog input[type="text"]')];
    ins[0].value = 'Past Date Test'; ins[0].dispatchEvent(new Event('input', { bubbles: true }));
    if (ins[1]) { ins[1].value = 'Rig Room'; ins[1].dispatchEvent(new Event('input', { bubbles: true })); }
  });
  if (step === 'Sign-ups') await p.evaluate(() => {
    const c = [...document.querySelectorAll('#ev-dialog .ev-choice')]
      .find(x => /No sign-up|no signup|—/i.test(x.textContent));
    if (c) c.click();
  });
  await p.waitForTimeout(250);
  await p.click('#ev-dialog-foot .btn-primary').catch(() => {});
  await p.waitForTimeout(400);
}
const rev = await p.locator('#ev-dialog .ev-rrow .msg-warn').first().innerText().catch(() => '');
T('the review says it too, before anything is written', /already passed/.test(rev), rev.slice(0, 60));

await b.close();
console.log(note.join('\n'));
console.log('\n' + (bad.length ? bad.join('\n') + '\n\n' + bad.length + ' PROBLEM(S)' : 'CLEAN — ' + note.length + ' checks'));
process.exit(bad.length ? 1 : 0);
