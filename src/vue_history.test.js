import assert from 'assert';
import vue_history from './vue_history.js';

import {computed, effectScope, nextTick, reactive, watch} from 'vue';
import {diff as diff_texts} from 'jsondiffpatch/with-text-diffs';

const date_now = Date.now;

let now;
let object;
let history;

// The page the user's gestures are read from, made once Vue is loaded: with a
// window there before it, Vue looks for the rest of a browser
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
});

function json_clone(value)
{
    return JSON.parse(JSON.stringify(value));
}

// `fn` run with the pointer held down: one click or one drag
function press(fn)
{
    window.dispatchEvent(new Event('pointerdown'));
    fn();
    window.dispatchEvent(new Event('pointerup'));
}

// Takes what has changed, with no wait for Vue
function step_take()
{
    history.as_one_step(() => {});
}

function change(row, key, value)
{
    row[key] = value;
    step_take();
}

describe('vue_history', function () {
    beforeEach(function () {
        object = reactive({doc: {title: 'one', rows: []}});
        history = vue_history(object, 'doc');
    });

    it('makes a step of a change by itself', async function () {
        object.doc.title = 'two';
        await nextTick();
        assert.strictEqual(history.undo_length, 1);
    });
    it('makes one step of the changes of one tick', async function () {
        object.doc.title = 'two';
        object.doc.rows.push({uid: 'a'});
        await nextTick();
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes the changes of a field named as a method of every object', async function () {
        for (const words of [{constructor: 1}, {}, {hasOwnProperty: 1}, {}, {toString: 1}]) {
            object.doc = {words};
            await nextTick();
            now += 2000;
        }
        assert.strictEqual(history.undo_length, 5);
    });
    it('knows such a field in the value as saved', async function () {
        object.doc = {hasOwnProperty: 1};
        await nextTick();
        history.saved_json = JSON.stringify({hasOwnProperty: 1});
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('makes no step of what an undo changes', async function () {
        object.doc.title = 'two';
        await nextTick();
        history.undo();
        await nextTick();
        assert.deepStrictEqual([history.undo_length, history.redo_length], [0, 1]);
    });
    it('makes no step of what a redo changes', async function () {
        object.doc.title = 'two';
        await nextTick();
        history.undo();
        await nextTick();
        history.redo();
        await nextTick();
        assert.deepStrictEqual([history.undo_length, history.redo_length], [1, 0]);
    });
    it('follows a value put in place of the old one', async function () {
        object.doc = {title: 'two', rows: []};
        await nextTick();
        history.undo();
        assert.strictEqual(object.doc.title, 'one');
    });
    it('goes on when the component that made it is gone', async function () {
        const scope = effectScope();
        scope.run(function () {
            history = vue_history(object, 'doc');
        });
        scope.stop();
        object.doc.title = 'two';
        await nextTick();
        assert.strictEqual(history.undo_length, 1);
    });
    it('makes no step once it is destroyed', async function () {
        history.destroy();
        object.doc.title = 'two';
        await nextTick();
        assert.strictEqual(history.undo_length, 0);
    });
    it('tells a watcher how many steps there are', async function () {
        const lengths = [];
        watch(() => history.undo_length, v => lengths.push(v));
        object.doc.title = 'two';
        await nextTick();
        await nextTick();
        assert.deepStrictEqual(lengths, [1]);
    });
    it('keeps its counts when a component holds it in its data', async function () {
        const data = reactive({history: null});
        data.history = history;
        const label = computed(() => `Undo (${data.history.undo_length})`);
        assert.strictEqual(label.value, 'Undo (0)');
        object.doc.title = 'two';
        await nextTick();
        assert.strictEqual(label.value, 'Undo (1)');
    });
});

describe('vue_history undo', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}, {uid: 'b', left: 0}, {uid: 'c', left: 0}, {uid: 'd', left: 0}]});
        history = vue_history(object, 'rows');
    });

    it('takes a change back', function () {
        change(object.rows[0], 'left', 10);
        history.undo();
        assert.strictEqual(object.rows[0].left, 0);
    });
    it('brings a removed row back to its place', function () {
        object.rows.splice(1, 1);
        step_take();
        history.undo();
        assert.deepStrictEqual(object.rows.map(v => v.uid), ['a', 'b', 'c', 'd']);
    });
    it('gives each row its own value back when rows moved in the same step', function () {
        const [a, b, c, d] = object.rows;
        c.left = 13;
        b.left = 7;
        object.rows = [a, d, c, b];
        step_take();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 0}, {uid: 'b', left: 0}, {uid: 'c', left: 0}, {uid: 'd', left: 0}]);
    });
    it('leaves a list that holds a value twice without a change', async function () {
        object = reactive({slots: [{}, 'none', 'none']});
        history = vue_history(object, 'slots');
        object.slots.splice(0, 1, {uid: 'a'});
        await nextTick();
        history.undo();
        await nextTick();
        assert.deepStrictEqual([history.undo_length, history.redo_length], [0, 1]);
    });
    it('takes back the first value of a field that had none', function () {
        object = reactive({doc: undefined});
        history = vue_history(object, 'doc');
        object.doc = {title: 'one'};
        step_take();
        history.undo();
        assert.strictEqual(object.doc, undefined);
    });
    it('does nothing with no step to take back', function () {
        history.undo();
        assert.strictEqual(history.redo_length, 0);
    });
    it('does nothing while a step is open', function () {
        change(object.rows[0], 'left', 10);
        history.step_begin();
        history.undo();
        assert.strictEqual(object.rows[0].left, 10);
    });
    it('takes back a change made in the same tick', function () {
        press(() => change(object.rows[0], 'left', 10));
        window.dispatchEvent(new Event('pointerdown'));
        object.rows[0].left = 20;
        history.undo();
        assert.deepStrictEqual([object.rows[0].left, history.undo_length, history.redo_length], [10, 1, 1]);
    });
    it('takes back a change of another row made in the same tick, and no other', function () {
        change(object.rows[0], 'left', 10);
        object.rows[1].left = 20;
        history.undo();
        assert.deepStrictEqual(object.rows.map(v => v.left), [10, 0, 0, 0]);
    });
    it('changes nothing when the app refuses the value', function () {
        const inner = reactive({doc: {title: 'one'}});
        let is_refused = false;
        object = {
            get doc() {
                return inner.doc;
            },
            set doc(next) {
                assert.ok(!is_refused, 'refused');
                inner.doc = next;
            },
        };
        history = vue_history(object, 'doc');
        press(() => change(object.doc, 'title', 'two'));
        is_refused = true;
        assert.throws(() => history.undo(), /refused/);
        is_refused = false;
        now += 2000;
        step_take();
        assert.deepStrictEqual([inner.doc.title, history.undo_length, history.redo_length], ['two', 1, 0]);
        history.undo();
        assert.strictEqual(inner.doc.title, 'one');
    });
    it('refuses to take a step back from a value it does not know', function () {
        change(object.rows[0], 'left', 10);
        history.into_every_step(row_add);
        assert.throws(() => history.undo(), /not as the last step left it/);
    });
    it('keeps the step it could not take back', function () {
        change(object.rows[0], 'left', 10);
        history.into_every_step(row_add);
        assert.throws(() => history.undo());
        assert.deepStrictEqual([history.undo_length, history.is_undo_disabled], [1, false]);
    });
    it('goes back step by step when the new value comes a tick later', async function () {
        make_v_model_child();
        for (const left of [10, 20]) {
            press(() => change(object.rows[0], 'left', left));
            await nextTick();
        }
        history.undo();
        await nextTick();
        history.undo();
        await nextTick();
        assert.deepStrictEqual([object.rows[0].left, history.undo_length, history.redo_length], [0, 0, 2]);
    });
    it('goes back two steps in one tick when the new value comes a tick later', async function () {
        make_v_model_child();
        for (const key of ['left', 'top']) {
            press(() => change(object.rows[0], key, 10));
            await nextTick();
        }
        history.undo();
        history.undo();
        await nextTick();
        assert.deepStrictEqual([json_clone(object.rows), history.undo_length, history.redo_length], [[{uid: 'a', left: 0, top: 0}], 0, 2]);
    });
    it('takes a change after a parent that kept the old value', async function () {
        const rows = [{uid: 'a', left: 0}];
        const props = reactive({rows});
        object = {
            get rows() {
                return props.rows;
            },
            set rows(next) {
                // The parent does not take it
            },
        };
        history = vue_history(object, 'rows');
        change(object.rows[0], 'left', 10);
        history.undo();
        await nextTick();
        change(object.rows[0], 'left', 20);
        assert.strictEqual(history.undo_length, 1);
    });
    it('names a row that is gone an AssertionError too', function () {
        change(object.rows[3], 'left', 10);
        history.into_every_step(v => v.pop());
        assert.throws(() => history.undo(), {name: 'AssertionError'});
    });
    it('takes back a change of a long text when the app compares texts by letters', function () {
        const text = 'x'.repeat(60);
        diff_texts(text, `${text}!`);
        object = reactive({doc: {text}});
        history = vue_history(object, 'doc');
        change(object.doc, 'text', `${text} more`);
        history.undo();
        assert.strictEqual(object.doc.text, text);
    });
    it('keeps a date it has nothing to do with', function () {
        const date = new Date(0);
        object = reactive({doc: {title: 'one', date}});
        history = vue_history(object, 'doc');
        change(object.doc, 'title', 'two');
        history.undo();
        assert.strictEqual(object.doc.date.getTime(), 0);
    });

    // What `into_every_step` must not do
    function row_add(rows) {
        rows.unshift({uid: 'new'});
    }

    // A component with v-model: `rows` is its prop, set by an event to the
    // parent, which hands the new value down when it renders
    function make_v_model_child() {
        const parent = reactive({rows: [{uid: 'a', left: 0, top: 0}]});
        const props = reactive({value: parent.rows});
        watch(() => parent.rows, v => props.value = v);
        object = {
            get rows() {
                return props.value;
            },
            set rows(next) {
                parent.rows = next;
            },
        };
        history = vue_history(object, 'rows');
    }
});

