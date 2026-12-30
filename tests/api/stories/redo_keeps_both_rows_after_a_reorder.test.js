import assert from 'assert';
import vue_history from '../../../src/vue_history.js';
import {reactive} from 'vue';

// See redo_keeps_both_rows_after_a_reorder.md.
describe('Redo keeps both rows after a reorder | stories', function () {
    let history;

    afterEach(function () {
        history.destroy();
    });

    function last_row_remove_and_undo(rows) {
        const out = reactive({rows});
        history = vue_history(out, 'rows');
        history.as_one_step(() => out.rows.pop());
        history.undo();
        assert.strictEqual(history.redo_length, 1);
        return out;
    }

    it('clears Redo without adding an Undo step when the rows reverse', function () {
        const object = last_row_remove_and_undo(['A', 'B']);
        assert.deepStrictEqual([...object.rows], ['A', 'B']);
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.is_redo_disabled, false);

        history.into_last_step(() => object.rows.reverse());

        assert.deepStrictEqual([...object.rows], ['B', 'A']);
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 0);
        assert.strictEqual(history.is_undo_disabled, true);
        assert.strictEqual(history.is_redo_disabled, true);
    });

    it('leaves B, A and both counts unchanged when redo() is called anyway', function () {
        const object = last_row_remove_and_undo(['A', 'B']);
        history.into_last_step(() => object.rows.reverse());
        const state_uid = history.state_uid;

        history.redo();

        assert.deepStrictEqual([...object.rows], ['B', 'A']);
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 0);
        assert.strictEqual(history.state_uid, state_uid);
    });

    for (const [name, rows] of [
        ['rows without keys', [{name: 'A'}, {name: 'B'}]],
        ['rows with a repeated key', [{id: 1, name: 'A'}, {id: 1, name: 'B'}]],
        ['a number and a row with that key', [0, {id: 0}]],
    ]) {
        it(`drops the removal after reversing ${name}`, function () {
            const object = last_row_remove_and_undo(rows.slice());
            history.into_last_step(() => object.rows.reverse());
            assert.strictEqual(history.redo_length, 0);
        });
    }

    it('recognizes the reversal even when the fields changed order', function () {
        const object = last_row_remove_and_undo([{left: 1, top: 0}, {left: 2, top: 0}]);
        history.into_last_step(() => object.rows = [{top: 0, left: 2}, {top: 0, left: 1}]);
        assert.strictEqual(history.redo_length, 0);
    });

    it('keeps the removal when another row was edited in place', function () {
        const object = last_row_remove_and_undo([{width: 10}, {width: 20}]);
        history.into_last_step(() => object.rows[0].width = 15);
        history.redo();
        assert.deepStrictEqual(object.rows.map(v => v.width), [15]);
    });

    it('keeps the removal when the same keyed row was edited in place', function () {
        const object = last_row_remove_and_undo([{id: 'A'}, {id: 'B', width: 10}]);
        history.into_last_step(() => object.rows[1].width = 20);
        history.redo();
        assert.deepStrictEqual(object.rows.map(v => v.id), ['A']);
        history.undo();
        assert.strictEqual(object.rows[1].width, 20);
    });
});
