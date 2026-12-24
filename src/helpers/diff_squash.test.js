import assert from 'assert';
import diff_squash from './diff_squash.js';

describe('diff_squash', function () {
    it('merges two changes of one field into the diff of the first', function () {
        const diff = {left: [1, 2]};
        diff_squash(diff, {left: [2, 3]});
        assert.deepStrictEqual(diff, {left: [1, 3]});
    });
    it('says that they merged', function () {
        assert.strictEqual(diff_squash({left: [1, 2]}, {left: [2, 3]}), 'squash');
    });
    it('says that the second took the first back', function () {
        assert.strictEqual(diff_squash({left: [1, 2]}, {left: [2, 1]}), 'return_to_origin');
    });
    it('merges when one of two fields went back', function () {
        assert.strictEqual(diff_squash({left: [1, 2], top: [1, 2]}, {left: [2, 1], top: [2, 3]}), 'squash');
    });
    it('does not merge changes of two fields', function () {
        assert.strictEqual(diff_squash({left: [1, 2]}, {top: [1, 2]}), false);
    });
    it('does not merge two rows added at one place', function () {
        assert.strictEqual(diff_squash({_t: 'a', 0: [{uid: 'a'}]}, {_t: 'a', 0: [{uid: 'b'}]}), false);
    });
    it('merges two changes of a field named as the mark of a list', function () {
        assert.strictEqual(diff_squash({_t: ['x', 'y']}, {_t: ['y', 'z']}), 'squash');
    });
    it('does not take 0 and an empty text for the same value', function () {
        assert.strictEqual(diff_squash({left: [0, 5]}, {left: [5, '']}), 'squash');
    });
});
