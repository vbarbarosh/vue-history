import assert from 'assert';
import diff_items_whole_change from './diff_items_whole_change.js';

// The rows a step holds, once `fn` has given each the address of its file
function src_set(diff)
{
    const diff_json = diff_items_whole_change(JSON.stringify(diff), function (rows) {
        for (const row of rows) {
            row.src = 'a.png';
        }
    });
    return JSON.parse(diff_json);
}

describe('diff_items_whole_change', function () {
    it('changes a row that was added', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 1: [{uid: 'b'}]}), {_t: 'a', 1: [{uid: 'b', src: 'a.png'}]});
    });
    it('changes a row that was removed', function () {
        assert.deepStrictEqual(src_set({_t: 'a', _1: [{uid: 'b'}, 0, 0]}), {_t: 'a', _1: [{uid: 'b', src: 'a.png'}, 0, 0]});
    });
    it('changes both rows of a swap', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 1: [{uid: 'b'}, {uid: 'c'}]}), {_t: 'a', 1: [{uid: 'b', src: 'a.png'}, {uid: 'c', src: 'a.png'}]});
    });
    it('leaves a row that moved', function () {
        assert.deepStrictEqual(src_set({_t: 'a', _1: ['', 0, 3]}), {_t: 'a', _1: ['', 0, 3]});
    });
    it('leaves the fields of a row', function () {
        assert.deepStrictEqual(src_set({_t: 'a', 1: {left: [0, 5]}}), {_t: 'a', 1: {left: [0, 5]}});
    });
    it('leaves the diff of what is no list', function () {
        assert.deepStrictEqual(src_set({doc: [{uid: 'b'}]}), {doc: [{uid: 'b'}]});
    });
});
