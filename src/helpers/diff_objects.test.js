import assert from 'assert';
import diff_objects from './diff_objects.js';

import {create} from 'jsondiffpatch';

const inst = create({objectHash: v => v.uid});
inst.processor.pipes.diff.replace('objects', diff_objects);

describe('diff_objects', function () {
    it('sees a field named as a method of every object when it is added', function () {
        assert.deepStrictEqual(inst.diff({}, {constructor: 1}), {constructor: [1]});
    });
    it('sees it when it is removed', function () {
        assert.deepStrictEqual(inst.diff({constructor: 1}, {}), {constructor: [1, 0, 0]});
    });
    it('finds the changes of fields, one in another too', function () {
        assert.deepStrictEqual(inst.diff({a: 1, box: {w: 1, h: 2}}, {a: 1, box: {w: 3, h: 2}}), {box: {w: [1, 3]}});
    });
    it('finds none in two empty objects', function () {
        assert.strictEqual(inst.diff({}, {}), undefined);
    });
    it('leaves lists to jsondiffpatch', function () {
        assert.deepStrictEqual(inst.diff([{uid: 'a', n: 1}], [{uid: 'a', n: 2}]), {_t: 'a', 0: {n: [1, 2]}});
    });
});