describe('vue_history redo', function () {
    beforeEach(function () {
        object = reactive({doc: {title: 'one', rows: [{uid: 'a'}]}});
        history = vue_history(object, 'doc');
    });

    it('does nothing while a step is open', function () {
        change(object.doc, 'title', 'two');
        history.undo();
        history.step_begin();
        history.redo();
        assert.deepStrictEqual([object.doc.title, history.is_redo_disabled], ['one', true]);
    });
    it('brings a change back', function () {
        change(object.doc, 'title', 'two');
        history.undo();
        history.redo();
        assert.strictEqual(object.doc.title, 'two');
    });
    it('brings a row put in place of a text back whole', function () {
        object = reactive({slots: ['none', 'none', 'none']});
        history = vue_history(object, 'slots');
        object.slots.splice(0, 1, {uid: 'a', left: 5});
        step_take();
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.slots), [{uid: 'a', left: 5}, 'none', 'none']);
    });
    it('brings back a change of a field named as the mark of a list', function () {
        object = reactive({rows: [{uid: 'a', _t: 'box'}]});
        history = vue_history(object, 'rows');
        change(object.rows[0], '_t', 'ball');
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', _t: 'ball'}]);
    });
    it('brings a field back so that Vue sees its next change', async function () {
        object.doc = {title: 'one', rows: [{uid: 'a', size: 5}]};
        await nextTick();
        history.undo();
        history.redo();
        await nextTick();
        object.doc.rows[0].size = 6;
        await nextTick();
        assert.strictEqual(history.undo_length, 2);
    });
    it('brings back the first value of a field that had none', function () {
        object = reactive({doc: undefined});
        history = vue_history(object, 'doc');
        object.doc = {title: 'one'};
        step_take();
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.doc), {title: 'one'});
    });
    it('does nothing after a change made in the same tick', function () {
        change(object.doc, 'title', 'two');
        history.undo();
        object.doc.title = 'three';
        history.redo();
        assert.deepStrictEqual([object.doc.title, history.redo_length], ['three', 0]);
    });
    it('does nothing with no step to bring back', function () {
        change(object.doc, 'title', 'two');
        history.redo();
        assert.strictEqual(history.undo_length, 1);
    });
});

describe('vue_history undo_as_one', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}]});
        history = vue_history(object, 'rows');
        change(object.rows[0], 'left', 10);
        object.rows.push({uid: 'b', left: 5});
        step_take();
        change(object.rows[1], 'left', 40);
    });

    it('takes the value back to before the last two changes', function () {
        history.undo_as_one(2);
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 10}]);
    });
    it('leaves the changes before them to undo', function () {
        history.undo_as_one(2);
        assert.strictEqual(history.undo_length, 1);
    });
    it('brings both changes back with a single redo', function () {
        history.undo_as_one(2);
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 10}, {uid: 'b', left: 40}]);
    });
    it('takes them back again with a single undo after the redo', function () {
        history.undo_as_one(2);
        history.redo();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 10}]);
    });
    it('counts a change made in the same tick as the last one', function () {
        object.rows[0].left = 50;
        history.undo_as_one(2);
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 10}, {uid: 'b', left: 5}]);
    });
    it('changes nothing past the undo stack', function () {
        history.undo_as_one(4);
        assert.deepStrictEqual([json_clone(object.rows), history.undo_length], [[{uid: 'a', left: 10}, {uid: 'b', left: 40}], 3]);
    });
    it('takes back one change alone', function () {
        history.undo_as_one(1);
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 10}, {uid: 'b', left: 5}]);
    });
    it('takes back all there is', function () {
        history.undo_as_one(3);
        assert.deepStrictEqual([json_clone(object.rows), history.undo_length], [[{uid: 'a', left: 0}], 0]);
    });
    it('does nothing while a step is open', function () {
        history.step_begin();
        history.undo_as_one(1);
        assert.strictEqual(object.rows[1].left, 40);
    });
    it('tells the listeners at once', function () {
        let calls = 0;
        history.on_change(() => ++calls);
        history.undo_as_one(1);
        assert.strictEqual(calls, 1);
    });
});

