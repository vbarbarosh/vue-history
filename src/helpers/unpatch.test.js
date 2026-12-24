import assert from 'assert';
import unpatch from './unpatch.js';

import {create} from 'jsondiffpatch';

const inst = create({objectHash: v => v.uid});

describe('unpatch', function () {
    it('gives the value before for a thousand random edits of a list', function () {
        const random = make_random(1);
        for (let i = 0; i < 1000; ++i) {
            const a = make_rows(random);
            const b = rows_edit(a, random);
            const diff = inst.diff(a, b);
            assert.deepStrictEqual(unpatch(json_clone(b), json_clone(diff ?? null) ?? undefined), a);
        }
    });
    it('takes away a field that was added', function () {
        assert.deepStrictEqual(unpatch({a: 1, b: 2}, {b: [2]}), {a: 1});
    });
    it('brings back a field that was removed', function () {
        assert.deepStrictEqual(unpatch({a: 1}, {b: [2, 0, 0]}), {a: 1, b: 2});
    });
    it('brings back a field named as a method of every object', function () {
        assert.deepStrictEqual(unpatch({a: 1}, {constructor: [2, 0, 0]}), {a: 1, constructor: 2});
    });
    it('refuses a value the change did not leave', function () {
        assert.throws(() => unpatch({a: 3}, {a: [1, 2]}), /not as the last step left it/);
    });
    it('names that refusal an AssertionError', function () {
        assert.throws(() => unpatch({a: 3}, {a: [1, 2]}), {name: 'AssertionError'});
    });
    it('refuses to take away a field that is not as it was added', function () {
        assert.throws(() => unpatch({a: 1, b: 3}, {b: [2]}), /not as the last step left it/);
    });
    it('refuses to bring back a field over one that is there again', function () {
        assert.throws(() => unpatch({a: 1, b: 7}, {b: [2, 0, 0]}), /not as the last step left it/);
    });
    it('refuses to take away a row that is not the one added', function () {
        assert.throws(() => unpatch([{uid: 'b'}], {_t: 'a', 0: [{uid: 'a'}]}), /not as the last step left it/);
    });
    it('refuses a moved row that is not there', function () {
        assert.throws(() => unpatch([{uid: 'a'}], {_t: 'a', _0: ['', 3, 3]}), {name: 'AssertionError'});
    });
});

// The same numbers in each run
function make_random(seed)
{
    let state = seed;
    return function (end) {
        state = (state*1664525 + 1013904223) >>> 0;
        return Math.floor((state/4294967296)*end);
    };
}

function make_rows(random)
{
    return Array.from({length: 1 + random(5)}, (v, i) => ({uid: `a${i}`, box: {left: 0, top: 0}}));
}

// Up to five rows added, removed, changed and moved, all at once
function rows_edit(rows, random)
{
    const out = json_clone(rows);
    for (let i = 0, end = 1 + random(5); i < end; ++i) {
        const index = random(out.length);
        switch (random(4)) {
        case 0:
            out.splice(random(out.length + 1), 0, {uid: `b${i}`, box: {left: 0, top: 0}});
            break;
        case 1:
            out.splice(index, 1);
            break;
        case 2:
            if (out[index]) {
                out[index].box.left = 10 + i;
            }
            break;
        case 3:
            out.splice(random(out.length), 0, ...out.splice(index, 1));
            break;
        }
    }
    return out;
}

function json_clone(value)
{
    return JSON.parse(JSON.stringify(value));
}
