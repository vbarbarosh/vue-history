import assert from 'assert';
import is_node from './is_node.js';

describe('is_node', function () {
    it('is true for a list and for an object', function () {
        assert.strictEqual(is_node([]), true);
        assert.strictEqual(is_node({}), true);
    });
    it('is false for null, a text, a number and a boolean', function () {
        for (const value of [null, undefined, '', 'a', 0, 5, true, false]) {
            assert.strictEqual(is_node(value), false);
        }
    });
    it('is false for a date and for a pattern', function () {
        assert.strictEqual(is_node(new Date(0)), false);
        assert.strictEqual(is_node(/a/), false);
    });
});
