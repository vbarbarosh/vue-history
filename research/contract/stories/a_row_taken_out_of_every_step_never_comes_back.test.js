import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See a_row_taken_out_of_every_step_never_comes_back.md.
describe('A row taken out of every step never comes back | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'A', left: 0}, {uid: 'B', left: 0}]});
        history = vue_history_core(object, 'rows');
        history.as_one_step(() => object.rows[0].left = 10);
        history.as_one_step(() => object.rows[1].left = 20);
    });
    afterEach(function () {
        history.destroy();
    });

    function row_b_take_out(rows) {
        const i = rows.findIndex(v => v.uid === 'B');
        if (i !== -1) {
            rows.splice(i, 1);
        }
    }

    function assert_state(rows, undo_length, redo_length) {
        const actual = [object.rows.map(v => [v.uid, v.left]), history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [rows, undo_length, redo_length]);
    }

    it('has two steps, one for each row', function () {
        assert_state([['A', 10], ['B', 20]], 2, 0);
    });

    it('loses B and the step that moved it', function () {
        history.into_every_step(row_b_take_out);
        assert_state([['A', 10]], 1, 0);
    });

    it('undoes and redoes the move of A, with no B', function () {
        history.into_every_step(row_b_take_out);
        history.undo_as_one(1);
        assert_state([['A', 0]], 0, 1);
        history.redo();
        assert_state([['A', 10]], 1, 0);
    });

    it('goes back to the state before the move of B', function () {
        const {state_uid} = history;
        history.undo_as_one(1);
        const state_uid_before = history.state_uid;
        history.redo();
        assert.strictEqual(history.state_uid, state_uid);
        history.into_every_step(row_b_take_out);
        assert.strictEqual(history.state_uid, state_uid_before);
    });

    it('undoes every step when a row is put into every step', function () {
        history.into_every_step(v => v.unshift({uid: 'C', left: 5}));
        assert_state([['C', 5], ['A', 10], ['B', 20]], 2, 0);
        history.undo_as_one(1);
        assert_state([['C', 5], ['A', 10], ['B', 0]], 1, 1);
        history.undo_as_one(1);
        assert_state([['C', 5], ['A', 0], ['B', 0]], 0, 2);
    });

    it('undoes every step when the rows are put in another order', function () {
        history.into_every_step(v => v.reverse());
        assert_state([['B', 20], ['A', 10]], 2, 0);
        history.undo_as_one(2);
        assert_state([['B', 0], ['A', 0]], 0, 1);
        history.redo();
        assert_state([['B', 20], ['A', 10]], 1, 0);
    });
});
