import assert from 'assert';
import json_copy from './json_copy.js';
import json_share from './json_share.js';

describe('json_copy', function () {
    it('gives the same JSON, with every list and object made anew', function () {
        const value = {title: 'one', rows: [{uid: 'a', point: [1, 2]}], none: null};
        const copy = json_copy(value);
        assert.deepStrictEqual(copy, value);
        assert.notStrictEqual(copy, value);
        assert.notStrictEqual(copy.rows, value.rows);
        assert.notStrictEqual(copy.rows[0], value.rows[0]);
        assert.notStrictEqual(copy.rows[0].point, value.rows[0].point);
    });
    it('gives a copy that may be changed, of one that may not', function () {
        const copy = json_copy(json_share({rows: [{uid: 'a'}]}));
        copy.rows[0].uid = 'b';
        copy.rows.push({uid: 'c'});
        copy.title = 'two';
        delete copy.title;
        assert.deepStrictEqual(copy, {rows: [{uid: 'b'}, {uid: 'c'}]});
    });
    it('copies a date and a pattern', function () {
        const value = {date: new Date(5), pattern: /a+/g};
        const copy = json_copy(value);
        assert.notStrictEqual(copy.date, value.date);
        assert.strictEqual(copy.date.getTime(), 5);
        assert.notStrictEqual(copy.pattern, value.pattern);
        assert.strictEqual(String(copy.pattern), '/a+/g');
    });
    it('keeps a field named as a part of every object', function () {
        const value = JSON.parse('{"__proto__": {"a": 1}, "constructor": 1, "hasOwnProperty": 2}');
        const copy = json_copy(value);
        assert.strictEqual(JSON.stringify(copy), JSON.stringify(value));
        assert.strictEqual(Object.getPrototypeOf(copy), Object.prototype);
        assert.strictEqual(copy.a, undefined);
    });
    it('gives a plain value as it is', function () {
        for (const value of [undefined, null, 0, '', 'a', true]) {
            assert.strictEqual(json_copy(value), value);
        }
    });
});
