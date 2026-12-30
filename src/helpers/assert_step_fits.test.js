import assert from 'assert';
import assert_step_fits from './assert_step_fits.js';

describe('assert_step_fits', function () {
    it('accepts a value as the step left it', function () {
        assert_step_fits(true);
    });
    it('reports a mismatch by the name callers expect', function () {
        assert.throws(() => assert_step_fits(false), {name: 'AssertionError'});
    });
});
