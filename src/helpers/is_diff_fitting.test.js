import assert from 'assert';
import is_diff_fitting from './is_diff_fitting.js';

describe('is_diff_fitting', function () {
    const rows = [{uid: 'a', kids: [{uid: 'k'}]}, {uid: 'b', left: 0, box: {w: 1}}];

    function is_fitting(diff, b) {
        return is_diff_fitting(diff, rows, b, v => v.uid);
    }

    it('is true when the row has changed in another field', function () {
        const b = [rows[0], {uid: 'b', left: 7, box: {w: 1}}];
        assert.strictEqual(is_fitting({_t: 'a', 1: {box: {w: [1, 2]}}}, b), true);
    });
    it('is true when rows came to a list it does not go into', function () {
        const b = [{uid: 'a', kids: []}, rows[1]];
        assert.strictEqual(is_fitting({_t: 'a', 1: {left: [0, 50]}}, b), true);
    });
    it('is false when a row came to the list it goes into', function () {
        const b = [{uid: 'c'}, ...rows];
        assert.strictEqual(is_fitting({_t: 'a', _1: [rows[1], 0, 0]}, b), false);
    });
    it('is false when rows changed places', function () {
        const b = [rows[1], rows[0]];
        assert.strictEqual(is_fitting({_t: 'a', 1: {left: [0, 50]}}, b), false);
    });
    it('refuses a move when two changed rows share a key', function () {
        const a = [{uid: 0, left: 1}, {uid: 'b'}, {uid: 0, left: 2}];
        const b = [{uid: 0, left: 3}, {uid: 'b'}, {uid: 0, left: 4}];
        assert.strictEqual(is_diff_fitting({_t: 'a', _2: ['', 0, 3]}, a, b, v => v.uid), false);
    });
    it('accepts one change per key even when other rows have those keys', function () {
        const a = [{uid: 0}, {uid: '0'}, {uid: 0, left: 1}, {uid: '0', left: 2}];
        const b = [a[0], a[1], {uid: 0, left: 3}, {uid: '0', left: 4}];
        assert.strictEqual(is_diff_fitting({_t: 'a', _3: [a[3], 0, 0]}, a, b, v => v.uid), true);
    });
    it('allows a coordinate to take the previous value of another, but refuses a swap', function () {
        const diff = {_t: 'a', 0: [10, 20], 1: [15, 25]};
        assert.strictEqual(is_diff_fitting(diff, [10, 15], [15, 20], () => null), true);
        assert.strictEqual(is_diff_fitting(diff, [10, 15], [15, 10], () => null), false);
    });
    it('is false when a row gave way to another', function () {
        const b = [rows[0], {uid: 'c', left: 0, box: {w: 1}}];
        assert.strictEqual(is_fitting({_t: 'a', 1: {left: [0, 50]}}, b), false);
    });
    it('is false when one of the lists it goes into does not fit', function () {
        const diff = {rows: {_t: 'a', 0: {left: [0, 50]}}, title: ['one', 'two']};
        const b = {rows: [{uid: 'b'}, {uid: 'a'}], title: 'one'};
        assert.strictEqual(is_diff_fitting(diff, {rows: [{uid: 'a'}, {uid: 'b'}], title: 'one'}, b, v => v.uid), false);
    });
    it('is false when the object it goes into is gone', function () {
        const b = [rows[0], {uid: 'b', left: 0, box: null}];
        assert.strictEqual(is_fitting({_t: 'a', 1: {box: {w: [1, 2]}}}, b), false);
    });
    it('is false when a list stands in place of the object', function () {
        const b = [rows[0], {uid: 'b', left: 0, box: []}];
        assert.strictEqual(is_fitting({_t: 'a', 1: {box: {w: [1, 2]}}}, b), false);
    });
    it('is true when it puts something else in place of the object', function () {
        const b = [rows[0], {uid: 'b', left: 0, box: null}];
        assert.strictEqual(is_fitting({_t: 'a', 1: {box: [{w: 1}, 'x']}}, b), true);
    });
    it('finds a row that it moves and changes', function () {
        const diff = {_t: 'a', _0: ['', 1, 3], 1: {kids: {_t: 'a', _0: [{uid: 'k'}, 0, 0]}}};
        const b = [{uid: 'a', kids: []}, rows[1]];
        assert.deepStrictEqual([is_fitting(diff, rows), is_fitting(diff, b)], [true, false]);
    });
    it('finds a row that it changes behind one it adds', function () {
        const diff = {_t: 'a', 0: [{uid: 'c'}], 2: {box: {w: [1, 2]}}};
        const b = [rows[0], {uid: 'b', left: 0, box: null}];
        assert.deepStrictEqual([is_fitting(diff, rows), is_fitting(diff, b)], [true, false]);
    });
});
