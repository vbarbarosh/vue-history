import assert from 'assert';
import field_set from './field_set.js';

describe('field_set', function () {
    it('sets a field', function () {
        const object = {};
        field_set(object, 'left', 5);
        assert.deepStrictEqual(object, {left: 5});
    });
    it('sets a field named `__proto__` as the object\'s own', function () {
        const object = {};
        field_set(object, '__proto__', {a: 1});
        assert.deepStrictEqual(Object.keys(object), ['__proto__']);
        assert.strictEqual(Object.getPrototypeOf(object), Object.prototype);
        assert.strictEqual(object.a, undefined);
        assert.strictEqual(JSON.stringify(object), '{"__proto__":{"a":1}}');
    });
    it('leaves that field to be changed and taken away, as any other', function () {
        const object = {};
        field_set(object, '__proto__', 1);
        field_set(object, '__proto__', 2);
        assert.strictEqual(JSON.stringify(object), '{"__proto__":2}');
        delete object.__proto__;
        assert.deepStrictEqual(Object.keys(object), []);
    });
});
