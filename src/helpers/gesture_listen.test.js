import assert from 'assert';
import gesture_listen from './gesture_listen.js';

describe('gesture_listen', function () {
    let gesture;
    let index;

    before(function () {
        globalThis.window ??= new EventTarget();
    });
    beforeEach(function () {
        gesture = gesture_listen();
        index = gesture.index;
    });
    afterEach(function () {
        window.dispatchEvent(new Event('pointerup'));
    });

    it('gives every history the same gesture', function () {
        assert.strictEqual(gesture_listen(), gesture);
    });
    it('starts a gesture with a press', function () {
        window.dispatchEvent(new Event('pointerdown'));
        assert.deepStrictEqual([gesture.index, gesture.is_pointer_down], [index + 1, true]);
    });
    it('ends the press with its release', function () {
        window.dispatchEvent(new Event('pointerdown'));
        window.dispatchEvent(new Event('pointerup'));
        assert.strictEqual(gesture.is_pointer_down, false);
    });
    it('ends the press when the browser takes the pointer away', function () {
        window.dispatchEvent(new Event('pointerdown'));
        window.dispatchEvent(new Event('pointercancel'));
        assert.strictEqual(gesture.is_pointer_down, false);
    });
    it('ends the press at a move with no button held', function () {
        window.dispatchEvent(new Event('pointerdown'));
        window.dispatchEvent(Object.assign(new Event('pointermove'), {buttons: 0}));
        assert.strictEqual(gesture.is_pointer_down, false);
    });
    it('keeps the press at a move with a button held', function () {
        window.dispatchEvent(new Event('pointerdown'));
        window.dispatchEvent(Object.assign(new Event('pointermove'), {buttons: 1}));
        assert.strictEqual(gesture.is_pointer_down, true);
    });
    it('starts a gesture once the focus has left', async function () {
        window.dispatchEvent(new Event('focusout'));
        await Promise.resolve();
        assert.strictEqual(gesture.index, index + 1);
    });
});
