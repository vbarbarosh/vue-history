import assert from 'assert';
import vue_history_from_core from './vue_history_from_core.js';

import {nextTick, reactive, watch} from 'vue';

// The names that apps call are judged by the tests of `src/`, run against
// this file: the README says how. Here is what those tests do not ask
describe('vue_history_from_core', function () {
    let history;
    let object;

    beforeEach(function () {
        object = reactive({doc: {title: 'one'}});
        history = vue_history_from_core(object, 'doc', {squash_timeout_ms: 0});
    });
    afterEach(function () {
        history.destroy();
    });

    it('asks a listener once a change when it takes itself off and on again', async function () {
        let calls = 0;
        let off = history.on_change(listener);
        function listener() {
            calls++;
            off();
            if (calls < 12) {
                off = history.on_change(listener);
            }
        }

        object.doc.title = 'two';
        await nextTick();
        assert.strictEqual(calls, 1);
        object.doc.title = 'three';
        await nextTick();
        assert.strictEqual(calls, 2);
    });
    it('tells a listener of a separate step once, after it', async function () {
        const heard = [];
        history.on_change(() => heard.push(object.doc.title));
        history.as_separate_step(() => object.doc.title = 'two');
        await nextTick();
        assert.deepStrictEqual(heard, ['two']);
    });
    it('tells a listener that the value became null while a step is open', async function () {
        const heard = [];
        history.on_change(() => heard.push(JSON.stringify(object.doc)));
        history.step_begin();
        object.doc = null;
        await nextTick();
        assert.deepStrictEqual(heard, ['null']);
        history.step_end();
        await nextTick();
    });
    it('asks no listener and takes no change once it is destroyed', async function () {
        history.destroy();
        history = vue_history_from_core(object, 'doc', {flush: 'post'});

        let calls = 0;
        let calls_before = null;
        history.on_change(() => calls++);
        const stop = watch(() => object.doc.title, function () {
            calls_before = calls;
            history.destroy();
        });
        object.doc.title = 'two';
        await nextTick();
        await nextTick();
        stop();
        assert.deepStrictEqual([calls, history.undo_length], [calls_before, 0]);
    });
    it('does not ask a listener that another one took off', async function () {
        const heard = [];
        const offs = [];
        history.on_change(function () {
            heard.push('first');
            offs[0]();
        });
        offs.push(history.on_change(() => heard.push('second')));
        object.doc.title = 'two';
        await nextTick();
        assert.deepStrictEqual(heard, ['first']);
    });
});
