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
    it('merges the first value of a field and the next into the next alone', function () {
        const diff = {note: ['h']};
        diff_squash(diff, {note: ['h', 'he']});
        assert.deepStrictEqual(diff, {note: ['he']});
    });
    it('merges a change of a field and its removal into the removal', function () {
        const diff = {note: ['h', 'he']};
        diff_squash(diff, {note: ['he', 0, 0]});
        assert.deepStrictEqual(diff, {note: ['h', 0, 0]});
    });
    it('merges the removal of a field and a new value of it into one change', function () {
        const diff = {note: ['h', 0, 0]};
        diff_squash(diff, {note: ['x']});
        assert.deepStrictEqual(diff, {note: ['h', 'x']});
    });
    it('says that a field that came and went took the step back', function () {
        assert.strictEqual(diff_squash({note: ['h']}, {note: ['h', 0, 0]}), 'return_to_origin');
    });
    it('leaves a field that came and went out of the step', function () {
        const diff = {note: ['h'], left: [1, 2]};
        diff_squash(diff, {note: ['h', 0, 0], left: [2, 3]});
        assert.deepStrictEqual(diff, {left: [1, 3]});
    });
    it('says that an object put back as it was took the step back', function () {
        assert.strictEqual(diff_squash({border: [{width: 1}, null]}, {border: [null, {width: 1}]}), 'return_to_origin');
    });
    it('does not merge a row added and the text put in its place', function () {
        assert.strictEqual(diff_squash({tags: {_t: 'a', 0: ['h']}}, {tags: {_t: 'a', _0: ['h', 0, 0], 0: ['he']}}), false);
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