describe('vue_history clear', function () {
    beforeEach(function () {
        object = reactive({doc: {left: 0, top: 0}});
        history = vue_history(object, 'doc');
        change(object.doc, 'left', 1);
        change(object.doc, 'top', 1);
    });

    it('empties what there is to undo and to redo', function () {
        history.undo();
        history.clear();
        assert.deepStrictEqual([history.undo_length, history.redo_length], [0, 0]);
    });
    it('is where undo stops, within one press too', function () {
        press(function () {
            change(object.doc, 'left', 2);
            history.clear();
            change(object.doc, 'left', 3);
        });
        history.undo();
        assert.strictEqual(object.doc.left, 2);
    });
});

describe('vue_history step_begin', function () {
    it('keeps the step open until as many calls of step_end', async function () {
        object = reactive({doc: {left: 0}});
        history = vue_history(object, 'doc');
        history.step_begin();
        history.step_begin();
        object.doc.left = 1;
        history.step_end();
        await nextTick();
        assert.strictEqual(history.undo_length, 0);
        history.step_end();
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes a change after a step_end too many', function () {
        object = reactive({doc: {left: 0}});
        history = vue_history(object, 'doc');
        history.step_end();
        change(object.doc, 'left', 1);
        assert.deepStrictEqual([history.is_step_open, history.undo_length], [false, 1]);
        history.step_begin();
        assert.strictEqual(history.is_step_open, true);
    });
});

describe('vue_history value_at', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}]});
        history = vue_history(object, 'rows');
        change(object.rows[0], 'left', 10);
        object.rows.push({uid: 'b', left: 5});
        step_take();
    });

    it('gives the value now at step 0', function () {
        assert.deepStrictEqual(history.value_at(0), [{uid: 'a', left: 10}, {uid: 'b', left: 5}]);
    });
    it('gives a copy', function () {
        history.value_at(0).push({uid: 'c'});
        assert.strictEqual(object.rows.length, 2);
    });
    it('gives the value before the last change at step 1', function () {
        assert.deepStrictEqual(history.value_at(1), [{uid: 'a', left: 10}]);
    });
    it('gives the value before the last two changes at step 2', function () {
        assert.deepStrictEqual(history.value_at(2), [{uid: 'a', left: 0}]);
    });
    it('gives null past the undo stack', function () {
        assert.strictEqual(history.value_at(3), null);
    });
    it('undoes nothing', function () {
        history.value_at(2);
        assert.deepStrictEqual([object.rows.length, history.undo_length], [2, 2]);
    });
});

