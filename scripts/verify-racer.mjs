import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = process.env.RACER_URL ?? 'http://127.0.0.1:3003';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x
    && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function dismissHandoff(page) {
  await page.evaluate(() => document.querySelector('button[aria-label="Dismiss"]')?.click());
  await page.waitForTimeout(80);
}

async function clickElement(page, selector) {
  await page.evaluate((target) => {
    const element = document.querySelector(target);
    if (!(element instanceof HTMLElement)) throw new Error(`Missing clickable element: ${target}`);
    element.click();
  }, selector);
}

async function mockEazoApp(page) {
  await page.route('https://eazo.ai/api/apps-open/**', (route) => route.fulfill({
    status: 200,
    headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
    body: JSON.stringify({
      code: 0,
      data: {
        app: {
          id: 'local-racer', name: 'Desert Hyper Racer', tagline: 'Three cars. One desert.',
          category: ['3D'], slug: 'eazo-desert-hyper-racer', showType: 'app',
          likeNum: 0, uv: 0, commentsCount: 0, sendAnonymousData: false,
        },
        viewer: { isOwner: false },
      },
    }),
  }));
}

async function openRacer(browser, viewport, query) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: viewport.width < 900,
    isMobile: viewport.width < 900,
  });
  await context.addInitScript(() => localStorage.setItem('eazo-app.locale.v1', 'en-US'));
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await mockEazoApp(page);
  const errors = [];
  const failedResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(`${baseUrl}/${query}`, { waitUntil: 'commit', timeout: 60_000 });
  await page.waitForFunction(() => typeof window.render_game_to_text === 'function', null, { timeout: 60_000 });
  const handoffVisible = await page.locator('.eazo-handoff-root').count() > 0;
  await dismissHandoff(page);
  return { context, page, errors, failedResponses, handoffVisible };
}

async function verifyDesktop(browser) {
  console.error('verify:desktop:open');
  const run = await openRacer(browser, { width: 1440, height: 900 }, '?test=1&vehicle=toyota8');
  const { page } = run;
  const initial = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  const languageBefore = await page.locator('html').getAttribute('lang');
  console.error('verify:desktop:interactions');

  await page.keyboard.press('KeyB');
  const sculpt = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  await page.evaluate(() => window.setSculptExplosion(0.65));
  await clickElement(page, '#part-tree button[data-part-id="canopy"]');
  await clickElement(page, '#detach-part');
  const detached = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  await clickElement(page, '#reassemble-all');
  await clickElement(page, '[data-control-id="global-language-toggle"]');
  await page.waitForFunction((previous) => document.documentElement.lang !== previous, languageBefore);
  await page.waitForFunction(() => document.querySelector('#part-tree [data-part-id="canopy"] span')?.textContent === '座舱盖');
  const languageChinese = await page.locator('html').getAttribute('lang');
  const chineseSculpt = {
    heading: await page.locator('#sculpt-panel header strong').textContent(),
    canopy: await page.locator('#part-tree [data-part-id="canopy"] span').textContent(),
    canvasControl: await page.locator('#race-canvas').getAttribute('data-control-id'),
  };
  await clickElement(page, '[data-control-id="global-language-toggle"]');
  await page.waitForFunction((previous) => document.documentElement.lang !== previous, languageChinese);
  const languageFinal = await page.locator('html').getAttribute('lang');
  await page.keyboard.press('KeyB');
  await page.keyboard.press('KeyX');
  await clickElement(page, '#vehicle-btn');
  const sculptDisabled = await page.locator('#sculpt-btn').isDisabled();
  const sculptDisabledReason = await page.locator('#sculpt-btn').getAttribute('title');
  await page.keyboard.press('KeyC');
  await clickElement(page, '[data-control-id="race-toggle-bgm"]');
  const bgmOn = await page.locator('[data-control-id="race-toggle-bgm"]').getAttribute('aria-pressed');
  await clickElement(page, '[data-control-id="race-toggle-bgm"]');
  const bgmOff = await page.locator('[data-control-id="race-toggle-bgm"]').getAttribute('aria-pressed');
  const final = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  console.error('verify:desktop:capture');

  await page.screenshot({ path: '/tmp/eazo-racer-desktop.png', fullPage: true, timeout: 60_000 });
  await page.locator('#race-canvas').screenshot({ path: '/tmp/eazo-racer-canvas.png', timeout: 60_000 });
  await run.context.close();
  console.error('verify:desktop:done');

  return {
    handoffVisible: run.handoffVisible,
    initial: { mode: initial.mode, vehicle: initial.vehicleVariant },
    sculpt: { mode: sculpt.mode, parts: sculpt.sculptLab.detachableParts },
    detached: { ready: detached.sculptLab.attachmentReady, selected: detached.sculptLab.selectedPart },
    final: { mode: final.mode, vehicle: final.vehicleVariant, camera: final.camera.mode },
    language: [languageBefore, languageChinese, languageFinal],
    chineseSculpt,
    sculptDisabled,
    sculptDisabledReason,
    bgm: [bgmOn, bgmOff],
    errors: run.errors,
    failedResponses: run.failedResponses,
  };
}

