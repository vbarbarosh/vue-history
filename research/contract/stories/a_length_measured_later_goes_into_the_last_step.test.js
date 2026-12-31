import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See a_length_measured_later_goes_into_the_last_step.md.
describe('A length measured later goes into the last step | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'box', left: 0}]});
        history = vue_history_core(object, 'rows');
        history.as_one_step(() => object.rows.push({uid: 'sound', length: null}));
        history.as_one_step(() => object.rows[0].left = 10);
        history.undo_as_one(1);
    });
    afterEach(function () {
        history.destroy();
    });

    function length_arrive() {
        history.into_last_step(() => object.rows[1].length = 12);
    }

    function assert_state(left, length, undo_length, redo_length) {
        const sound = object.rows.find(v => v.uid === 'sound');
        const actual = [object.rows[0].left, sound ? sound.length : 'no sound', history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [left, length, undo_length, redo_length]);
    }

    it('has a sound with no length and a move to redo', function () {
        assert_state(0, null, 1, 1);
    });

    it('adds no step when the length arrives, and keeps the move to redo', function () {
        length_arrive();
        assert_state(0, 12, 1, 1);
    });

    it('moves the box again on a redo, the length still there', function () {
        length_arrive();
        history.redo();
        assert_state(10, 12, 2, 0);
    });

    it('takes the length away with the sound, and brings both back', function () {
        length_arrive();
        history.redo();
        history.undo_as_one(2);
        assert_state(0, 'no sound', 0, 1);
        history.redo();
        assert_state(10, 12, 1, 0);
    });

    it('gives a new state to the step it went into', function () {
        const {state_uid} = history;
        length_arrive();
        assert.notStrictEqual(history.state_uid, state_uid);
    });

    it('leaves nothing to redo when the box is taken away', function () {
        history.into_last_step(() => object.rows.shift());
        assert.deepStrictEqual([object.rows.length, history.undo_length, history.redo_length], [1, 1, 0]);
        history.redo();
        assert.deepStrictEqual(object.rows.map(v => v.uid), ['sound']);
    });
});