describe('vue_history steps', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0, top: 0, is_open: false}]});
        history = vue_history(object, 'rows');
    });

    it('merges the changes of one press into one step', function () {
        press(function () {
            change(object.rows[0], 'left', 10);
            change(object.rows[0], 'left', 20);
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('keeps one step through a press held longer than a second', function () {
        press(function () {
            change(object.rows[0], 'left', 10);
            now += 5000;
            change(object.rows[0], 'left', 20);
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges changes with no press that come less than a second apart', function () {
        change(object.rows[0], 'left', 10);
        now += 900;
        change(object.rows[0], 'left', 20);
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges the letters typed into a long text', function () {
        object = reactive({doc: {text: 'x'.repeat(200)}});
        history = vue_history(object, 'doc');
        change(object.doc, 'text', `${'x'.repeat(200)}a`);
        change(object.doc, 'text', `${'x'.repeat(200)}ab`);
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges the letters typed into a field that had no value', function () {
        object = reactive({doc: {}});
        history = vue_history(object, 'doc');
        for (const text of ['h', 'he', 'hey']) {
            object.doc = {note: text};
            step_take();
        }
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes back a word typed into a field that had no value, and the field', function () {
        object = reactive({doc: {}});
        history = vue_history(object, 'doc');
        for (const text of ['h', 'he', 'hey']) {
            object.doc = {note: text};
            step_take();
        }
        history.undo();
        assert.deepStrictEqual(json_clone(object.doc), {});
    });
    it('leaves no step of a part taken off and put back in one press', function () {
        object = reactive({doc: {border: {width: 1}}});
        history = vue_history(object, 'doc');
        press(function () {
            change(object.doc, 'border', null);
            change(object.doc, 'border', {width: 1});
        });
        assert.strictEqual(history.undo_length, 0);
    });
    it('merges the letters typed into a value that is a text', function () {
        object = reactive({title: ''});
        history = vue_history(object, 'title');
        change(object, 'title', 'h');
        change(object, 'title', 'he');
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges the moves of a point kept as a list of two numbers', function () {
        object = reactive({rows: [{uid: 'a', at: [10, 15]}]});
        history = vue_history(object, 'rows');
        press(function () {
            for (const at of [[15, 20], [20, 25], [25, 30]]) {
                change(object.rows[0], 'at', at);
            }
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges the letters typed into the key of a row', function () {
        object = reactive({rows: [{id: '', n: 1}, {id: 'b', n: 2}]});
        history = vue_history(object, 'rows');
        for (const id of ['a', 'ab', 'abc']) {
            change(object.rows[0], 'id', id);
        }
        assert.strictEqual(history.undo_length, 1);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{id: '', n: 1}, {id: 'b', n: 2}]);
    });
    it('merges the letters typed into a list of texts', function () {
        make_tags();
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes back a word typed into a list of texts', function () {
        make_tags();
        history.undo();
        assert.deepStrictEqual(json_clone(object.tags), ['a', '']);
    });
    it('brings back a word typed into a list of texts', function () {
        make_tags();
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.tags), ['a', 'hey']);
    });

    function make_tags() {
        object = reactive({tags: ['a', '']});
        history = vue_history(object, 'tags');
        for (const text of ['h', 'he', 'hey']) {
            object.tags.splice(1, 1, text);
            step_take();
        }
    }

    it('keeps the changes of two fields apart', function () {
        change(object.rows[0], 'left', 10);
        change(object.rows[0], 'top', 10);
        assert.strictEqual(history.undo_length, 2);
    });
    it('takes away the step of a press that comes back to where it began', function () {
        press(function () {
            change(object.rows[0], 'left', 10);
            change(object.rows[0], 'left', 0);
        });
        assert.strictEqual(history.undo_length, 0);
    });
    it('makes a step for each of two presses', function () {
        press(() => change(object.rows[0], 'left', 60));
        press(() => change(object.rows[0], 'left', 120));
        history.undo();
        assert.strictEqual(object.rows[0].left, 60);
    });
    it('keeps both steps of two presses that cancel out', function () {
        press(() => change(object.rows[0], 'is_open', true));
        press(() => change(object.rows[0], 'is_open', false));
        assert.strictEqual(history.undo_length, 2);
    });
    it('makes a step of its own for a change after the focus leaves', async function () {
        change(object.rows[0], 'left', 10);
        window.dispatchEvent(new Event('focusout'));
        await Promise.resolve();
        change(object.rows[0], 'left', 20);
        assert.strictEqual(history.undo_length, 2);
    });
    it('makes a step of its own for a change more than a second after the last', function () {
        change(object.rows[0], 'left', 10);
        now += 1000;
        change(object.rows[0], 'left', 20);
        assert.strictEqual(history.undo_length, 2);
    });
    it('takes the longest pause within a gesture from the options', function () {
        history = vue_history(object, 'rows', {squash_timeout_ms: 3000});
        change(object.rows[0], 'left', 10);
        now += 2900;
        change(object.rows[0], 'left', 20);
        now += 3000;
        change(object.rows[0], 'left', 30);
        assert.strictEqual(history.undo_length, 2);
    });
    it('makes a step for each of two presses whatever the timeout', function () {
        history = vue_history(object, 'rows', {squash_timeout_ms: 3000});
        press(() => change(object.rows[0], 'left', 60));
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 2);
    });
    it('makes a step of its own for the first change after an undo', function () {
        change(object.rows[0], 'left', 10);
        change(object.rows[0], 'is_open', true);
        history.undo();
        change(object.rows[0], 'left', 30);
        history.undo();
        assert.strictEqual(object.rows[0].left, 10);
    });
    it('empties the redo stack on a change after an undo', function () {
        change(object.rows[0], 'left', 10);
        change(object.rows[0], 'is_open', true);
        history.undo();
        change(object.rows[0], 'left', 30);
        assert.strictEqual(history.redo_length, 0);
    });
    it('keeps a value that only looks like the first one', function () {
        change(object.rows[0], 'left', 5);
        change(object.rows[0], 'left', '');
        assert.strictEqual(history.undo_length, 1);
    });
    it('merges the letters of a word that takes longer than a second', function () {
        for (const text of ['w', 'wo', 'wor', 'word']) {
            change(object.rows[0], 'text', text);
            now += 900;
        }
        assert.strictEqual(history.undo_length, 1);
    });
    it('makes a step of what comes after a press that took itself back', function () {
        press(() => change(object.rows[0], 'top', 1));
        press(function () {
            change(object.rows[0], 'left', 1);
            change(object.rows[0], 'left', 0);
            change(object.rows[0], 'top', 2);
        });
        assert.strictEqual(history.undo_length, 2);
    });
    it('tells rows apart by their `id` when they have no `uid`', function () {
        object = reactive({rows: [{id: 1, n: 1}, {id: 2, n: 2}]});
        history = vue_history(object, 'rows');
        press(function () {
            for (let i = 0; i < 2; ++i) {
                object.rows.push(object.rows.shift());
                step_take();
            }
        });
        assert.strictEqual(history.undo_length, 2);
    });
});

// `squash: true`: a change of the same fields merges into the step before it
// whatever the gesture
describe('vue_history squash', function () {
    let options;

    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0, top: 0, is_open: false}]});
        options = {squash: true};
        history = vue_history(object, 'rows', options);
    });

    it('merges the changes of two presses, however long the pause', function () {
        press(() => change(object.rows[0], 'left', 60));
        now += 3600000;
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes them back with one undo', function () {
        press(() => change(object.rows[0], 'left', 60));
        press(() => change(object.rows[0], 'left', 120));
        history.undo();
        assert.strictEqual(object.rows[0].left, 0);
    });
    it('keeps the changes of two fields apart', function () {
        press(() => change(object.rows[0], 'left', 60));
        press(() => change(object.rows[0], 'top', 60));
        assert.strictEqual(history.undo_length, 2);
    });
    it('leaves no step of two presses that cancel out', function () {
        press(() => change(object.rows[0], 'is_open', true));
        press(() => change(object.rows[0], 'is_open', false));
        assert.strictEqual(history.undo_length, 0);
    });
    it('makes a step of its own for the first change after an undo', function () {
        change(object.rows[0], 'left', 10);
        change(object.rows[0], 'is_open', true);
        history.undo();
        change(object.rows[0], 'left', 30);
        history.undo();
        assert.strictEqual(object.rows[0].left, 10);
    });
    it('makes a step of its own for the first change after a redo', function () {
        change(object.rows[0], 'left', 10);
        history.undo();
        history.redo();
        change(object.rows[0], 'left', 30);
        history.undo();
        assert.strictEqual(object.rows[0].left, 10);
    });
    it('joins nothing to a separate step', async function () {
        change(object.rows[0], 'left', 10);
        await history.as_separate_step(async function () {
            object.rows[0].left = 20;
        });
        change(object.rows[0], 'left', 30);
        assert.strictEqual(history.undo_length, 3);
    });
    it('makes a step of each press again once the app turns it off', function () {
        press(() => change(object.rows[0], 'left', 60));
        options.squash = false;
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 2);
    });
    it('keeps the press it is turned off in one step', function () {
        press(() => change(object.rows[0], 'left', 60));
        press(function () {
            change(object.rows[0], 'left', 120);
            options.squash = false;
            change(object.rows[0], 'left', 130);
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('joins a press that comes before the timeout', function () {
        options.squash_timeout_ms = 5000;
        press(() => change(object.rows[0], 'left', 60));
        now += 4900;
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 1);
    });
    it('makes a step of its own of a press that comes after the timeout', function () {
        options.squash_timeout_ms = 5000;
        press(() => change(object.rows[0], 'left', 60));
        now += 5000;
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 2);
    });
    it('keeps a press longer than the timeout in one step', function () {
        options.squash_timeout_ms = 5000;
        press(function () {
            change(object.rows[0], 'left', 60);
            now += 9000;
            change(object.rows[0], 'left', 120);
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('counts the pause to the start of a drag, however long the drag', function () {
        options.squash_timeout_ms = 5000;
        drag_slowly(60);
        now += 4900;
        drag_slowly(120);
        assert.strictEqual(history.undo_length, 1);
    });
    it('counts so when nothing is pressed', function () {
        options.squash_timeout_ms = 5000;
        change(object.rows[0], 'left', 60);
        now += 4000;
        history.step_begin();
        now += 9000;
        object.rows[0].left = 120;
        history.step_end();
        assert.strictEqual(history.undo_length, 1);
    });
    it('counts so when `on_change` makes a step of its own', function () {
        options.squash_timeout_ms = 5000;
        history.on_change(() => history.as_one_step(() => {}));
        drag_slowly(60);
        now += 4900;
        drag_slowly(120);
        assert.strictEqual(history.undo_length, 1);
    });
    it('counts so after a step in an `into_last_step`', function () {
        options.squash_timeout_ms = 5000;
        drag_slowly(60);
        history.into_last_step(() => history.as_one_step(() => object.rows[0].top = 1));
        now += 5000;
        press(function () {
            object.rows[0].left = 120;
            change(object.rows[0], 'top', 2);
        });
        assert.strictEqual(history.undo_length, 2);
    });
    it('makes a step of its own of a drag that starts after the timeout', function () {
        options.squash_timeout_ms = 5000;
        drag_slowly(60);
        now += 5000;
        drag_slowly(120);
        assert.strictEqual(history.undo_length, 2);
    });
    it('counts the pause to the change itself when no step was open', function () {
        options.squash_timeout_ms = 5000;
        drag_slowly(60);
        now += 5000;
        press(() => change(object.rows[0], 'left', 120));
        assert.strictEqual(history.undo_length, 2);
    });

    // Nine seconds from the press to the release, one step
    function drag_slowly(left) {
        press(function () {
            history.step_begin();
            now += 9000;
            object.rows[0].left = left;
        });
        history.step_end();
    }
});

// A row that follows another moves in one of two changes only: the app makes
// the two diffs alike, so that they merge
describe('vue_history before_squash', function () {
    function before_squash(diff_prev, diff_next) {
        if (diff_next[1] && !diff_prev[1]) {
            diff_prev[1] = json_clone(diff_next[1]);
        }
    }

    function change_both() {
        change(object.rows[0], 'size', 11);
        object.rows[1].top = 4;
        change(object.rows[0], 'size', 12);
    }

    it('lets the app merge two changes that touch different rows', function () {
        object = reactive({rows: [{uid: 'a', size: 10}, {uid: 'b', top: 0}]});
        history = vue_history(object, 'rows', {before_squash});
        change_both();
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes back both rows of a step merged so', function () {
        object = reactive({rows: [{uid: 'a', size: 10}, {uid: 'b', top: 0}]});
        history = vue_history(object, 'rows', {before_squash});
        change_both();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', size: 10}, {uid: 'b', top: 0}]);
    });
    it('is two steps without it', function () {
        object = reactive({rows: [{uid: 'a', size: 10}, {uid: 'b', top: 0}]});
        history = vue_history(object, 'rows');
        change_both();
        assert.strictEqual(history.undo_length, 2);
    });
});

// The app's own watcher answers a change with another one: a column removed
// takes its filter along
describe('vue_history flush', function () {
    beforeEach(function () {
        object = reactive({doc: {columns: ['age', 'name'], filters: ['age'], page: 3}});
    });

    function watch_columns() {
        watch(() => object.doc.columns.length, function () {
            object.doc.filters = object.doc.filters.filter(v => object.doc.columns.includes(v));
        });
    }

    function name_only() {
        return object.doc.columns = ['name'];
    }

    // As long as the watchers answer one another
    async function ticks() {
        for (let i = 0; i < 6; ++i) {
            await nextTick();
        }
    }

    it('takes what the watchers change as a part of the step when it is post', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        watch_columns();
        object.doc.columns = ['name'];
        await nextTick();
        await nextTick();
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes what a watcher of that watcher changes too', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        watch_columns();
        watch(() => object.doc.filters.length, () => object.doc.page = 1);
        object.doc.columns = ['name'];
        await nextTick();
        await nextTick();
        assert.strictEqual(history.undo_length, 1);
    });
    // Each takes the change at once, before the watchers have answered it
    const takes = {
        'an `as_one_step`': function () {
            history.as_one_step(name_only);
        },
        'an `as_one_step` with a promise': function () {
            return history.as_one_step(async () => name_only());
        },
        'an `as_one_step` that comes after it': function () {
            name_only();
            step_take();
        },
        'an `into_last_step`': async function () {
            object.doc.page = 2;
            await ticks();
            history.into_last_step(name_only);
        },
    };
    for (const name of Object.keys(takes)) {
        it(`takes what the watchers answer to ${name} as a part of the step`, async function () {
            const doc = json_clone(object.doc);
            history = vue_history(object, 'doc', {flush: 'post'});
            watch_columns();
            await takes[name]();
            await ticks();
            assert.deepStrictEqual([json_clone(object.doc.filters), history.undo_length], [[], 1]);
            history.undo();
            await ticks();
            assert.deepStrictEqual([json_clone(object.doc), history.undo_length], [doc, 0]);
        });
        it(`takes what a watcher answers to a listener, and a listener to a watcher, as a part of ${name}`, async function () {
            object = reactive({doc: {columns: ['age', 'name'], filters: ['age'], page: 3, width: 2, count: 1}});
            history = vue_history(object, 'doc', {flush: 'post'});
            history.on_change(function () {
                object.doc.width = object.doc.columns.length;
                object.doc.count = object.doc.filters.length;
            });
            watch(() => object.doc.width, () => object.doc.filters = object.doc.filters.slice(0, object.doc.width - 1));
            await takes[name]();
            await ticks();
            assert.deepStrictEqual([object.doc.filters.length, object.doc.count, history.undo_length], [0, 0, 1]);
        });
    }
    it('makes a step of a change that comes after an `as_one_step`', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        history.as_one_step(() => object.doc.page = 1);
        await ticks();
        name_only();
        await ticks();
        assert.strictEqual(history.undo_length, 2);
    });
    it('leaves a change to the step that was opened right after an `as_one_step`', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        history.as_one_step(name_only);
        history.step_begin();
        object.doc.page = 1;
        await ticks();
        history.step_end();
        history.undo();
        assert.deepStrictEqual([object.doc.columns.length, object.doc.page, history.undo_length], [1, 3, 1]);
    });
    it('makes no step of what the watchers answer to a load', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        watch_columns();
        name_only();
        history.clear();
        await ticks();
        assert.deepStrictEqual([json_clone(object.doc.filters), history.undo_length], [[], 0]);
    });
    it('makes a step of a change right after a `step_end` that is answered already', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        watch_columns();
        history.step_begin();
        object.doc.page = 1;
        await ticks();
        history.step_end();
        name_only();
        await ticks();
        history.undo();
        await ticks();
        assert.deepStrictEqual([json_clone(object.doc), history.undo_length], [{columns: ['age', 'name'], filters: ['age'], page: 1}, 1]);
    });
    it('brings the row and what went with it back with one undo', async function () {
        history = vue_history(object, 'doc', {flush: 'post'});
        watch_columns();
        object.doc.columns = ['name'];
        await nextTick();
        await nextTick();
        history.undo();
        await nextTick();
        assert.deepStrictEqual(json_clone(object.doc), {columns: ['age', 'name'], filters: ['age'], page: 3});
    });
});

