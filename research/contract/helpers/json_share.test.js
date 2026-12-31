import assert from 'assert';
import json_share from './json_share.js';

import {reactive} from 'vue';

describe('json_share', function () {
    it('gives a copy that is the same JSON', function () {
        const value = {title: 'one', rows: [{uid: 'a', left: 0}, 5, 'text', null, true]};
        const shared = json_share(value);
        assert.deepStrictEqual(shared, value);
        assert.notStrictEqual(shared, value);
        assert.notStrictEqual(shared.rows[0], value.rows[0]);
    });
    it('freezes the copy at every depth', function () {
        const shared = json_share({rows: [{uid: 'a'}]});
        assert.ok(Object.isFrozen(shared));
        assert.ok(Object.isFrozen(shared.rows));
        assert.ok(Object.isFrozen(shared.rows[0]));
    });
    it('is the copy before when nothing differs', function () {
        const prev = json_share({rows: [{uid: 'a', left: 0}]});
        assert.strictEqual(json_share({rows: [{left: 0, uid: 'a'}]}, prev), prev);
    });
    it('keeps the parts that are the same, and makes anew the ones that lead to a change', function () {
        const prev = json_share({title: 'one', rows: [{uid: 'a', left: 0}, {uid: 'b', left: 0}]});
        const shared = json_share({title: 'one', rows: [{uid: 'a', left: 0}, {uid: 'b', left: 10}]}, prev);
        assert.notStrictEqual(shared, prev);
        assert.notStrictEqual(shared.rows, prev.rows);
        assert.strictEqual(shared.rows[0], prev.rows[0]);
        assert.notStrictEqual(shared.rows[1], prev.rows[1]);
        assert.deepStrictEqual(prev.rows[1], {uid: 'b', left: 0});
    });
    it('keeps a row that moved', function () {
        const prev = json_share([{uid: 'a'}, {uid: 'b'}, {uid: 'c'}]);
        const shared = json_share([{uid: 'c'}, {uid: 'a'}, {uid: 'b'}], prev);
        assert.deepStrictEqual([shared[0], shared[1], shared[2]], [prev[2], prev[0], prev[1]]);
        assert.strictEqual(shared[0], prev[2]);
        assert.strictEqual(shared[1], prev[0]);
        assert.strictEqual(shared[2], prev[1]);
    });
    it('keeps the rows after one that came, and after one that went', function () {
        const prev = json_share([{uid: 'a'}, {uid: 'b'}]);
        const added = json_share([{uid: 'new'}, {uid: 'a'}, {uid: 'b'}], prev);
        assert.strictEqual(added[1], prev[0]);
        assert.strictEqual(added[2], prev[1]);
        const removed = json_share([{uid: 'b'}], prev);
        assert.strictEqual(removed[0], prev[1]);
    });
    it('tells a field that went, a field that came, and a list that became an object', function () {
        const prev = json_share({a: 1, b: [1]});
        assert.deepStrictEqual(json_share({a: 1}, prev), {a: 1});
        assert.deepStrictEqual(json_share({a: 1, b: [1], c: 2}, prev), {a: 1, b: [1], c: 2});
        assert.deepStrictEqual(json_share({a: 1, b: {0: 1}}, prev), {a: 1, b: {0: 1}});
        assert.deepStrictEqual(json_share([], json_share({})), []);
        assert.deepStrictEqual(json_share({}, json_share([])), {});
    });
    it('takes a field that is undefined or a function for no field, and for null in a list', function () {
        const prev = json_share({a: 1});
        assert.strictEqual(json_share({a: 1, b: undefined, c: assert}, prev), prev);
        assert.deepStrictEqual(json_share([undefined, assert]), [null, null]);
        assert.strictEqual(json_share(assert), null);
    });
    it('is undefined when there is no value', function () {
        assert.strictEqual(json_share(undefined), undefined);
        assert.strictEqual(json_share(undefined, json_share({a: 1})), undefined);
        assert.deepStrictEqual(json_share({a: 1}, undefined), {a: 1});
    });
    it('keeps a date and a pattern, each as a copy, the one before when they read the same', function () {
        const date = new Date(5);
        const prev = json_share({date, pattern: /a+/g});
        assert.notStrictEqual(prev.date, date);
        assert.strictEqual(prev.date.getTime(), 5);
        assert.strictEqual(String(prev.pattern), '/a+/g');
        assert.strictEqual(json_share({date: new Date(5), pattern: /a+/g}, prev), prev);
        assert.strictEqual(json_share({date: new Date(6), pattern: /a+/g}, prev).date.getTime(), 6);
        assert.notStrictEqual(json_share({date: new Date(5), pattern: /a+/}, prev), prev);
    });
    it('takes a number that is none for null, as JSON does', function () {
        const value = {a: NaN, b: [Infinity, -Infinity]};
        assert.deepStrictEqual(json_share(value), JSON.parse(JSON.stringify(value)));
        const prev = json_share({a: null});
        assert.strictEqual(json_share({a: NaN}, prev), prev);
    });
    it('is the copy itself when it is given back', function () {
        const prev = json_share({rows: [{uid: 'a'}]});
        assert.strictEqual(json_share(prev, prev), prev);
        assert.strictEqual(json_share({rows: prev.rows}, prev), prev);
    });
    it('keeps a field named as a part of every object', function () {
        const value = JSON.parse('{"__proto__": {"a": 1}, "constructor": 1, "hasOwnProperty": 2, "toString": 3}');
        const shared = json_share(value);
        assert.deepStrictEqual(Object.keys(shared), ['__proto__', 'constructor', 'hasOwnProperty', 'toString']);
        assert.strictEqual(Object.getPrototypeOf(shared), Object.prototype);
        assert.strictEqual(JSON.stringify(shared), JSON.stringify(value));
        assert.strictEqual(json_share(JSON.parse(JSON.stringify(value)), shared), shared);
    });
    it('tells an object with no field from one whose field is named as a part of every object', function () {
        const prev = json_share({});
        const shared = json_share(JSON.parse('{"__proto__": 1}'), prev);
        assert.notStrictEqual(shared, prev);
        assert.deepStrictEqual(Object.keys(shared), ['__proto__']);
        assert.notStrictEqual(json_share({}, json_share({constructor: 1})), json_share({constructor: 1}));
        assert.deepStrictEqual(Object.keys(json_share({}, json_share({constructor: 1}))), []);
    });
    it('keeps a row that moved though a pattern in it reads as no text', function () {
        const prev = json_share([{uid: 'a', pattern: /a/}, {uid: 'a', pattern: /b/}, {uid: 'c'}]);
        const shared = json_share([{uid: 'c'}, {uid: 'a', pattern: /a/}, {uid: 'a', pattern: /b/}], prev);
        assert.strictEqual(shared[0], prev[2]);
        assert.deepStrictEqual(shared.slice(1).map(v => String(v.pattern)), ['/a/', '/b/']);
    });
    it('shares the rows of a list that lost its last ones', function () {
        const prev = json_share([{uid: 'a'}, {uid: 'b'}, {uid: 'c'}]);
        const shared = json_share([{uid: 'a'}, {uid: 'b'}], prev);
        assert.notStrictEqual(shared, prev);
        assert.strictEqual(shared.length, 2);
        assert.strictEqual(shared[0], prev[0]);
        assert.strictEqual(shared[1], prev[1]);
        assert.ok(Object.isFrozen(shared));
        assert.strictEqual(json_share([], prev).length, 0);
    });
    it('makes an object anew when a field of it went', function () {
        const prev = json_share({a: {x: 1}, b: 2});
        const shared = json_share({a: {x: 1}}, prev);
        assert.deepStrictEqual(shared, {a: {x: 1}});
        assert.strictEqual(shared.a, prev.a);
        assert.deepStrictEqual(json_share({}, prev), {});
    });
    it('reads a field named as a method of every object, of an object that Vue watches', function () {
        const prev = json_share([{uid: 'a', hasOwnProperty: 5}]);
        assert.strictEqual(json_share([reactive({uid: 'a', hasOwnProperty: 5})], prev), prev);
        assert.deepStrictEqual(json_share([reactive({uid: 'a', hasOwnProperty: 6})], prev), [{uid: 'a', hasOwnProperty: 6}]);
    });
    it('drops a function that came in place of a field, and keeps the fields around it', function () {
        const prev = json_share({a: 1, b: 2, c: 3});
        assert.deepStrictEqual(json_share({a: 1, b: () => 2, c: 4}, prev), {a: 1, c: 4});
        assert.deepStrictEqual(json_share({a: 1, b: () => 2, c: 3}, prev), {a: 1, c: 3});
    });
    it('makes a longer and a shorter list, the rows that stayed shared', function () {
        const prev = json_share([{uid: 'a'}, {uid: 'b'}]);
        const longer = json_share([{uid: 'a'}, {uid: 'b'}, {uid: 'c'}, 5], prev);
        assert.deepStrictEqual(longer, [{uid: 'a'}, {uid: 'b'}, {uid: 'c'}, 5]);
        assert.strictEqual(longer[1], prev[1]);
        assert.ok(Object.isFrozen(longer));
        const shorter = json_share([{uid: 'a'}], prev);
        assert.deepStrictEqual(shorter, [{uid: 'a'}]);
        assert.strictEqual(shorter[0], prev[0]);
    });
    it('tells 0 from null, from an empty text and from false', function () {
        for (const [a, b] of [[0, null], [0, ''], [0, false], [null, ''], [null, false], ['', false]]) {
            assert.notStrictEqual(json_share([b], json_share([a]))[0], a);
            assert.strictEqual(json_share([b], json_share([a]))[0], b);
        }
    });
});
