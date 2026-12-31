import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {nextTick, reactive} from 'vue';

// See a_drag_is_one_step.md.
describe('A drag is one step | stories', function () {
    let history;
    let object;
    let release;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'A', left: 0}]});
        history = vue_history_core(object, 'rows');
    });
    afterEach(function () {
        history.destroy();
    });

    function press() {
        return history.as_one_step(() => new Promise(v => release = v));
    }

    async function move(left) {
        object.rows[0].left = left;
        await nextTick();
    }

    function assert_state(left, is_step_open, undo_length, redo_length) {
        const actual = [object.rows[0].left, history.is_step_open, history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [left, is_step_open, undo_length, redo_length]);
    }

    it('keeps the step open while the box is held, with nothing to undo', async function () {
        press();
        assert_state(0, true, 0, 0);
        await move(10);
        await move(20);
        await move(30);
        assert_state(30, true, 0, 0);
    });

    it('leaves one step when the box is let go', async function () {
        const drag = press();
        await move(10);
        await move(20);
        await move(30);
        release();
        await drag;
        assert_state(30, false, 1, 0);
    });

    it('puts the box back at 0 with one undo', async function () {
        const drag = press();
        await move(10);
        await move(20);
        await move(30);
        release();
        await drag;
        history.undo_as_one(1);
        assert_state(0, false, 0, 1);
    });

    it('takes nothing back while the box is held', async function () {
        history.as_one_step(() => object.rows[0].left = 5);
        press();
        await move(10);
        history.undo_as_one(1);
        assert_state(10, true, 1, 0);
    });

    it('closes the step when the drag is broken off', async function () {
        const drag = history.as_one_step(async function () {
            object.rows[0].left = 10;
            await nextTick();
            throw new Error('broken off');
        });
        await assert.rejects(drag, /broken off/);
        assert_state(10, false, 1, 0);
    });
});