describe('vue_history on_change', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}, {uid: 'b', left: 0}]});
        history = vue_history(object, 'rows');
    });

    function follow() {
        object.rows[1].left = object.rows[0].left;
    }

    it('takes what the listener changes as a part of the step', async function () {
        history.on_change(follow);
        object.rows[0].left = 10;
        await nextTick();
        assert.deepStrictEqual([object.rows[1].left, history.undo_length], [10, 1]);
    });
    it('tells the listener of an undo at once', function () {
        change(object.rows[0], 'left', 10);
        let calls = 0;
        history.on_change(() => ++calls);
        history.undo();
        assert.strictEqual(calls, 1);
    });
    it('lets a listener make its changes as one step', async function () {
        history.on_change(() => history.as_one_step(follow));
        object.rows[0].left = 10;
        await nextTick();
        assert.deepStrictEqual([object.rows[1].left, history.undo_length], [10, 1]);
    });
    it('takes what one listener changes in answer to another as a part of the step', async function () {
        history.on_change(() => object.rows[1].top = object.rows[1].left);
        history.on_change(follow);
        object.rows[0].left = 10;
        await nextTick();
        history.undo();
        assert.deepStrictEqual([json_clone(object.rows), history.undo_length], [[{uid: 'a', left: 0}, {uid: 'b', left: 0, top: 0}], 0]);
    });
    it('makes no step of what a listener changes after an undo', async function () {
        object.rows[1].left = 5;
        history.clear();
        history.on_change(follow);
        object.rows[0].top = 10;
        await nextTick();
        history.undo();
        await nextTick();
        assert.deepStrictEqual([object.rows[1].left, history.undo_length, history.redo_length], [0, 0, 1]);
    });
    it('makes no step of what a listener changes after a load', async function () {
        history.on_change(follow);
        object.rows = [{uid: 'a', left: 5}, {uid: 'b', left: 0}];
        history.clear();
        await nextTick();
        assert.deepStrictEqual([object.rows[1].left, history.undo_length], [5, 0]);
    });
    it('calls while a step is open, and as it closes', async function () {
        const seen = [];
        history.on_change(() => seen.push(history.is_step_open));
        history.step_begin();
        object.rows[0].left = 10;
        await nextTick();
        history.step_end();
        await nextTick();
        assert.deepStrictEqual(seen, [true, false]);
    });
    for (const [name, options, is_open] of [
        ['', {}, false],
        [' while a step is open', {}, true],
        [' with `flush: post`', {flush: 'post'}, false],
        [' with `flush: post` while a step is open', {flush: 'post'}, true],
    ]) {
        it(`asks a listener that builds a list anew once${name}`, async function () {
            object = reactive({doc: {picked: ['a'], title: ''}});
            history = vue_history(object, 'doc', options);
            if (is_open) {
                history.step_begin();
            }
            let calls = 0;
            history.on_change(function () {
                assert.ok(++calls < 100, 'no end');
                object.doc.picked = object.doc.picked.filter(v => v !== 'b');
            });
            object.doc.title = 'one';
            for (let i = 0; i < 5; ++i) {
                await nextTick();
            }
            assert.strictEqual(calls, 1);
        });
    }
    it('asks a listener that never leaves the value alone 10 times', async function () {
        let calls = 0;
        history.on_change(function () {
            assert.ok(++calls < 100, 'no end');
            object.rows[1].left++;
        });
        object.rows[0].left = 10;
        await nextTick();
        await nextTick();
        assert.deepStrictEqual([calls, history.undo_length], [10, 1]);
    });
    it('calls no more once it is stopped', async function () {
        const stop = history.on_change(follow);
        stop();
        object.rows[0].left = 10;
        await nextTick();
        assert.strictEqual(object.rows[1].left, 0);
    });
    it('stops one call of two for the same function', function () {
        let calls = 0;
        function count() {
            ++calls;
        }
        const stop = history.on_change(count);
        history.on_change(count);
        stop();
        change(object.rows[0], 'left', 10);
        assert.strictEqual(calls, 1);
    });
});

