import assert from 'assert';
import vue_history from '../../../src/vue_history.js';
import {reactive} from 'vue';

// See redo_leaves_the_replacement_row_unchanged.md.
describe('Redo leaves the replacement row unchanged | stories', function () {
    let history;

    afterEach(function () {
        history.destroy();
    });

    function move_and_undo(rows, index = 0) {
        const out = reactive({rows});
        history = vue_history(out, 'rows');
        history.as_one_step(() => out.rows[index].left = 10);
        history.undo();
        assert.strictEqual(out.rows[index].left, 0);
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 1);
        return out;
    }

    it('leaves the new row at 3 when redo() is called', function () {
        const object = move_and_undo([{uid: '$$index:0', left: 0}]);
        history.into_last_step(() => object.rows.splice(0, 1, {left: 3}));
        const state_uid = history.state_uid;

        history.redo();

        assert.deepStrictEqual({...object.rows[0]}, {left: 3});
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 0);
        assert.strictEqual(history.state_uid, state_uid);
    });

    it('drops the edit as soon as the row is replaced', function () {
        const object = move_and_undo([{uid: '$$index:0', left: 0}]);
        history.into_last_step(() => object.rows.splice(0, 1, {left: 3}));
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 0);
    });

    it('also tells an id apart from a position later in the list', function () {
        const object = move_and_undo([{id: 1}, {id: '$$index:1', left: 0}], 1);
        history.into_last_step(() => object.rows.splice(1, 1, {left: 3}));
        assert.strictEqual(history.redo_length, 0);
    });

    it('drops the edit when the new row is the one with a key', function () {
        const object = move_and_undo([{left: 0}]);
        history.into_last_step(() => object.rows.splice(0, 1, {uid: '$$index:0', left: 3}));
        assert.strictEqual(history.redo_length, 0);
    });

    for (const [value, row] of [
        [0, {id: 0}],
        ['', {uid: ''}],
        [null, {left: 3}],
    ]) {
        it(`keeps the row that replaced the value ${JSON.stringify(value)}`, function () {
            const object = reactive({rows: [value]});
            history = vue_history(object, 'rows');
            history.as_one_step(() => object.rows.pop());
            history.undo();
            history.into_last_step(() => object.rows.splice(0, 1, row));
            history.redo();
            assert.strictEqual(object.rows.length, 1);
            assert.deepStrictEqual({...object.rows[0]}, row);
        });
    }

    for (const [name, row] of [
        ['a key that looks like a position', {uid: '$$index:0', left: 0, top: 0}],
        ['no key', {left: 0, top: 0}],
    ]) {
        it(`keeps an edit to the same row with ${name}`, function () {
            const object = move_and_undo([row]);
            history.into_last_step(() => object.rows[0].top = 3);
            history.redo();
            assert.strictEqual(object.rows[0].left, 10);
            assert.strictEqual(object.rows[0].top, 3);
        });
    }
});
