import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See a_look_back_undoes_nothing.md.
describe('A look back undoes nothing | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'A', left: 0}]});

        // Each move is a gesture of its own: no change joins the one before it
        history = vue_history_core(object, 'rows', {squash_timeout_ms: 0});
        history.as_one_step(() => object.rows[0].left = 10);
        history.as_one_step(() => object.rows[0].left = 20);
    });
    afterEach(function () {
        history.destroy();
    });

    function assert_nothing_undone() {
        assert.deepStrictEqual([object.rows[0].left, history.undo_length, history.redo_length], [20, 2, 0]);
    }

    for (const [steps, expected] of [
        [1, [{uid: 'A', left: 10}]],
        [2, [{uid: 'A', left: 0}]],
        [3, null],
        [0, [{uid: 'A', left: 20}]],
    ]) {
        it(`answers value_at(${steps}) and undoes nothing`, function () {
            const {state_uid} = history;
            assert.deepStrictEqual(history.value_at(steps), expected);
            assert_nothing_undone();
            assert.strictEqual(history.state_uid, state_uid);
        });
    }

    it('gives a copy: what I do to it changes neither the value nor the history', function () {
        const rows = history.value_at(1);
        rows[0].left = 99;
        rows.push({uid: 'B', left: 0});
        assert_nothing_undone();
        assert.deepStrictEqual(history.value_at(1), [{uid: 'A', left: 10}]);
        history.undo_as_one(1);
        assert.deepStrictEqual(object.rows.map(v => [v.uid, v.left]), [['A', 10]]);
    });

    it('looks back from where the history stands after an undo', function () {
        history.undo_as_one(1);
        assert.deepStrictEqual(history.value_at(1), [{uid: 'A', left: 0}]);
        assert.strictEqual(history.value_at(2), null);
    });
});
