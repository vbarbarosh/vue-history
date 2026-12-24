import assert from 'assert';
import call_finally from './call_finally.js';

describe('call_finally', function () {
    let calls;

    beforeEach(function () {
        calls = [];
    });

    function done() {
        calls.push('done');
    }

    it('gives back what the function returns, once it is done', function () {
        assert.strictEqual(call_finally(() => 5, done), 5);
        assert.deepStrictEqual(calls, ['done']);
    });
    it('is done when the function throws, and lets the error go on', function () {
        assert.throws(() => call_finally(() => assert.fail('broken'), done), /broken/);
        assert.deepStrictEqual(calls, ['done']);
    });
    it('waits for a promise', async function () {
        let resolve;
        const result = call_finally(() => new Promise(v => resolve = v), done);
        assert.deepStrictEqual(calls, []);
        resolve(5);
        assert.strictEqual(await result, 5);
        assert.deepStrictEqual(calls, ['done']);
    });
    it('is done when the promise is rejected, and lets the error go on', async function () {
        await assert.rejects(call_finally(() => Promise.reject(new Error('broken')), done), /broken/);
        assert.deepStrictEqual(calls, ['done']);
    });
    it('waits for a promise of another library', async function () {
        const thenable = {then: v => v(5)};
        assert.strictEqual(await call_finally(() => thenable, done), 5);
        assert.deepStrictEqual(calls, ['done']);
    });
});