describe('vue_history as_one_step', function () {
    beforeEach(function () {
        object = reactive({doc: {title: 'one', rows: []}});
        history = vue_history(object, 'doc');
    });

    it('takes the changes as one step', function () {
        history.as_one_step(function () {
            object.doc.title = 'two';
            object.doc.rows.push({uid: 'a'});
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('gives what the function returns', function () {
        assert.strictEqual(history.as_one_step(() => 'done'), 'done');
    });
    it('is open until its promise settles', async function () {
        let resolve;
        const step = history.as_one_step(() => new Promise(v => resolve = v));
        assert.strictEqual(history.is_step_open, true);
        resolve();
        await step;
        assert.strictEqual(history.is_step_open, false);
    });
    it('is closed after a throw', function () {
        assert.throws(() => history.as_one_step(() => assert.fail()));
        assert.strictEqual(history.is_step_open, false);
    });
    it('is closed after a promise that is rejected', async function () {
        await assert.rejects(history.as_one_step(async () => assert.fail()));
        assert.strictEqual(history.is_step_open, false);
    });
    it('takes the changes of several ticks as one step', async function () {
        await history.as_one_step(async function () {
            object.doc.title = 'two';
            await nextTick();
            object.doc.title = 'three';
            object.doc.rows.push({uid: 'a'});
            await nextTick();
        });
        assert.strictEqual(history.undo_length, 1);
    });
    it('takes them all back with one undo', async function () {
        await history.as_one_step(async function () {
            object.doc.title = 'two';
            await nextTick();
            object.doc.rows.push({uid: 'a'});
        });
        history.undo();
        assert.deepStrictEqual(json_clone(object.doc), {title: 'one', rows: []});
    });
});

describe('vue_history as_separate_step', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0, top: 0}]});
        history = vue_history(object, 'rows');
    });

    async function move_apart(left) {
        await history.as_separate_step(async function () {
            object.rows[0].left = left;
        });
    }

    it('makes a step apart from the change of the gesture before it', async function () {
        change(object.rows[0], 'left', 30);
        await move_apart(50);
        assert.strictEqual(history.undo_length, 2);
    });
    it('leaves out a change made in the same tick before it', async function () {
        object.rows[0].top = 5;
        await move_apart(50);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 0, top: 5}]);
    });
    it('keeps the change of the gesture after it a step of its own', async function () {
        await move_apart(50);
        change(object.rows[0], 'left', 30);
        assert.strictEqual(history.undo_length, 2);
    });
    it('stands apart when its function returns no promise', function () {
        for (const left of [10, 20, 30]) {
            history.as_separate_step(() => object.rows[0].left = left);
        }
        assert.strictEqual(history.undo_length, 3);
    });
});

