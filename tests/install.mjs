import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Use a disposable Chrome profile so installing and removing the game only affects this test.
const site = new URL(process.argv[2] || 'http://127.0.0.1:4393/neighborhood-pharmacy-test/');
const ctx = await chromium.launchPersistentContext('', {
  channel: 'chrome',
  args: ['--disable-os-integration-for-testing', '--disable-webgl'],
  viewport: {width: 360, height: 740},
});
const page = ctx.pages()[0];
const cdp = await ctx.newCDPSession(page);
let installed = false;
try {
  await page.goto(site.href, {waitUntil: 'domcontentloaded'});
  await page.getByRole('button', {name: '앱 설치', exact: true}).waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const manifest = await cdp.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors, []);
  const data = JSON.parse(manifest.data);
  assert.equal(new URL(data.id, site).href, site.href);
  assert.equal(new URL(data.start_url, manifest.url).href, site.href);
  assert.equal(new URL(data.scope, manifest.url).href, site.href);
  assert.equal(data.display, 'standalone');
  for (const icon of data.icons) {
    const sizes = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image.naturalWidth + 'x' + image.naturalHeight;
    }, new URL(icon.src, manifest.url).href);
    assert.equal(sizes, icon.sizes);
  }
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByPlaceholder('우리동네약국').fill('설치검증약국');
  await page.getByRole('button', {name: '약국 개점하기'}).click();
  await page.getByRole('heading', {name: '설치검증약국'}).waitFor();
  await cdp.send('PWA.install', {manifestId: site.href, installUrlOrBundleUrl: site.href});
  installed = true;
  // DevTools installations default to a browser tab. Launch using the manifest's window mode.
  await cdp.send('PWA.changeAppUserSettings', {manifestId: site.href, displayMode: data.display});
  const opened = ctx.waitForEvent('page');
  await cdp.send('PWA.launch', {manifestId: site.href});
  const app = await opened;
  await app.getByRole('heading', {name: '설치검증약국'}).waitFor();
  assert.equal(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches), true);
  assert.equal(await app.locator('#install').isHidden(), true);
  await ctx.setOffline(true);
  await app.reload({waitUntil: 'domcontentloaded'});
  await app.getByRole('heading', {name: '설치검증약국'}).waitFor();
  assert.ok(await app.getByText('테스트 서버', {exact: true}).isVisible());
  console.log('Chrome install, standalone launch, existing guest save and offline restart passed:', site.href);
} finally {
  try {
    if (installed) await cdp.send('PWA.uninstall', {manifestId: site.href});
  } finally { await ctx.close(); }
}