async function verifyErrorRecovery(browser) {
  console.error('verify:error-recovery:open');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => localStorage.setItem('eazo-app.locale.v1', 'en-US'));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await mockEazoApp(page);
  await page.goto(`${baseUrl}/?test=1&vehicle=toyota8&runtimeError=1`, { waitUntil: 'commit', timeout: 60_000 });
  await page.locator('[data-control-id="error-retry"]').waitFor();
  const retryVisible = await page.locator('[data-control-id="error-retry"]').isVisible();
  await clickElement(page, '[data-control-id="error-retry"]');
  await page.waitForFunction(() => typeof window.render_game_to_text === 'function', null, { timeout: 60_000 });
  const recovered = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  await context.close();
  console.error('verify:error-recovery:done');
  return { retryVisible, mode: recovered.mode, vehicle: recovered.vehicleVariant };
}

async function verifyViewport(browser, name, viewport) {
  console.error(`verify:${name}:open`);
  const run = await openRacer(browser, viewport, '?test=1&vehicle=toyota8');
  const { page } = run;
  const buttons = await page.locator('.action-panel button').evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect();
    return { id: node.id || node.dataset.controlId, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }));
  const allInside = buttons.every((box) => box.x >= 0 && box.y >= 0
    && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
  const pairwiseOverlap = buttons.some((box, index) => buttons.slice(index + 1).some((other) => overlaps(box, other)));
  const canvas = await page.locator('#race-canvas').boundingBox();
  const canvasInside = Boolean(canvas)
    && canvas.x >= 0 && canvas.y >= 0
    && canvas.x + canvas.width <= viewport.width
    && canvas.y + canvas.height <= viewport.height;
  await page.screenshot({ path: `/tmp/eazo-racer-${name}.png`, fullPage: true, timeout: 60_000 });
  await run.context.close();
  console.error(`verify:${name}:done`);
  return {
    viewport,
    handoffVisible: run.handoffVisible,
    allInside,
    pairwiseOverlap,
    buttons,
    canvas,
    canvasInside,
    errors: run.errors,
    failedResponses: run.failedResponses,
  };
}

const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  const result = {
    desktop: await verifyDesktop(browser),
    errorRecovery: await verifyErrorRecovery(browser),
    portrait: await verifyViewport(browser, 'portrait', { width: 390, height: 844 }),
    landscape: await verifyViewport(browser, 'landscape', { width: 844, height: 390 }),
  };
  await writeFile('/tmp/eazo-racer-verification.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  const failures = [
    result.desktop.initial.vehicle !== 'toyota8' && 'Toyota 8 did not load',
    result.desktop.sculpt.mode !== 'sculpt-lab' && 'Sculpt Lab did not open',
    result.desktop.detached.ready !== false && 'Safety part detach did not block exit',
    result.desktop.final.vehicle !== 'endurance50' && 'Vehicle cycling changed',
    result.desktop.final.camera !== 'trackside' && 'Camera cycling changed',
    result.desktop.language.join(',') !== 'en-US,zh-CN,en-US' && 'Locale did not complete an English/Chinese cycle',
    result.desktop.chineseSculpt.heading !== '拆解实验室' && 'Sculpt Lab heading did not localize',
    result.desktop.chineseSculpt.canopy !== '座舱盖' && 'Semantic part names did not localize',
    result.desktop.chineseSculpt.canvasControl !== 'sculpt-part-select' && 'Canvas lost its Sculpt control mapping',
    !result.desktop.sculptDisabled && 'Sculpt Lab remained enabled for a non-Toyota vehicle',
    !result.desktop.sculptDisabledReason && 'Disabled Sculpt Lab has no explanation',
    result.desktop.bgm.join(',') !== 'true,false' && 'BGM control did not toggle',
    result.desktop.errors.length > 0 && 'Desktop browser errors were recorded',
    result.desktop.failedResponses.length > 0 && 'Desktop failed requests were recorded',
    !result.errorRecovery.retryVisible && 'Runtime error retry control was not reachable',
    result.errorRecovery.mode !== 'running' && 'Runtime did not recover after retry',
    ...[result.portrait, result.landscape].flatMap((view) => [
      !view.allInside && `${view.viewport.width}x${view.viewport.height} controls leave viewport`,
      view.pairwiseOverlap && `${view.viewport.width}x${view.viewport.height} controls overlap`,
      !view.canvasInside && `${view.viewport.width}x${view.viewport.height} canvas is clipped`,
      view.errors.length > 0 && `${view.viewport.width}x${view.viewport.height} browser errors were recorded`,
      view.failedResponses.length > 0 && `${view.viewport.width}x${view.viewport.height} failed requests were recorded`,
    ]),
  ].filter(Boolean);
  if (failures.length) throw new Error(failures.join('\n'));
} finally {
  await browser.close();
}
