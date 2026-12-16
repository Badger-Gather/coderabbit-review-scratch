import { open, signIn, goto } from './lib.mjs';
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/home');
await page.reload({ timeout: 60000 });
await page.waitForSelector('header.site-header', { timeout: 30000 });
await page.waitForTimeout(1500);
const before = await page.evaluate(() => {
  const a = document.activeElement;
  return a ? a.tagName + '#' + (a.id || '') + '.' + (a.className || '') : 'none';
});
console.log('activeElement after load, before any key:', before);
await browser.close();
