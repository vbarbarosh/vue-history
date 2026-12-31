import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See one_redo_brings_back_steps_undone_as_one.md.
describe('One redo brings back steps undone as one | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'A', left: 0, title: 'old'}, {uid: 'B', left: 0}]});
        history = vue_history_core(object, 'rows');
        history.as_one_step(() => object.rows[0].left = 10);
        history.as_one_step(() => object.rows[1].left = 20);
        history.as_one_step(() => object.rows[0].title = 'new');
    });
    afterEach(function () {
        history.destroy();
    });

    function assert_state(a, b, undo_length, redo_length) {
        const [row_a, row_b] = object.rows;
        const actual = [[row_a.left, row_a.title], row_b.left, history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [a, b, undo_length, redo_length]);
    }

    it('makes three steps of the three changes', function () {
        assert_state([10, 'new'], 20, 3, 0);
    });

    it('takes the three back at once, with one step to redo', function () {
        history.undo_as_one(3);
        assert_state([0, 'old'], 0, 0, 1);
    });

    it('brings all three back with one redo, as one step', function () {
        history.undo_as_one(3);
        history.redo();
        assert_state([10, 'new'], 20, 1, 0);
    });

    it('takes them back again with an undo of one step', function () {
        history.undo_as_one(3);
        history.redo();
        history.undo_as_one(1);
        assert_state([0, 'old'], 0, 0, 1);
    });

    it('changes nothing when asked for more steps than there are, or for none', function () {
        history.undo_as_one(4);
        history.undo_as_one(0);
        assert_state([10, 'new'], 20, 3, 0);
    });

    it('takes back two of the three, and leaves the first', function () {
        history.undo_as_one(2);
        assert_state([10, 'old'], 0, 1, 1);
        history.redo();
        assert_state([10, 'new'], 20, 2, 0);
    });
});
