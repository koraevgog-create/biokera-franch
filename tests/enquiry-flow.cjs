// Run with Playwright installed: node tests/enquiry-flow.cjs
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  let server;
  let url = process.env.BIOKERA_URL;
  if (!url) {
    const root = path.resolve(__dirname, '..');
    const types = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg'};
    server = http.createServer(async (req, res) => {
      try {
        const pathname = new URL(req.url, 'http://localhost').pathname;
        const filename = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
        if (!filename.startsWith(root + path.sep)) throw new Error('Invalid path');
        const content = await fs.readFile(filename);
        res.writeHead(200, {'Content-Type': types[path.extname(filename)] || 'application/octet-stream'});
        res.end(content);
      } catch { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    url = 'http://127.0.0.1:' + server.address().port;
  }
  let browser;
  try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.context().route('https://fonts.googleapis.com/**', route => route.abort());
    await page.goto(url, {waitUntil: 'networkidle'});
    if (process.env.BIOKERA_SCREENSHOT_DIR) {
      await fs.mkdir(process.env.BIOKERA_SCREENSHOT_DIR, {recursive: true});
      await page.locator('.goal-routes').screenshot({path: path.join(process.env.BIOKERA_SCREENSHOT_DIR, 'desktop-routes.png')});
    }
    const interest = page.locator('#lead-interest');
    const actions = page.locator('#lead-actions');
    const preview = page.locator('#request-preview');
    async function prepare() {
      await page.locator('#leadform [name="name"]').fill('Тестовый посетитель');
      await page.locator('#leadform [name="city"]').fill('Казань');
      await page.locator('#leadform [name="contact"]').fill('@testcontact');
      await page.locator('#leadform button[type="submit"]').click();
      assert.equal(await actions.isVisible(), true);
      return preview.inputValue();
    }

    assert.equal(await page.locator('.goal-route').count(), 3);
    assert.equal(await page.locator('#profit').textContent(), '99 840 ₽');
    // Typing an exact amount must not replace the first keystroke with a slider limit.
    const exactPrice = page.locator('#singleprice + .number-input');
    await exactPrice.fill('');
    await exactPrice.pressSequentially('1700');
    assert.equal(await exactPrice.inputValue(), '1700');
    await exactPrice.press('Enter');
    assert.equal(await page.locator('#singleprice').inputValue(), '1700');
    await page.locator('[data-plan="mini"]').click();
    await page.locator('a[data-product="Кровать BIOKERA PRO N7"]').click();
    assert.equal(await interest.inputValue(), 'Оборудование и его продажа');
    assert.equal(await page.locator('#lead-format-group').isVisible(), false);
    assert.equal(await page.locator('#lead-product-group').isVisible(), true);
    assert.equal(await page.locator('#lead-city-label').textContent(), 'Город доставки');
    await page.locator('#lead-quantity').fill('2');
    let text = await prepare();
    assert.match(text, /Кровать BIOKERA PRO N7/);
    assert.match(text, /Количество: 2/);
    assert.match(text, /Город доставки: Казань/);
    assert.doesNotMatch(text, /Формат:|Бюджет:|открытие кабинета/);
    assert.equal(new URL(await page.locator('#telegramrequest').getAttribute('href')).searchParams.get('text'), text);

    await page.locator('a[data-product="Миопояс S55"]').click();
    assert.equal(await actions.isVisible(), false);
    assert.equal(await preview.inputValue(), '');
    text = await prepare();
    assert.match(text, /Миопояс S55/);
    assert.doesNotMatch(text, /Кровать BIOKERA/);
    // Product count is optional, but invalid values must not produce an enquiry.
    await page.locator('#lead-quantity').fill('0');
    await page.locator('#leadform button[type="submit"]').click();
    assert.equal(await actions.isVisible(), false);
    await page.locator('#lead-quantity').fill('');
    text = await prepare();
    assert.doesNotMatch(text, /Количество:/);

    await page.locator('.format-offer-action[data-format-choice="Стандартный кабинет"]').click();
    assert.equal(await page.locator('#lead-product-group').isVisible(), false);
    text = await prepare();
    assert.match(text, /Формат: Стандартный кабинет/);
    assert.doesNotMatch(text, /Оборудование:|Количество:/);

    await page.locator('#support a[href="#contact"]').click();
    text = await prepare();
    assert.match(text, /через соцконтракт/);
    await interest.selectOption({value: 'Хочу обсудить сотрудничество'});
    text = await prepare();
    assert.match(text, /обсудить сотрудничество/);
    assert.doesNotMatch(text, /Формат:|Бюджет:|Оборудование:/);

    await page.locator('[data-plan="standard"]').click();
    await page.locator('#calculator a[href="#contact"]').click();
    assert.equal(await page.locator('#lead-format').inputValue(), 'Стандартный кабинет');
    text = await prepare();
    assert.match(text, /Мой расчёт:/);
    assert.match(text, /Загрузка:/);
    await page.locator('#rent').evaluate(input => {
      input.value = '60000';
      input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    assert.equal(await actions.isVisible(), false);
    text = await prepare();
    assert.match(text, /Аренда: 60 000 ₽/);
    await page.locator('[data-plan="mini"]').click();
    assert.equal(await actions.isVisible(), false);
    await prepare();
    await page.locator('#leadform [data-format="Оздоровительный центр"]').click();
    text = await prepare();
    assert.doesNotMatch(text, /Мой расчёт:/);

    // A cabinet CTA must reset an earlier equipment selection.
    await page.locator('a[data-product="MaxFit"]').click();
    await page.locator('.hero-v2-actions a[href="#contact"]').click();
    assert.equal(await interest.inputValue(), 'Открытие кабинета с сопровождением');
    // Clipboard failure exposes the message for manual copying.
    await prepare();
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: () => Promise.reject(new Error('unavailable'))}}));
    await page.locator('#copyrequest').click();
    assert.match(await page.locator('#formstatus').textContent(), /вручную/);
    // Download contains the same complete message the user reviewed.
    const expected = await preview.inputValue();
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#downloadrequest').click();
    const download = await downloadPromise;
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString('utf8'), expected);

    // Comparison links preserve the chosen format just like the offer cards.
    await page.locator('.format-comparison > summary').click();
    await page.locator('.format-comparison [data-format-choice="Мини-кабинет"]').click();
    text = await prepare();
    assert.match(text, /Формат: Мини-кабинет/);
    // Share an edited calculation without disclosing form fields or unrelated query parameters.
    await page.locator('[data-plan="center"]').click();
    await page.locator('#bedcount').evaluate(input => {
      input.value = '3'; input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    await page.locator('#rent').evaluate(input => {
      input.value = '70000'; input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    const values = await page.locator('#calculator input[type="range"]').evaluateAll(inputs => Object.fromEntries(inputs.map(input => [input.id, input.value])));
    const profit = await page.locator('#profit').textContent();
    await page.evaluate(() => {
      history.replaceState(null, '', '?unrelated=secret#calculator');
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async value => { window.copiedCalculation = value; }}});
    });
    await page.locator('#share-calculation').click();
    const sharedURL = await page.evaluate(() => window.copiedCalculation);
    const parsedShare = new URL(sharedURL);
    assert.equal(parsedShare.hash, '#calculator');
    assert.equal(parsedShare.searchParams.get('calc'), '1');
    assert.equal(parsedShare.searchParams.has('unrelated'), false);
    assert.equal([...parsedShare.searchParams.keys()].length, Object.keys(values).length + 1);
    for (const [id, value] of Object.entries(values)) assert.equal(parsedShare.searchParams.get('bk_' + id), value);

    const restored = await page.context().newPage();
    restored.on('pageerror', error => errors.push(error.message));
    await restored.goto(sharedURL, {waitUntil: 'networkidle'});
    assert.deepEqual(await restored.locator('#calculator input[type="range"]').evaluateAll(inputs => Object.fromEntries(inputs.map(input => [input.id, input.value]))), values);
    assert.equal(await restored.locator('#profit').textContent(), profit);
    assert.equal(await restored.locator('#rent + .number-input').inputValue(), '70000');
    await restored.locator('#calculator a[href="#contact"]').click();
    assert.equal(await restored.locator('#lead-format').inputValue(), 'Оздоровительный центр');
    for (const [name, value] of Object.entries({name: 'Другой посетитель', city: 'Уфа', contact: '@other'})) await restored.locator('#leadform [name="' + name + '"]').fill(value);
    await restored.locator('#leadform button[type="submit"]').click();
    assert.match(await restored.locator('#request-preview').inputValue(), /Аренда: 70 000 ₽/);
    assert.match(await restored.locator('#request-preview').inputValue(), /Загрузка:/);
    assert.equal(await restored.locator('#leadform [name="name"]').inputValue(), 'Другой посетитель');
    const invalidURL = new URL(url);
    invalidURL.search = '?calc=1&bk_bedcount=999&bk_days=NaN&bk_rent=-100&bk_tax=Infinity&bk_ads=';
    await restored.goto(invalidURL.href, {waitUntil: 'networkidle'});
    assert.equal(await restored.locator('#bedcount').inputValue(), '1');
    assert.equal(await restored.locator('#days').inputValue(), '26');
    assert.equal(await restored.locator('#rent').inputValue(), '25000');
    assert.equal(await restored.locator('#tax').inputValue(), '6');
    await restored.close();

    const calcDownloadPromise = page.waitForEvent('download');
    await page.locator('#download-calculation').click();
    const calcDownload = await calcDownloadPromise;
    const calcChunks = [];
    for await (const chunk of await calcDownload.createReadStream()) calcChunks.push(chunk);
    const calculation = Buffer.concat(calcChunks).toString('utf8');
    assert.match(calculation, /Аренда: 70 000 ₽/);
    assert.ok(calculation.includes('Расчётный результат за месяц: ' + profit));
    assert.ok(calculation.includes(sharedURL));
    assert.doesNotMatch(calculation, /Тестовый посетитель|@testcontact/);

    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: () => Promise.reject(new Error('unavailable'))}}));
    await page.locator('#share-calculation').click();
    assert.equal(await page.locator('#calc-share-fallback').isVisible(), true);
    assert.equal(await page.locator('#calc-share-url').inputValue(), sharedURL);
    await page.locator('[data-plan="mini"]').click();
    assert.equal(await page.locator('#calc-share-fallback').isVisible(), false);
    assert.equal(await page.locator('#calc-share-url').inputValue(), '');

    for (const width of [1440, 900, 600, 390, 320]) {
      await page.setViewportSize({width, height: 900});
      const dimensions = await page.evaluate(() => ({width: innerWidth, scroll: document.documentElement.scrollWidth}));
      assert.ok(dimensions.scroll <= dimensions.width, 'Horizontal overflow at ' + width + 'px');
      if (width === 390) {
        if (process.env.BIOKERA_SCREENSHOT_DIR) await page.locator('#leadform').screenshot({path: path.join(process.env.BIOKERA_SCREENSHOT_DIR, 'mobile-form.png')});
        await page.locator('#burger').click();
        assert.equal(await page.locator('#burger').getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#burger').getAttribute('aria-expanded'), 'false');
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS: 4 enquiry goals, comparison links, validation, message reset, calculation sharing and restoration, invalid URLs, calculator, Telegram link, clipboard fallbacks, both downloads and 5 responsive widths.');
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
