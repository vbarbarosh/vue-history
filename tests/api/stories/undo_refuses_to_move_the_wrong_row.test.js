import assert from 'assert';
import vue_history from '../../../src/vue_history.js';
import {nextTick, reactive} from 'vue';

// See undo_refuses_to_move_the_wrong_row.md.
describe('Undo refuses to move the wrong row | stories', function () {
    let history;

    afterEach(function () {
        history.destroy();
    });

    function row_a_move(rows = [{uid: 'A', left: 0}]) {
        const out = reactive({rows});
        history = vue_history(out, 'rows');
        history.as_one_step(() => out.rows[0].left = 10);
        assert.strictEqual(history.undo_length, 1);
        assert.strictEqual(history.redo_length, 0);
        return out;
    }

    function row_b_insert(rows) {
        rows.unshift({uid: 'B', left: 10});
    }

    function assert_refused(object, fn) {
        const {rows} = object;
        const before = JSON.stringify(rows);
        const {state_uid, diffs_undo, diffs_redo} = history;
        assert.throws(fn, {name: 'AssertionError'});
        assert.strictEqual(object.rows, rows);
        assert.strictEqual(JSON.stringify(rows), before);
        assert.strictEqual(history.state_uid, state_uid);
        assert.deepStrictEqual(history.diffs_undo, diffs_undo);
        assert.deepStrictEqual(history.diffs_redo, diffs_redo);
    }

    it('keeps B and A at 10 and leaves the move on the undo stack', function () {
        const object = row_a_move();
        history.into_every_step(row_b_insert);
        assert.deepStrictEqual(object.rows.map(v => [v.uid, v.left]), [['B', 10], ['A', 10]]);
        assert_refused(object, history.undo);
        assert.strictEqual(history.undo_length, 1);
        assert.strictEqual(history.redo_length, 0);
    });

    it('refuses to redo the move on B when both rows are at 0', function () {
        const object = row_a_move();
        history.undo();
        history.into_every_step(v => v.unshift({uid: 'B', left: 0}));
        assert_refused(object, history.redo);
        assert.strictEqual(history.undo_length, 0);
        assert.strictEqual(history.redo_length, 1);
    });

    it('refuses the same move when reading the previous value', function () {
        const object = row_a_move();
        history.into_every_step(row_b_insert);
        assert_refused(object, () => history.value_at(1));
    });

    it('keeps a later edit separate and refuses a combined undo in full', function () {
        const object = row_a_move();
        history.into_every_step(row_b_insert);
        history.as_one_step(() => object.rows[0].left = 15);
        assert.strictEqual(history.undo_length, 2);
        assert_refused(object, () => history.undo_as_one(2));
        history.undo();
        assert.strictEqual(object.rows[0].left, 10);
        assert_refused(object, history.undo);
        history.redo();
        assert.strictEqual(object.rows[0].left, 15);
    });

    it('refuses to change B when A was removed', function () {
        const object = row_a_move([{uid: 'A', left: 0}, {uid: 'B', left: 10}]);
        history.into_every_step(v => v.shift());
        assert_refused(object, history.undo);
    });

    it('refuses a swap even when the rows have no keys', function () {
        const object = row_a_move([{name: 'A', left: 0}, {name: 'B', left: 10}]);
        history.into_every_step(v => v.reverse());
        assert_refused(object, history.undo);
    });

    it('recognizes two rows that traded places even when their fields match', function () {
        const object = row_a_move([{left: 0}, {left: 10}]);
        const first = object.rows[0];
        history.into_every_step(v => v.reverse());
        assert.strictEqual(object.rows[1], first);
        assert_refused(object, history.undo);
    });

    it('lets a listener update the list without applying the old move', async function () {
        const object = row_a_move();
        history.into_every_step(row_b_insert);
        history.on_change(() => object.rows[0].top = 5);
        await nextTick();
        assert.strictEqual(object.rows[0].top, 5);
        assert_refused(object, history.undo);
    });

    it('undoes an ordinary insertion and then the move of A', function () {
        const object = row_a_move();
        history.as_one_step(() => row_b_insert(object.rows));
        history.undo();
        assert.deepStrictEqual(object.rows.map(v => [v.uid, v.left]), [['A', 10]]);
        history.undo();
        assert.deepStrictEqual(object.rows.map(v => [v.uid, v.left]), [['A', 0]]);
    });
});
