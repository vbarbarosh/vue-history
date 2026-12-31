import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See what_the_app_does_stands_apart.md.
describe('What the app does stands apart | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'A', title: ''}]});
        history = vue_history_core(object, 'rows');
    });
    afterEach(function () {
        history.destroy();
    });

    function type(letter) {
        history.as_one_step(() => object.rows[0].title += letter);
    }

    function title_correct() {
        object.rows[0].title = 'Ab';
    }

    function assert_state(title, undo_length) {
        assert.deepStrictEqual([object.rows[0].title, history.undo_length], [title, undo_length]);
    }

    it('makes one step of the letters typed in one go', function () {
        type('a');
        assert_state('a', 1);
        type('b');
        assert_state('ab', 1);
    });

    it('makes a step of its own of the correction, and of the letter after it', function () {
        type('a');
        type('b');
        history.as_separate_step(title_correct);
        assert_state('Ab', 2);
        type('c');
        assert_state('Abc', 3);
    });

    it('takes back the letter, then the correction alone', function () {
        type('a');
        type('b');
        history.as_separate_step(title_correct);
        type('c');
        history.undo_as_one(1);
        assert_state('Ab', 2);
        history.undo_as_one(1);
        assert_state('ab', 1);
    });

    it('is one step with my letters when the correction is an ordinary change', function () {
        type('a');
        type('b');
        history.as_one_step(title_correct);
        type('c');
        assert_state('Abc', 1);
        history.undo_as_one(1);
        assert_state('', 0);
    });

    it('gives back what the function returns', function () {
        assert.strictEqual(history.as_separate_step(() => 5), 5);
    });
});
