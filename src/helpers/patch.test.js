import assert from 'assert';
import patch from './patch.js';

import {create} from 'jsondiffpatch';

const inst = create({objectHash: v => v.uid});

describe('patch', function () {
    it('gives the value after for every list of up to four rows out of five', function () {
        const before = ['a', 'b', 'c'].map(v => ({uid: v, left: 0}));
        for (const uids of make_lists(['a', 'b', 'c', 'd', 'e'], 4)) {
            const after = uids.map((v, i) => ({uid: v, left: i}));
            assert.deepStrictEqual(patch(json_clone(before), json_clone(inst.diff(before, after))), after);
        }
    });
    it('adds a field', function () {
        assert.deepStrictEqual(patch({a: 1}, {b: [2]}), {a: 1, b: 2});
    });
    it('takes away a field that was removed', function () {
        assert.deepStrictEqual(patch({a: 1, b: 2}, {b: [2, 0, 0]}), {a: 1});
    });
    it('puts a list in place of an object', function () {
        assert.deepStrictEqual(patch([{a: 1}], {_t: 'a', 0: [{a: 1}, []]}), [[]]);
    });
    it('changes a field named as the mark of a list', function () {
        assert.deepStrictEqual(patch({box: {_t: 'x', left: 0}}, {box: {_t: ['x', 'y']}}), {box: {_t: 'y', left: 0}});
    });
});

// Every list of up to `end` of the values, each once, in every order
function make_lists(values, end)
{
    const out = [[]];
    for (const list of out) {
        if (list.length < end) {
            out.push(...values.filter(v => !list.includes(v)).map(v => [...list, v]));
        }
    }
    return out;
}

function json_clone(value)
{
    return JSON.parse(JSON.stringify(value));
}
