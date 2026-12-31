import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {computed, reactive} from 'vue';

// See a_save_is_remembered_by_its_state.md.
describe('A save is remembered by its state | stories', function () {
    let app;
    let history;
    let object;

    beforeEach(function () {
        object = reactive({doc: {title: 'one'}});
        history = vue_history_core(object, 'doc');
        app = reactive({
            saved_uid: history.state_uid,
            has_changes: computed(() => history.state_uid !== app.saved_uid),
        });
        history.as_separate_step(() => object.doc.title = 'two');
        app.saved_uid = history.state_uid;
    });
    afterEach(function () {
        history.destroy();
    });

    function assert_state(title, has_changes) {
        assert.deepStrictEqual([object.doc.title, app.has_changes], [title, has_changes]);
    }

    it('has nothing to save right after the save', function () {
        assert_state('two', false);
    });

    it('has changes to save after a change', function () {
        history.as_separate_step(() => object.doc.title = 'three');
        assert_state('three', true);
    });

    it('has nothing to save after an undo back to the saved state', function () {
        history.as_separate_step(() => object.doc.title = 'three');
        history.undo_as_one(1);
        assert_state('two', false);
        assert.strictEqual(history.state_uid, app.saved_uid);
    });

    it('has the same changes to save after the redo', function () {
        history.as_separate_step(() => object.doc.title = 'three');
        const {state_uid} = history;
        history.undo_as_one(1);
        history.redo();
        assert_state('three', true);
        assert.strictEqual(history.state_uid, state_uid);
    });

    it('is in the same state after what went into every step', function () {
        history.as_separate_step(() => object.doc.title = 'three');
        const {state_uid} = history;
        history.into_every_step(v => v.src = '/files/1.png');
        assert.strictEqual(history.state_uid, state_uid);
        assert_state('three', true);
    });

    it('has changes to save after an undo past the saved state', function () {
        history.undo_as_one(1);
        assert_state('one', true);
    });

    it('is in another state when the same title is typed again', function () {
        history.as_separate_step(() => object.doc.title = 'three');
        history.as_separate_step(() => object.doc.title = 'two');
        assert_state('two', true);
    });
});
