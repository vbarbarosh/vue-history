import assert from 'assert';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {chromium} from 'playwright';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_TYPE_BY_EXT = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
};

// index.html with its demos, in a browser: VUE=2 or VUE=3 says on which Vue
describe(`index.html on Vue ${process.env.VUE}`, function () {
    this.timeout(30000);

    let browser;
    let page;
    let server;

    before(async function () {
        server = http.createServer(root_get);
        await new Promise(v => server.listen(0, '127.0.0.1', v));
        browser = await chromium.launch();
    });
    after(async function () {
        await browser.close();
        server.close();
    });
    beforeEach(async function () {
        page = await browser.newPage();
        await page.route('https://unpkg.com/**', unpkg_get);
        await page.goto(`http://127.0.0.1:${server.address().port}/?vue=${process.env.VUE}`);
        await page.locator('#board .demo-box').first().waitFor();
    });
    afterEach(async function () {
        await page.close();
    });

    // `Undo (2) Redo (0)` of a demo
    async function counts_read(demo) {
        const texts = await page.locator(`#${demo} button`, {hasText: /(Undo|Redo) \(/}).allInnerTexts();
        return texts.join(' ');
    }

    async function titles_read() {
        const inputs = page.locator('#list input[title=Title]');
        return inputs.evaluateAll(v => v.map(vv => vv.value).join());
    }

    async function drag(uid, left, top = 3) {
        const locator = page.locator('#board .demo-box', {hasText: uid});
        await locator.scrollIntoViewIfNeeded();
        const box = await locator.boundingBox();
        await page.mouse.move(box.x + 10, box.y + 10);
        await page.mouse.down();

        // As a hand does it: some moves go sideways only, and it rests midway
        for (const [x, y] of [[1, 0], [3, 0], [6, 1], [10, 1], [15, 1], [20, 3], [26, 3]]) {
            await page.mouse.move(box.x + 10 + x, box.y + 10 + Math.min(y, top));
        }
        await page.waitForTimeout(1100);
        await page.mouse.move(box.x + 10 + left, box.y + 10 + top, {steps: 4});
        await page.mouse.up();
    }

    it('runs on the Vue it is asked for', async function () {
        const version = await page.locator('#vue-version').innerText();
        assert.match(version, (process.env.VUE === '2') ? /^Vue 2\.7\./ : /^Vue 3\./);
    });
    it('makes one step of a word typed', async function () {
        await page.locator('#field input[type=text]').pressSequentially(' world', {delay: 30});
        assert.strictEqual(await counts_read('field'), 'Undo (1) Redo (0)');
    });
    it('makes a step of each of two clicks on a checkbox', async function () {
        await page.locator('#field input[type=checkbox]').click();
        await page.locator('#field input[type=checkbox]').click();
        assert.strictEqual(await counts_read('field'), 'Undo (2) Redo (0)');
    });
    it('makes two steps of a word typed in one field and one in another', async function () {
        await page.locator('#list input[type=text]').first().pressSequentially('s', {delay: 30});
        await page.locator('#list input[type=text]').last().pressSequentially('s', {delay: 30});
        assert.strictEqual(await counts_read('list'), 'Undo (2) Redo (0)');
    });
    it('makes one step of a slow drag', async function () {
        await drag('A', 40);
        assert.strictEqual(await counts_read('board'), 'Undo (1) Redo (0)');
    });
    it('makes a step of each of two drags of one box', async function () {
        await drag('A', 40);
        await drag('A', 30);
        assert.strictEqual(await counts_read('board'), 'Undo (2) Redo (0)');
    });
    it('makes one step of the drags of one box with squash on', async function () {
        await page.locator('#board input[type=checkbox]').check();
        await drag('A', 40);
        await drag('A', 30);
        assert.strictEqual(await counts_read('board'), 'Undo (1) Redo (0)');
    });
    it('joins a drag straight sideways to a drag aslant with squash on', async function () {
        await page.locator('#board input[type=checkbox]').check();
        await drag('A', 40);
        await drag('A', 30, 0);
        assert.strictEqual(await counts_read('board'), 'Undo (1) Redo (0)');
    });
    it('makes a step for each box dragged with squash on', async function () {
        await page.locator('#board input[type=checkbox]').check();
        await drag('A', 40);
        await drag('B', 30);
        assert.strictEqual(await counts_read('board'), 'Undo (2) Redo (0)');
    });
    it('puts the box back with Undo', async function () {
        const box = page.locator('#board .demo-box', {hasText: 'A'});
        await page.locator('#board button', {hasText: 'Undo'}).scrollIntoViewIfNeeded();
        const before = await box.boundingBox();
        await drag('A', 40);
        await page.locator('#board button', {hasText: 'Undo'}).click();
        assert.deepStrictEqual(await box.boundingBox(), before);
    });
    it('keeps the box under the pointer when the page is zoomed', async function () {
        const box = page.locator('#board .demo-box', {hasText: 'A'});
        await box.scrollIntoViewIfNeeded();
        const before = await box.boundingBox();

        // At 125% a mouse goes 5 pixels of the screen for each 4 of the page
        await page.evaluate(function () {
            for (const key of ['movementX', 'movementY']) {
                const {get} = Object.getOwnPropertyDescriptor(MouseEvent.prototype, key);
                Object.defineProperty(MouseEvent.prototype, key, {
                    get: function () {
                        return get.call(this)*1.25;
                    },
                });
            }
        });
        await drag('A', 40, 12);
        const after = await box.boundingBox();
        assert.deepStrictEqual([after.x - before.x, after.y - before.y], [40, 12]);
    });
    it('makes one step of three rows that load one after another', async function () {
        await page.locator('#list button', {hasText: 'Load three'}).click();
        await page.locator('#list input[title=Title]').nth(4).waitFor();
        await page.locator('#list button', {hasText: 'Load three'}).and(page.locator(':enabled')).waitFor();
        assert.strictEqual(await counts_read('list'), 'Undo (1) Redo (0)');
    });
    it('goes all the way back through rows added, moved and removed', async function () {
        const before = await titles_read();
        await page.locator('#list button', {hasText: 'Add'}).click();
        await page.locator('#list button', {hasText: 'Up'}).last().click();
        await page.locator('#list button', {hasText: 'Remove'}).first().click();
        for (let i = 0; i < 3; ++i) {
            await page.locator('#list button', {hasText: 'Undo'}).click();
        }
        assert.strictEqual(await titles_read(), before);
    });
    it('shows the file it runs', async function () {
        await page.locator('#field summary').click();
        assert.match(await page.locator('#field pre').innerText(), /^import vue_history from '@vbarbarosh\/vue-history';/);
    });
    it('remembers the theme', async function () {
        const before = await page.evaluate(() => document.documentElement.dataset.theme);
        await page.locator('#theme').click();
        await page.reload();
        assert.notStrictEqual(await page.evaluate(() => document.documentElement.dataset.theme), before);
    });
});

function root_get(req, res)
{
    const {pathname} = new URL(req.url, 'http://127.0.0.1');
    file_send(res, path.join(ROOT, (pathname === '/') ? 'index.html' : pathname));
}

function file_send(res, file)
{
    if (!fs.existsSync(file)) {
        res.writeHead(404);
        res.end();
        return;
    }
    res.writeHead(200, {'content-type': CONTENT_TYPE_BY_EXT[path.extname(file)] ?? 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
}

// https://unpkg.com/vue@2.7.16/dist/vue.js is node_modules/vue2/dist/vue.js
function unpkg_get(route)
{
    const {pathname} = new URL(route.request().url());
    const [, name, version, file] = pathname.match(/^\/([^@]+)@([^/]+)\/(.+)$/);
    const folder = ((name === 'vue') && version.startsWith('2.')) ? 'vue2' : name;
    return route.fulfill({path: path.join(ROOT, 'node_modules', folder, file), contentType: CONTENT_TYPE_BY_EXT['.js'], headers: {'access-control-allow-origin': '*'}});
}
