import assert from 'assert';
import key_from_row from './key_from_row.js';

describe('key_from_row', function () {
    it('is the uid of a row, else its id', function () {
        assert.strictEqual(key_from_row({uid: 'a', id: 5}), 'a');
        assert.strictEqual(key_from_row({id: 5}), 5);
        assert.strictEqual(key_from_row({uid: null, id: 'b'}), 'b');
    });
    it('takes 0 and an empty text for keys', function () {
        assert.strictEqual(key_from_row({uid: 0}), 0);
        assert.strictEqual(key_from_row({uid: ''}), '');
    });
    it('is undefined for a row with no key, and for a key that is no number and no text', function () {
        assert.strictEqual(key_from_row({left: 0}), undefined);
        assert.strictEqual(key_from_row({uid: {a: 1}}), undefined);
        assert.strictEqual(key_from_row({uid: true}), undefined);
        assert.strictEqual(key_from_row([1, 2]), undefined);
    });
    it('is null for a plain value', function () {
        assert.strictEqual(key_from_row(5), null);
        assert.strictEqual(key_from_row('uid'), null);
        assert.strictEqual(key_from_row(null), null);
    });
});
