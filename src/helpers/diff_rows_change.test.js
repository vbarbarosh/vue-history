import assert from 'assert';
import diff_rows_change from './diff_rows_change.js';

import {create as jsondiffpatch_create} from 'jsondiffpatch';

const inst = jsondiffpatch_create();

// The step once `fn` has given each row the address of its file, named as the
// row is
function src_set(diff, rows = [])
{
    const diff_json = diff_rows_change(inst, JSON.stringify(diff), rows, function (rows_given) {
        for (const row of rows_given) {
            row.src = `${row.name}.png`;
        }
    });
    return JSON.parse(diff_json);
}

describe('diff_rows_change', function () {
    it('changes a row that was added', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 1: [{name: 'b'}]}), {_t: 'a', 1: [{name: 'b', src: 'b.png'}]});
    });
    it('changes a row that was removed', function () {
        assert.deepStrictEqual(src_set({_t: 'a', _1: [{name: 'b'}, 0, 0]}), {_t: 'a', _1: [{name: 'b', src: 'b.png'}, 0, 0]});
    });
    it('changes both rows of a swap', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 1: [{name: 'b'}, {name: 'c'}]}), {_t: 'a', 1: [{name: 'b', src: 'b.png'}, {name: 'c', src: 'c.png'}]});
    });
    it('leaves a row that moved', function () {
        assert.deepStrictEqual(src_set({_t: 'a', _1: ['', 0, 3]}), {_t: 'a', _1: ['', 0, 3]});
    });
    it('leaves the change of a field `fn` does not touch', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 0: {left: [0, 5]}}, [{name: 'a', left: 5}]), {_t: 'a', 0: {left: [0, 5]}});
    });
    it('tells anew how the row at a place differs from the one before it there', function () {
        const diff = {_t: 'a', 0: {name: ['a', 'b']}};
        assert.deepStrictEqual(src_set(diff, [{name: 'b', src: ''}]), {_t: 'a', 0: {name: ['a', 'b'], src: ['a.png', 'b.png']}});
    });
    it('is null when the row is as it was before the step', function () {
        assert.strictEqual(src_set({_t: 'a', 0: {src: ['', 'mine.png']}}, [{name: 'a', src: 'mine.png'}]), null);
    });
    it('gives `fn` each row alone, before the step and after it', function () {
        const rows_seen = [];
        const diff = {_t: 'a', 0: {left: [0, 5]}, 1: [{name: 'b'}], _1: [{name: 'c'}, 0, 0]};
        diff_rows_change(inst, JSON.stringify(diff), [{name: 'a', left: 5}, {name: 'b'}], v => rows_seen.push(inst.clone(v)));
        assert.deepStrictEqual(rows_seen, [[{name: 'a', left: 0}], [{name: 'a', left: 5}], [{name: 'b'}], [{name: 'c'}]]);
    });
    it('takes a row that `fn` puts in place of another', function () {
        const diff = {_t: 'a', 0: {left: [0, 5]}, 1: [{name: 'b'}], _1: [{name: 'c'}, 0, 0]};
        const diff_json = diff_rows_change(inst, JSON.stringify(diff), [{name: 'a', left: 5}, {name: 'b'}], v => v.splice(0, 1, {uid: v[0].name}));
        assert.deepStrictEqual(JSON.parse(diff_json), {_t: 'a', 1: [{uid: 'b'}], _1: [{uid: 'c'}, 0, 0]});
    });
    it('keeps the text of a step that stays the same', function () {
        const diff_json = '{"0":{"note":["one",0,0],"left":[0,5]},"_t":"a"}';
        assert.strictEqual(diff_rows_change(inst, diff_json, [{left: 5}], v => v[0].src = 'a.png'), diff_json);
    });
    it('changes the rows of a list that came in place of null', function () {
        assert.deepStrictEqual(src_set([null, [{name: 'a'}]], [{name: 'a'}]), [null, [{name: 'a', src: 'a.png'}]]);
    });
    it('leaves the diff of what is no list', function () {
        assert.deepStrictEqual(src_set({doc: [{name: 'b'}]}), {doc: [{name: 'b'}]});
    });
});
