import assert from 'assert';
import vue_history_core from '../vue_history_core.js';
import {reactive} from 'vue';

// See an_address_goes_into_every_step.md.
describe('An address goes into every step | stories', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({rows: []});
        history = vue_history_core(object, 'rows');
        history.as_one_step(() => object.rows.push({uid: 'picture', left: 0, src: 'blob:1'}));
        history.as_one_step(() => object.rows[0].left = 10);
        history.as_one_step(() => object.rows[0].title = 'Sky');
    });
    afterEach(function () {
        history.destroy();
    });

    function upload_end() {
        history.into_every_step(function (rows) {
            for (const row of rows) {
                if (row.uid === 'picture') {
                    row.src = '/files/1.png';
                }
            }
        });
    }

    function assert_state(picture, undo_length, redo_length) {
        const actual = [object.rows.map(v => [v.left, v.title ?? 'no title', v.src]), history.undo_length, history.redo_length];
        assert.deepStrictEqual(actual, [picture ? [picture] : [], undo_length, redo_length]);
    }

    it('shows the picture from the temporary address while the file uploads', function () {
        assert_state([10, 'Sky', 'blob:1'], 3, 0);
    });

    it('adds no step and leaves the state as it is when the upload ends', function () {
        const {state_uid} = history;
        upload_end();
        assert_state([10, 'Sky', '/files/1.png'], 3, 0);
        assert.strictEqual(history.state_uid, state_uid);
    });

    it('has the final address at every step back, and no picture at the start', function () {
        upload_end();
        history.undo_as_one(1);
        assert_state([10, 'no title', '/files/1.png'], 2, 1);
        history.undo_as_one(1);
        assert_state([0, 'no title', '/files/1.png'], 1, 2);
        history.undo_as_one(1);
        assert_state(null, 0, 3);
    });

    it('brings the picture back with the final address', function () {
        upload_end();
        history.undo_as_one(1);
        history.undo_as_one(1);
        history.undo_as_one(1);
        history.redo();
        assert_state([0, 'no title', '/files/1.png'], 1, 2);
    });

    it('has the final address in the steps to redo as well', function () {
        history.undo_as_one(1);
        history.undo_as_one(1);
        upload_end();
        assert_state([0, 'no title', '/files/1.png'], 1, 2);
        history.redo();
        history.redo();
        assert_state([10, 'Sky', '/files/1.png'], 3, 0);
    });

    it('changes nothing when the function throws', function () {
        const {state_uid} = history;
        assert.throws(() => history.into_every_step(() => assert.fail('broken')), /broken/);
        assert_state([10, 'Sky', 'blob:1'], 3, 0);
        assert.strictEqual(history.state_uid, state_uid);
        history.undo_as_one(1);
        assert_state([10, 'no title', 'blob:1'], 2, 1);
    });
});
