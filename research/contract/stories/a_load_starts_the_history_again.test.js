import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See a_load_starts_the_history_again.md.
describe('A load starts the history again | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({doc: {title: 'one'}});
        history = vue_history_core(object, 'doc');
        history.as_separate_step(() => object.doc.title = 'two');
        history.as_separate_step(() => object.doc.title = 'three');
        history.undo_as_one(1);
    });
    afterEach(function () {
        history.destroy();
    });

    function load() {
        object.doc = {title: 'loaded'};
    }

    function assert_state(title, undo_length, redo_length) {
        assert.deepStrictEqual([object.doc.title, history.undo_length, history.redo_length], [title, undo_length, redo_length]);
    }

    it('has one step to undo and one to redo before the load', function () {
        assert_state('two', 1, 1);
    });

    it('has nothing to undo or to redo after the load, in a new state', function () {
        const {state_uid} = history;
        load();
        history.clear();
        assert_state('loaded', 0, 0);
        assert.notStrictEqual(history.state_uid, state_uid);
    });

    it('makes step 1 of my next change', function () {
        load();
        history.clear();
        history.as_one_step(() => object.doc.title = 'mine');
        assert_state('mine', 1, 0);
    });

    it('goes back to the loaded document, and no further', function () {
        load();
        history.clear();
        history.as_one_step(() => object.doc.title = 'mine');
        history.undo_as_one(1);
        assert_state('loaded', 0, 1);
        history.undo_as_one(1);
        assert_state('loaded', 0, 1);
    });

    it('makes a step of the load when the history is not cleared', function () {
        history.as_separate_step(load);
        assert_state('loaded', 2, 0);
        history.undo_as_one(1);
        assert_state('two', 1, 1);
    });
});
