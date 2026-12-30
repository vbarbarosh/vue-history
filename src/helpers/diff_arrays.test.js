import assert from 'assert';
import diff_arrays from './diff_arrays.js';

import {create} from 'jsondiffpatch';

const inst = create({objectHash: v => v.uid ?? v.id});
inst.processor.pipes.diff.replace('arrays', diff_arrays);

describe('diff_arrays', function () {
    it('finds nothing in two lists that are the same', function () {
        assert.strictEqual(inst.diff([{uid: 'a'}, 1, 'b', null], [{uid: 'a'}, 1, 'b', null]), undefined);
    });
    it('finds a row added, one removed and one changed', function () {
        assert.deepStrictEqual(inst.diff([{uid: 'a'}, {uid: 'b', n: 1}], [{uid: 'b', n: 2}, {uid: 'c'}]), {_t: 'a', _0: [{uid: 'a'}, 0, 0], 0: {n: [1, 2]}, 1: [{uid: 'c'}]});
    });
    it('moves one row when one goes to the front', function () {
        const rows = [{uid: 'a'}, {uid: 'b'}, {uid: 'c'}, {uid: 'd'}];
        assert.deepStrictEqual(inst.diff(rows, [rows[3], rows[0], rows[1], rows[2]]), {_t: 'a', _3: ['', 0, 3]});
    });
    it('finds the change of a row that moved', function () {
        assert.deepStrictEqual(inst.diff([{uid: 'a', n: 1}, {uid: 'b'}, {uid: 'c'}], [{uid: 'b'}, {uid: 'c'}, {uid: 'a', n: 2}]), {_t: 'a', _0: ['', 2, 3], 2: {n: [1, 2]}});
    });
    it('tells rows with no key apart by their place', function () {
        assert.deepStrictEqual(inst.diff([{n: 1}, {n: 2}], [{n: 2}]), {_t: 'a', _1: [{n: 2}, 0, 0], 0: {n: [1, 2]}});
    });
    it('matches an unkeyed row at the end only at its own position', function () {
        const diff = inst.diff([{id: 1}, {n: 2}], [{n: 2}]);
        assert.deepStrictEqual(diff, {_t: 'a', _0: [{id: 1}, 0, 0], _1: [{n: 2}, 0, 0], 0: [{n: 2}]});
    });
    it('keeps positions separate from keys when matching the middle of a list', function () {
        const diff = inst.diff([{id: 1}, {n: 2}, {id: 3}], [{n: 2}, {id: 'place 1'}, {id: 3}]);
        assert.deepStrictEqual(diff, {_t: 'a', _0: [{id: 1}, 0, 0], _1: [{n: 2}, 0, 0], 0: [{n: 2}], 1: [{id: 'place 1'}]});
    });
    it('tells adding a key apart from renaming one', function () {
        const diff = inst.diff([{n: 1}], [{uid: 0, n: 1}]);
        assert.deepStrictEqual(diff, {_t: 'a', _0: [{n: 1}, 0, 0], 0: [{uid: 0, n: 1}]});
    });
    it('compares as many values as before place by place', function () {
        assert.deepStrictEqual(inst.diff([10, 15], [15, 20]), {_t: 'a', 0: [10, 15], 1: [15, 20]});
    });
    it('finds a row that moved among values', function () {
        assert.deepStrictEqual(inst.diff([{uid: 'a'}, 1, 2], [1, 2, {uid: 'a'}]), {_t: 'a', _0: ['', 2, 3]});
    });
    it('finds the value that is gone from a list of values', function () {
        assert.deepStrictEqual(inst.diff(['a', 'b', 'b', 'c'], ['a', 'b', 'c']), {_t: 'a', _2: ['b', 0, 0]});
    });
    it('matches equal values in their order', function () {
        assert.deepStrictEqual(inst.diff(['x', 'b', 'b', 'y'], ['b', 'q', 'b', 'z', 'w']), {_t: 'a', _0: ['x', 0, 0], _3: ['y', 0, 0], 1: ['q'], 3: ['z'], 4: ['w']});
    });
    it('finds a row gone from among values', function () {
        assert.deepStrictEqual(inst.diff([{uid: 'a'}, 1], [1, 2]), {_t: 'a', _0: [{uid: 'a'}, 0, 0], 1: [2]});
    });
    it('takes a row whose own key alone was changed for the same row', function () {
        assert.deepStrictEqual(inst.diff([{id: 'a', n: 1}, {uid: 'b'}], [{id: 'ab', n: 1}, {uid: 'bc'}]), {_t: 'a', 0: {id: ['a', 'ab']}, 1: {uid: ['b', 'bc']}});
    });
    it('takes a new row for no other one that is still there', function () {
        const rows = [{id: 'a', n: 1}, {id: 'b', n: 1}];
        assert.deepStrictEqual(inst.diff(rows, [{id: 'c', n: 1}, {id: 'a', n: 1}, {id: 'd', n: 1}]), {_t: 'a', _1: [{id: 'b', n: 1}, 0, 0], 0: [{id: 'c', n: 1}], 2: [{id: 'd', n: 1}]});
    });
    it('takes a row with another key and other fields for another row', function () {
        assert.deepStrictEqual(inst.diff([{id: 'a', n: 1}], [{id: 'b', n: 2}]), {_t: 'a', _0: [{id: 'a', n: 1}, 0, 0], 0: [{id: 'b', n: 2}]});
    });
    it('does not take a text for the key of a row, nor a number for a text', function () {
        const diff = inst.diff([{uid: 1}, 'number 1', 1], [1, '1', {uid: '1'}, 'number 1']);
        assert.deepStrictEqual(diff, {_t: 'a', _0: [{uid: 1}, 0, 0], _2: ['', 0, 3], 1: ['1'], 2: [{uid: '1'}]});
    });
    it('is quick with a long list turned round', function () {
        const rows = Array.from({length: 10000}, (v, i) => ({uid: i}));
        assert.strictEqual(Object.keys(inst.diff(rows, rows.slice().reverse())).length, 10000);
    });
});
