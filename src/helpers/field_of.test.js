import assert from 'assert';
import field_of from './field_of.js';

describe('field_of', function () {
    it('gives the value of a field', function () {
        assert.strictEqual(field_of({left: 1}, 'left'), 1);
    });
    it('gives nothing for a field that every object inherits', function () {
        assert.strictEqual(field_of({left: 1}, 'constructor'), undefined);
    });
});