describe('vue_history into_last_step', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a'}]});
        history = vue_history(object, 'rows');
        object.rows.push({uid: 'file', length: 0});
        step_take();
    });

    function length_set() {
        history.into_last_step(() => object.rows[1].length = 279);
    }

    it('makes no step of its own', function () {
        length_set();
        step_take();
        assert.strictEqual(history.undo_length, 1);
    });
    it('is taken back with the last step by one undo', function () {
        length_set();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('comes back with the last step on a redo', function () {
        length_set();
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 279}]);
    });
    it('leaves the redo stack as it was', function () {
        object.rows.push({uid: 'b'});
        step_take();
        history.undo();
        length_set();
        assert.strictEqual(history.redo_length, 1);
    });
    it('is where undo stops when there is no step to join', function () {
        history.clear();
        length_set();
        object.rows.push({uid: 'b'});
        step_take();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 279}]);
    });
    it('leaves its changes to the step that is open', function () {
        history.as_one_step(function () {
            object.rows.push({uid: 'b'});
            length_set();
            object.rows.push({uid: 'c'});
        });
        assert.strictEqual(history.undo_length, 2);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 0}]);
    });
    it('joins a step that brought the first value', function () {
        object = reactive({doc: null});
        history = vue_history(object, 'doc');
        object.doc = {length: 0};
        step_take();
        history.into_last_step(() => object.doc.length = 279);
        history.undo();
        assert.strictEqual(object.doc, null);
    });
    it('stays through a redo and the undo after it', function () {
        object.rows.pop();
        step_take();
        history.undo();
        length_set();
        history.redo();
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 279}]);
    });
    it('leaves no step to redo in a list where it adds a row', function () {
        object.rows.push({uid: 'b'});
        step_take();
        object.rows.splice(0, 1);
        step_take();
        history.undo();
        history.into_last_step(() => object.rows.unshift({uid: 'sound'}));
        history.redo();
        assert.deepStrictEqual(object.rows.map(v => v.uid), ['sound', 'a', 'file', 'b']);
    });
    it('leaves no step to redo in a row that it takes away', function () {
        change(object.rows[1], 'length', 5);
        history.undo();
        history.into_last_step(() => object.rows.pop());
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('leaves the steps to redo that go elsewhere', function () {
        object = reactive({doc: {rows: [{uid: 'a', peaks: []}], title: 'one'}});
        history = vue_history(object, 'doc');
        change(object.doc, 'title', 'two');
        object.doc.rows.push({uid: 'b'});
        step_take();
        history.undo_as_one(2);
        history.into_last_step(() => object.doc.rows[0].peaks.push(1, 5, 2));
        history.redo();
        assert.deepStrictEqual(json_clone(object.doc), {rows: [{uid: 'a', peaks: [1, 5, 2]}, {uid: 'b'}], title: 'two'});
    });
    it('leaves a step to redo in the row that the step before it adds', function () {
        object.rows.push({uid: 'b', left: 0});
        step_take();
        change(object.rows[2], 'left', 50);
        history.undo();
        history.undo();
        length_set();
        history.redo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 279}, {uid: 'b', left: 50}]);
    });
    it('leaves the steps to redo before the first that no longer fits', function () {
        object = reactive({doc: {rows: [{uid: 'a'}, {uid: 'b'}], title: 'one'}});
        history = vue_history(object, 'doc');
        change(object.doc, 'title', 'two');
        object.doc.rows.pop();
        step_take();
        change(object.doc, 'title', 'three');
        history.undo();
        history.undo();
        history.undo();
        history.into_last_step(() => object.doc.rows.unshift({uid: 'c'}));
        history.redo();
        assert.deepStrictEqual([object.doc.title, history.redo_length], ['two', 0]);
    });
    it('leaves nothing to redo that it did already', function () {
        change(object.rows[1], 'length', 279);
        history.undo();
        length_set();
        assert.strictEqual(history.redo_length, 0);
    });
    it('takes the step away when it undoes it', function () {
        history.into_last_step(() => object.rows.pop());
        assert.strictEqual(history.undo_length, 0);
    });
    it('joins the change made right before it', function () {
        object.rows.push({uid: 'b'});
        history.into_last_step(() => object.rows[2].length = 5);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', length: 0}]);
    });
    it('takes what a listener changes in answer into the step, at once', function () {
        history.on_change(() => object.rows[0].total = object.rows[1]?.length ?? 0);
        length_set();
        assert.deepStrictEqual([object.rows[0].total, history.undo_length], [279, 1]);
        history.undo();
        assert.deepStrictEqual([object.rows.length, history.undo_length], [1, 0]);
    });
    it('asks no listener when it changes nothing', function () {
        let calls = 0;
        history.on_change(() => ++calls);
        history.into_last_step(() => {});
        assert.strictEqual(calls, 0);
    });
    it('takes a step made in it into the last step', function () {
        history.into_last_step(() => history.as_one_step(() => object.rows[1].length = 279));
        assert.strictEqual(history.undo_length, 1);
    });
    it('leaves its changes to the change that a listener calls it for', async function () {
        history.on_change(() => history.into_last_step(() => object.rows[1].length = object.rows.length));
        press(() => object.rows.push({uid: 'b'}));
        await nextTick();
        history.undo();
        assert.deepStrictEqual([json_clone(object.rows), history.undo_length], [[{uid: 'a'}, {uid: 'file', length: 2}], 1]);
    });
    it('changes the value while a step is open too', function () {
        history.as_one_step(length_set);
        assert.strictEqual(object.rows[1].length, 279);
    });
    it('makes no step when there is none to join', function () {
        history.clear();
        length_set();
        step_take();
        assert.strictEqual(history.undo_length, 0);
    });
    it('is in the value after each of the steps to redo', function () {
        for (const key of ['left', 'top', 'text']) {
            change(object.rows[0], key, 7);
        }
        history.undo();
        history.undo();
        length_set();
        history.redo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a', left: 7, top: 7, text: 7}, {uid: 'file', length: 279}]);
    });
});

describe('vue_history into_every_step', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a'}]});
        history = vue_history(object, 'rows');
        object.rows.push({uid: 'file', left: 0, src: ''});
        step_take();
    });

    function src_set(rows) {
        for (const row of rows) {
            if (row.uid === 'file') {
                row.src = 'a.png';
            }
        }
    }

    // Throws at a row that has no place yet
    function src_set_or_throw(rows) {
        src_set(rows);
        assert.ok(rows.every(v => v.left !== 0));
    }

    it('makes no step', function () {
        history.into_every_step(src_set);
        step_take();
        assert.strictEqual(history.undo_length, 1);
    });
    it('is not taken back by undo of a step after it', function () {
        history.into_every_step(src_set);
        change(object.rows[1], 'left', 50);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
    });
    it('is not taken back with the step that is open', function () {
        history.as_one_step(function () {
            object.rows.push({uid: 'b'});
            history.into_every_step(src_set);
        });
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
    });
    it('lets undo take away the row it changed, added by a step before', function () {
        history.into_every_step(src_set);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('is in the row a redo of its adding brings back', function () {
        history.into_every_step(src_set);
        history.undo();
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
    });
    it('takes what a listener changes in answer into the last step', async function () {
        history.on_change(() => object.rows[0].total = object.rows.filter(v => v.src).length);
        history.into_every_step(src_set);
        await nextTick();
        assert.deepStrictEqual([object.rows[0].total, history.undo_length], [1, 1]);
        history.undo();
        await nextTick();
        assert.deepStrictEqual([object.rows[0].total, history.undo_length], [0, 0]);
    });
    it('is in the row an undo of its removal brings back', function () {
        object.rows.splice(1, 1);
        step_take();
        history.into_every_step(src_set);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
    });
    it('is in the row that an undo brings back after a redo', function () {
        object.rows.pop();
        step_take();
        history.undo();
        history.into_every_step(src_set);
        history.redo();
        history.undo();
        assert.strictEqual(object.rows[1].src, 'a.png');
    });
    it('is right at each step for rows with neither `uid` nor `id`', function () {
        object = reactive({rows: ['a1', 'b1', 'c2', 'd2'].map(v => ({name: v[0], page: v[1], src: ''}))});
        history = vue_history(object, 'rows');
        for (let i = 0; i < 4; ++i) {
            object.rows.shift();
            step_take();
        }
        history.undo();
        history.undo();
        history.into_every_step(function (rows) {
            for (const row of rows) {
                row.src = `${row.name}${row.page}`;
            }
        });
        const srcs = [];
        for (const step of ['redo', 'redo', 'undo', 'undo', 'undo', 'undo']) {
            history[step]();
            srcs.push(object.rows.map(v => v.src).join(' '));
        }
        assert.deepStrictEqual(srcs, ['d2', '', 'd2', 'c2 d2', 'b1 c2 d2', 'a1 b1 c2 d2']);
    });
    it('is right at each step for a row found with `find`', function () {
        press(() => change(object.rows[1], 'left', 50));
        history.into_every_step(function (rows) {
            const row = rows.find(v => v.uid === 'file');
            if (row) {
                row.src = 'a.png';
            }
        });
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('is right at each step for a row put in place of the one before', function () {
        press(() => change(object.rows[1], 'left', 50));
        history.into_every_step(function (rows) {
            const index = rows.findIndex(v => v.uid === 'file');
            if (index !== -1) {
                rows.splice(index, 1, {...rows[index], src: 'a.png'});
            }
        });
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('is in a list that was not there at first', function () {
        object = reactive({rows: null});
        history = vue_history(object, 'rows');
        object.rows = [{uid: 'file', src: ''}];
        step_take();
        history.into_every_step(src_set);
        history.undo();
        assert.strictEqual(object.rows, null);
        history.redo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'file', src: 'a.png'}]);
    });
    it('is in a list that is not there now', function () {
        object.rows = null;
        step_take();
        history.into_every_step(src_set);
        history.undo();
        assert.strictEqual(object.rows[1].src, 'a.png');
    });
    it('leaves no step that would change nothing', function () {
        press(() => change(object.rows[1], 'src', 'mine.png'));
        history.into_every_step(src_set);
        assert.strictEqual(history.undo_length, 1);
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}]);
    });
    it('leaves no step to redo that would change nothing', function () {
        press(() => change(object.rows[1], 'src', 'mine.png'));
        history.undo();
        history.into_every_step(src_set);
        assert.strictEqual(history.redo_length, 0);
    });
    it('leaves a press it comes into one step', function () {
        press(function () {
            change(object.rows[1], 'left', 10);
            history.into_every_step(src_set);
            change(object.rows[1], 'left', 50);
        });
        history.undo();
        assert.deepStrictEqual(json_clone(object.rows), [{uid: 'a'}, {uid: 'file', left: 0, src: 'a.png'}]);
    });
    it('makes a step of what comes after it in a press whose step it emptied', function () {
        change(object.rows[1], 'left', 10);
        press(function () {
            change(object.rows[1], 'src', 'mine.png');
            history.into_every_step(src_set);
            change(object.rows[1], 'left', 50);
        });
        history.undo();
        assert.strictEqual(object.rows[1].left, 10);
    });
    it('changes nothing when `fn` throws at a row as it was', function () {
        press(() => change(object.rows[1], 'left', 50));
        assert.throws(() => history.into_every_step(src_set_or_throw));
        step_take();
        assert.deepStrictEqual([object.rows[1].src, history.undo_length], ['', 2]);
    });
    it('changes nothing when `fn` throws at the value', function () {
        history.clear();
        assert.throws(() => history.into_every_step(src_set_or_throw));
        assert.strictEqual(object.rows[1].src, '');
    });
});

