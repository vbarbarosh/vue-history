import assert from 'assert';
import vue_history_core from './vue_history_core.js';

import {nextTick, reactive, watch} from 'vue';

const date_now = Date.now;

let now;
let object;
let history;

function json_clone(value)
{
    return JSON.parse(JSON.stringify(value));
}

// One drag of the box to `left`, the pointer held down
function drag(left)
{
    window.dispatchEvent(new Event('pointerdown'));
    history.as_one_step(() => object.doc.left = left);
    window.dispatchEvent(new Event('pointerup'));
}

function refuse()
{
    throw new Error('The app refuses it');
}

// What the stories do not tell: a function of the app that throws, a step
// inside a step, a history that is gone before its change was taken
describe('vue_history_core', function () {
    // The page the user's gestures are read from, made once Vue is loaded:
    // with a window there before it, Vue looks for the rest of a browser
    before(function () {
        globalThis.window ??= new EventTarget();
    });

    // The clock is held still in each test and moved by hand
    beforeEach(function () {
        now = 1000000;
        Date.now = function () {
            return now;
        };
    });
    afterEach(function () {
        Date.now = date_now;
        history.destroy();
    });

    describe('into_every_step', function () {
        function src_set(rows) {
            rows[0].src = 'a.png';
            if (rows.length > 1) {
                refuse();
            }
        }

        it('changes nothing when the function refuses the value itself', function () {
            object = reactive({rows: [{uid: 'a', src: ''}]});
            history = vue_history_core(object, 'rows');
            object.rows.push({uid: 'b', src: ''});
            assert.throws(() => history.into_every_step(src_set), /refuses/);
            assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', src: ''}, {uid: 'b', src: ''}]);
        });
        it('leaves every step as it was when the function refuses', function () {
            object = reactive({rows: [{uid: 'a', src: ''}]});
            history = vue_history_core(object, 'rows');
            object.rows.push({uid: 'b', src: ''});
            assert.throws(() => history.into_every_step(src_set), /refuses/);
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', src: ''}]);
        });
        it('takes back the change of the right row after a row was put before it', function () {
            object = reactive({rows: [{name: 'A', left: 0}]});
            history = vue_history_core(object, 'rows');
            history.as_one_step(() => object.rows[0].left = 10);
            history.into_every_step(v => v.unshift({name: 'B', left: 10}));
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.rows), [{name: 'B', left: 10}, {name: 'A', left: 0}]);
        });
        it('keeps no object that the function gave to several rows', function () {
            const size = {width: 10};
            object = reactive({rows: [{uid: 'A', size: null}]});
            history = vue_history_core(object, 'rows');
            history.as_one_step(() => object.rows.push({uid: 'B', size: null}));
            history.into_every_step(function (rows) {
                for (const row of rows) {
                    row.size = size;
                }
            });
            history.as_one_step(() => object.rows[0].size.width = 20);
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.rows), [{uid: 'A', size: {width: 10}}, {uid: 'B', size: {width: 10}}]);
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.rows), [{uid: 'A', size: {width: 10}}]);
        });
        it('leaves no step that has nothing left to change', function () {
            object = reactive({rows: ['a']});
            history = vue_history_core(object, 'rows', {squash_timeout_ms: 0});
            history.as_one_step(() => object.rows.splice(0, 1, 'b'));
            history.as_one_step(() => object.rows.splice(0, 1, 'c'));
            history.undo_as_one(1);
            history.into_every_step(v => v.splice(0, v.length, ...v.map(() => 'x')));
            assert.deepStrictEqual([history.undo_length, history.redo_length], [0, 0]);
        });
    });

    describe('undo_as_one', function () {
        it('brings back a field named `__proto__` that was taken away', function () {
            const key = '__proto__';
            object = reactive({doc: JSON.parse('{"__proto__": {"left": 1}}')});
            history = vue_history_core(object, 'doc', {squash_timeout_ms: 0});
            history.as_one_step(() => object.doc[key].left = 2);
            history.as_one_step(() => object.doc = {});
            history.undo_as_one(1);
            assert.strictEqual(JSON.stringify(object.doc), '{"__proto__":{"left":2}}');
            history.undo_as_one(1);
            assert.strictEqual(JSON.stringify(object.doc), '{"__proto__":{"left":1}}');
            assert.strictEqual({}.left, undefined);
        });
    });

    describe('before_squash', function () {
        function top_drop(diff_prev, diff_next) {
            delete diff_next[0].top;
        }

        it('takes back every field of a step, whatever the hook did to its diff', function () {
            object = reactive({rows: [{uid: 'a', left: 0, top: 0, width: 10}]});
            history = vue_history_core(object, 'rows', {before_squash: top_drop});
            window.dispatchEvent(new Event('pointerdown'));
            history.as_one_step(() => object.rows[0].left = 1);
            history.as_one_step(() => Object.assign(object.rows[0], {top: 2, width: 20}));
            window.dispatchEvent(new Event('pointerup'));
            assert.strictEqual(history.undo_length, 2);
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 1, top: 0, width: 10}]);
        });
    });

    describe('value_at', function () {
        it('reads a field named as a method of every object, in a list made by slice', function () {
            object = reactive({rows: [{uid: 'a', hasOwnProperty: 5}]});
            history = vue_history_core(object, 'rows');
            history.as_one_step(() => object.rows = object.rows.slice());
            assert.strictEqual(history.value_at(0)[0].hasOwnProperty, 5);
            assert.strictEqual(history.undo_length, 0);
        });
    });

    describe('as_separate_step', function () {
        beforeEach(function () {
            object = reactive({doc: {left: 0}});
            history = vue_history_core(object, 'doc');
        });

        it('stands apart inside a step that is open', function () {
            history.as_one_step(function () {
                object.doc.left = 10;
                history.as_separate_step(() => object.doc.left = 20);
                object.doc.left = 30;
            });
            assert.strictEqual(history.undo_length, 3);
            history.undo_as_one(1);
            assert.strictEqual(object.doc.left, 20);
            history.undo_as_one(1);
            assert.strictEqual(object.doc.left, 10);
        });
        it('is joined by no change made after the step around it closed', async function () {
            let release;
            const held = history.as_one_step(() => new Promise(v => release = v));
            history.as_separate_step(() => object.doc.left = 20);
            release();
            await held;
            object.doc.left = 30;
            await nextTick();
            assert.strictEqual(history.undo_length, 2);
            history.undo_as_one(1);
            assert.strictEqual(object.doc.left, 20);
        });
    });

    describe('into_last_step', function () {
        function top_set() {
            object.doc.top = 5;
            refuse();
        }

        it('puts into the last step what the function changed before it threw', function () {
            object = reactive({doc: {left: 0, top: 0}});
            history = vue_history_core(object, 'doc');
            history.as_one_step(() => object.doc.left = 10);
            assert.throws(() => history.into_last_step(top_set), /refuses/);
            assert.strictEqual(history.undo_length, 1);
            history.undo_as_one(1);
            assert.deepStrictEqual(json_clone(object.doc), {left: 0, top: 0});
        });
        it('measures the pause before the next drag anew when a step inside it threw', function () {
            object = reactive({doc: {left: 0}});
            history = vue_history_core(object, 'doc', {squash: true, squash_timeout_ms: 5000});
            drag(60);
            assert.throws(() => history.into_last_step(() => history.as_one_step(refuse)), /refuses/);
            now += 5000;
            drag(120);
            assert.strictEqual(history.undo_length, 2);
        });
    });

    describe('destroy', function () {
        it('takes no change that was still waiting to be taken', async function () {
            object = reactive({doc: {title: 'one'}});
            history = vue_history_core(object, 'doc', {flush: 'post'});
            const stop = watch(() => object.doc.title, () => history.destroy());
            object.doc.title = 'two';
            await nextTick();
            await nextTick();
            stop();
            assert.strictEqual(history.undo_length, 0);
        });
    });
});
