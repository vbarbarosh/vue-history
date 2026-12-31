import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive, toRaw} from 'vue';

const ROW_JSON = '{"uid": "$$index:0", "_t": "a", "__proto__": {"left": 0}, "constructor": 1, "hasOwnProperty": 2}';
const ROW_ADDED_JSON = '{"uid": "$$index:1", "_t": "a", "__proto__": null, "constructor": null, "hasOwnProperty": null}';

// See a_field_named_as_the_code_s_own_is_data.md.
describe('A field named as the code\'s own is data | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [JSON.parse(ROW_JSON)]});
        history = vue_history_core(object, 'rows');
        history.as_one_step(function () {
            object.rows[0]._t = 'b';
            Object.defineProperty(object.rows[0], '__proto__', {value: {left: 5}, enumerable: true, configurable: true, writable: true});
        });
        history.as_one_step(() => object.rows.unshift(JSON.parse(ROW_ADDED_JSON)));
    });
    afterEach(function () {
        history.destroy();
    });

    // Read without Vue 3 around the rows: it answers `hasOwnProperty` of a
    // reactive object with a function of its own
    function assert_state(rows_json, undo_length, redo_length) {
        const actual = [JSON.parse(JSON.stringify(toRaw(object.rows))), history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [rows_json.map(v => JSON.parse(v)), undo_length, redo_length]);
    }

    it('makes two steps of the two changes', function () {
        const row_changed_json = ROW_JSON.replace('"_t": "a"', '"_t": "b"').replace('{"left": 0}', '{"left": 5}');
        assert_state([ROW_ADDED_JSON, row_changed_json], 2, 0);
    });

    it('brings the row back field for field', function () {
        history.undo_as_one(2);
        assert_state([ROW_JSON], 0, 1);
        assert.strictEqual(JSON.stringify(toRaw(object.rows)), JSON.stringify([JSON.parse(ROW_JSON)]));
    });

    it('keeps `__proto__` a field of the row, and the row a plain object', function () {
        history.undo_as_one(2);
        const [row] = toRaw(object.rows);
        assert.ok(Object.prototype.hasOwnProperty.call(row, '__proto__'));
        assert.strictEqual(Object.getPrototypeOf(row), Object.prototype);
        assert.strictEqual(row.left, undefined);
        assert.strictEqual(row.hasOwnProperty, 2);
    });

    it('brings both rows again with one redo', function () {
        const row_changed_json = ROW_JSON.replace('"_t": "a"', '"_t": "b"').replace('{"left": 0}', '{"left": 5}');
        history.undo_as_one(2);
        history.redo();
        assert_state([ROW_ADDED_JSON, row_changed_json], 1, 0);
    });

    it('takes back the change of `_t` and `__proto__` alone', function () {
        history.undo_as_one(1);
        history.undo_as_one(1);
        assert_state([ROW_JSON], 0, 2);
    });

    it('puts a field into every step of a row so named', function () {
        history.into_every_step(function (rows) {
            for (const row of rows) {
                row.constructor = 'kept';
            }
        });
        history.undo_as_one(2);
        assert_state([ROW_JSON.replace('"constructor": 1', '"constructor": "kept"')], 0, 1);
    });
});