describe('vue_history state_uid', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}]});
        history = vue_history(object, 'rows');
        change(object.rows[0], 'left', 10);
    });

    it('is new after a step', function () {
        const {state_uid} = history;
        press(() => change(object.rows[0], 'left', 20));
        assert.notStrictEqual(history.state_uid, state_uid);
    });
    it('is new when a change joins the last step', function () {
        const {state_uid} = history;
        change(object.rows[0], 'left', 20);
        assert.deepStrictEqual([history.undo_length, history.state_uid === state_uid], [1, false]);
    });
    it('is again what it was after an undo and a redo', function () {
        const uids = [history.state_uid];
        press(() => change(object.rows[0], 'left', 20));
        uids.push(history.state_uid);
        history.undo();
        assert.strictEqual(history.state_uid, uids[0]);
        history.redo();
        assert.strictEqual(history.state_uid, uids[1]);
    });
    it('is again what it was after a redo, though `on_change` answered the undo', function () {
        history.on_change(() => object.rows[0].total = object.rows.length);
        press(() => change(object.rows[0], 'left', 20));
        const {state_uid} = history;
        history.undo();
        history.redo();
        assert.strictEqual(history.state_uid, state_uid);
    });
    it('is again what it was after a redo of steps undone as one', function () {
        press(() => change(object.rows[0], 'left', 20));
        const {state_uid} = history;
        history.undo_as_one(2);
        history.redo();
        assert.strictEqual(history.state_uid, state_uid);
    });
    it('is again what it was once a press took itself back', function () {
        const {state_uid} = history;
        press(function () {
            change(object.rows[0], 'left', 20);
            change(object.rows[0], 'left', 10);
        });
        assert.strictEqual(history.state_uid, state_uid);
    });
    it('is another when other steps end with the same one', function () {
        press(() => change(object.rows[0], 'top', 5));
        const {state_uid} = history;
        history.undo();
        history.undo();
        press(() => change(object.rows[0], 'left', 30));
        press(() => change(object.rows[0], 'top', 5));
        assert.deepStrictEqual([history.undo_length, history.state_uid === state_uid], [2, false]);
    });
    it('is new when a change goes into the last step', function () {
        const {state_uid} = history;
        history.into_last_step(() => object.rows[0].top = 5);
        assert.notStrictEqual(history.state_uid, state_uid);
    });
    it('is new when a change goes into the start', function () {
        history.clear();
        const {state_uid} = history;
        history.into_last_step(() => object.rows[0].top = 5);
        assert.notStrictEqual(history.state_uid, state_uid);
    });
    it('is new after a redo once the last step was changed', function () {
        press(() => change(object.rows[0], 'left', 20));
        const {state_uid} = history;
        history.undo();
        history.into_last_step(() => object.rows[0].top = 5);
        history.redo();
        assert.notStrictEqual(history.state_uid, state_uid);
    });
    it('stays when a change goes into every step', function () {
        const {state_uid} = history;
        history.into_every_step(v => v[0].top = 5);
        assert.strictEqual(history.state_uid, state_uid);
        history.undo();
        history.into_every_step(v => v[0].top = 7);
        history.redo();
        assert.strictEqual(history.state_uid, state_uid);
    });
    it('is new after a load', function () {
        history.clear();
        const {state_uid} = history;
        object.rows = [{uid: 'b', left: 5}];
        history.clear();
        assert.notStrictEqual(history.state_uid, state_uid);
    });
    it('is of no other history', function () {
        assert.notStrictEqual(vue_history(object, 'rows').state_uid, vue_history(object, 'rows').state_uid);
    });
});

describe('vue_history has_changes_for_save', function () {
    beforeEach(function () {
        object = reactive({rows: [{uid: 'a', left: 0}]});
        history = vue_history(object, 'rows');
        change(object.rows[0], 'left', 10);
        history.saved_json = JSON.stringify(object.rows);
    });

    it('is false for the value as saved', function () {
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('is false for a value just taken', function () {
        assert.strictEqual(vue_history(object, 'rows').has_changes_for_save, false);
    });
    it('is false once a load clears the history', function () {
        object.rows[0].left = 20;
        history.clear();
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('is false for the value saved with its keys in another order', function () {
        history.saved_json = '[{"left":10,"uid":"a"}]';
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('is true when what was saved is no JSON', function () {
        history.saved_json = 'none yet';
        assert.strictEqual(history.has_changes_for_save, true);
    });
    it('stays false while a step is open', function () {
        history.step_begin();
        object.rows[0].left = 20;
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('is true once the step closes', function () {
        history.step_begin();
        object.rows[0].left = 20;
        history.step_end();
        assert.strictEqual(history.has_changes_for_save, true);
    });
    it('is true once an undo takes back what was saved', function () {
        history.undo();
        assert.strictEqual(history.has_changes_for_save, true);
    });
    it('is false again once a redo brings it back', function () {
        history.undo();
        history.redo();
        assert.strictEqual(history.has_changes_for_save, false);
    });
    it('is true after a change that went into every step', function () {
        history.into_every_step(v => v[0].left = 30);
        assert.strictEqual(history.has_changes_for_save, true);
    });
});
