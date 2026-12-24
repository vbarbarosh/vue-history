import assert from 'assert';
import is_same_json from './is_same_json.js';

describe('is_same_json', function () {
    it('is true for the same keys in another order', function () {
        assert.strictEqual(is_same_json({a: 1, b: [{c: null}]}, {b: [{c: null}], a: 1}), true);
    });
    it('is false for another value deep inside', function () {
        assert.strictEqual(is_same_json({a: [{b: 1}]}, {a: [{b: 2}]}), false);
    });
    it('is false for a key more', function () {
        assert.strictEqual(is_same_json({a: 1}, {a: 1, b: 2}), false);
    });
    it('is false for a list and an object with its indexes', function () {
        assert.strictEqual(is_same_json(['a'], {0: 'a'}), false);
    });
    it('is false for null and an object', function () {
        assert.strictEqual(is_same_json(null, {}), false);
    });
    it('does not take what every object inherits for a field', function () {
        assert.strictEqual(is_same_json({constructor: Object}, {left: 1}), false);
    });
});
