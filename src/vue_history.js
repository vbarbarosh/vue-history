import assert_step_fits from './helpers/assert_step_fits.js';
import call_finally from './helpers/call_finally.js';
import diff_arrays from './helpers/diff_arrays.js';
import diff_objects from './helpers/diff_objects.js';
import diff_rows_change from './helpers/diff_rows_change.js';
import diff_squash from './helpers/diff_squash.js';
import gesture_listen from './helpers/gesture_listen.js';
import is_diff_fitting from './helpers/is_diff_fitting.js';
import is_same_json from './helpers/is_same_json.js';
import patch from './helpers/patch.js';
import unpatch from './helpers/unpatch.js';

import {computed, effectScope, nextTick, reactive, shallowRef, toRaw, watch} from 'vue';
import {create as jsondiffpatch_create} from 'jsondiffpatch';

// With no press held, changes keep one gesture while they come less than
// this apart: a field typed, a row nudged by keys. `options.squash_timeout_ms`
// takes its place
const SQUASH_TIMEOUT_MS = 1000;

// The listeners are asked again while they go on changing the value: so many
// times at most, for one that never leaves it alone
const ANSWERS_MAX = 10;

// The uid of the last state of any history on the page
let state_uid_last = 0;

// Undo and redo of `object[prop]`, the value: plain JSON data that Vue
// watches. Every change of it becomes a step by itself.
//
// A change merges into the step before it only within one gesture of the
// user's (gesture_listen), and only when both touch the same fields: two
// drags, two clicks on a checkbox, a field typed and then a drag are steps
// of their own. With `options.squash` the same fields are enough: the drags of
// one box, one after another, are one step.
function vue_history(object, prop, options = {})
{
    // A scope of its own: the value may outlive the component that asked for
    // its history, and so does the history
    const scope = effectScope(true);
    return scope.run(() => make_history(object, prop, options));
}

function make_history(object, prop, options)
{
    // Texts are kept whole: jsondiffpatch compares long ones by letters as soon
    // as the app itself does so once, for the two share one setting
    const inst = jsondiffpatch_create({objectHash: key_from_row, textDiff: {minLength: Infinity}});
    inst.processor.pipes.diff.replace('arrays', diff_arrays);
    inst.processor.pipes.diff.replace('objects', diff_objects);
    const gesture = gesture_listen();
    const listeners = new Set();

    // A step is {uid, diff_json}: the uid of the state it leads to, and its diff
    // in JSON. The next one to undo or to redo stands last
    const state = reactive({steps_undo: [], steps_redo: [], start_uid: state_uid_next(), open_counter: 0});

    // The value as last taken, which the next change is measured from
    const prev = shallowRef(inst.clone(value_raw()));
    const saved = computed(() => json_parse(out.saved_json));
    const out = reactive({
        undo_length: computed(() => state.steps_undo.length),
        redo_length: computed(() => state.steps_redo.length),
        is_undo_disabled: computed(() => out.is_step_open || (out.undo_length === 0)),
        is_redo_disabled: computed(() => out.is_step_open || (out.redo_length === 0)),
        is_step_open: computed(() => state.open_counter > 0),
        state_uid: computed(() => (out.undo_length > 0) ? state.steps_undo[out.undo_length - 1].uid : state.start_uid),
        // The value as its last save holds it, in JSON: a save keeps the
        // text here, and so does `clear`, after a load
        saved_json: JSON.stringify(value_raw()),
        // Asked of `prev`, which is new with each change taken: while a step is
        // open, a drag, the whole value is not compared at each move. Two texts
        // may differ in nothing but the order of the keys
        has_changes_for_save: computed(() => (JSON.stringify(prev.value) !== out.saved_json) && Boolean(inst.diff(saved.value, prev.value))),
        diffs_undo: computed(() => state.steps_undo.map(v => v.diff_json)),
        diffs_redo: computed(() => state.steps_redo.map(v => v.diff_json)),
        as_one_step,
        as_separate_step,
        clear,
        destroy,
        into_every_step,
        into_last_step,
        on_change,
        redo,
        step_begin,
        step_end,
        undo,
        undo_as_one,
        value_at,
    });

    // The gesture of the last change in the last step, null once the step is
    // closed to merging, and the time of that change
    let squash_gesture_index = null;
    let squash_time = 0;

    // When the step that is open began
    let open_time = null;
    let is_capturing = false;

    // The value as the listeners left it
    let answered = null;

    // With `post`, a change that was taken before the app's own watchers have
    // answered it: {is_told}, whether Vue has told of a change since
    let unanswered = null;

    // The value an undo or a redo has replaced, while the new one is on its way:
    // with v-model it comes a tick later
    let replaced = null;

    const watch_stop = watch(() => object[prop], (options.flush === 'post') ? capture_later : capture_told, {deep: true});
    return out;

    // `fn` is called at each change, before it becomes a step, and at an undo's and
    // a redo's. What it changes in the value is a part of the same step. Returns
    // the function that stops it
    function on_change(fn) {
        const listener = {fn};
        listeners.add(listener);
        return function () {
            listeners.delete(listener);
        };
    }

    // Watches the value no more
    function destroy() {
        watch_stop();
    }

    // An undo takes back a change made in this very tick, and after such a change
    // there is nothing to redo, though Vue has not told of it yet
    function undo() {
        capture_untold();
        if (!out.is_undo_disabled) {
            step_move(state.steps_undo, state.steps_redo, unpatch);
        }
    }

    function redo() {
        capture_untold();
        if (!out.is_redo_disabled) {
            step_move(state.steps_redo, state.steps_undo, patch);
        }
    }

    // Takes back the last `steps` changes as one: a single redo brings them
    // all back, as a single undo then takes them back
    function undo_as_one(steps) {
        capture_untold();
        if (out.is_step_open || (steps < 1) || (steps > out.undo_length)) {
            return;
        }
        const next = value_at(steps);
        const uid = out.state_uid;
        const diff_json = JSON.stringify(inst.diff(next, prev.value));
        value_set(next);
        state.steps_undo.splice(-steps, steps);

        // No diff at all: the steps cancelled out
        if (diff_json) {
            state.steps_redo.push({uid, diff_json});
        }
        capture_answers();
    }

    // Empties the history: the value as it is now is where it starts, and is
    // the saved one
    function clear() {
        state.steps_undo = [];
        state.steps_redo = [];
        state.start_uid = state_uid_next();
        out.saved_json = JSON.stringify(value_raw());
        prev.value = inst.clone(value_raw());
        squash_gesture_index = null;
        answers_await();
    }

    // Opens a step: all that changes until `step_end` is in it. The calls nest; a
    // `step_end` too many does no harm
    function step_begin() {
        open_time ??= Date.now();
        state.open_counter++;
    }

    function step_end() {
        state.open_counter = Math.max(0, state.open_counter - 1);
        capture();
    }

    // All that changes until `fn` has ended is one step. `fn` may return a promise,
    // of a drag or a load: the step is open until it settles
    function as_one_step(fn) {
        step_begin();
        return call_finally(fn, step_end);
    }

    // As as_one_step, and the step stands apart: it joins no step of the user's
    // gesture before it, and no change after it joins it. For changes that are not
    // the user's, which one undo has to take back alone
    function as_separate_step(fn) {
        // What the user changed in this very tick is a step of its own
        capture();
        squash_gesture_index = null;
        return call_finally(() => as_one_step(fn), function () {
            squash_gesture_index = null;
        });
    }

    // What `fn` changes goes into the last step, and is undone with it: the length
    // of a sound, measured after it was added, belongs to the change that added it.
    // With no step there, the history starts from it; while a step is open, or in
    // `on_change`, the step to come takes it as any other change
    function into_last_step(fn) {
        if (out.is_step_open || is_capturing) {
            fn();
            return;
        }
        capture_force();

        // A step that `fn` makes is no step of its own either
        state.open_counter++;
        try {
            fn();
        }
        finally {
            state.open_counter--;
        }
        if (diff_untold()) {
            listeners_ask();
            step_amend();
        }
        open_time = null;
    }

    // What `fn(rows)` changes goes into every step and into the value, and no undo
    // or redo loses it: the address of a file, uploaded while the user worked on.
    // The history reads as if the rows had always been so. For a value that is a
    // list. The value itself comes last: when `fn` throws, nothing has changed
    function into_every_step(fn) {
        let is_misaligned = false;

        const value_next = inst.clone(prev.value);
        const steps_undo = [];
        const steps_redo = [];

        let rows = inst.clone(prev.value);
        for (let i = out.undo_length - 1; i >= 0; --i) {
            const step = state.steps_undo[i];
            const diff = diff_of(step);
            steps_undo.unshift({uid: step.uid, diff_json: diff_rows_change(inst, step.diff_json, rows, rows_change)});
            rows = unpatch(rows, diff);
        }

        rows = inst.clone(prev.value);
        for (let i = out.redo_length - 1; i >= 0; --i) {
            const step = state.steps_redo[i];
            rows = patch(rows, diff_of(step));
            steps_redo.unshift({uid: step.uid, diff_json: diff_rows_change(inst, step.diff_json, rows, rows_change)});
        }

        if (value_next) { // Null while there is no list
            rows_change(value_next);
        }
        const current = object[prop];
        if (current) {
            fn(current);
        }
        prev.value = value_next;

        // A step addresses a row by position. A different row there can
        // have the very same value, so the diff alone cannot catch a shift.
        if (is_misaligned) {
            for (const step of [...state.steps_undo, ...state.steps_redo]) {
                step.is_misaligned = true;
            }
            squash_gesture_index = null;
            return;
        }

        // A step with nothing left to change goes
        if ((steps_undo.length > 0) && !steps_undo[steps_undo.length - 1].diff_json) {
            squash_gesture_index = null;
        }
        state.steps_undo = steps_undo.filter(v => v.diff_json);
        state.steps_redo = steps_redo.filter(v => v.diff_json);

        // A row may be replaced in place. Its replacement must be the same
        // when the callback sees just that row, as it does in a saved step.
        function rows_change(list) {
            const end = list.length;
            const places = (end > 1) ? list.slice() : null;
            const before = (places && (list !== value_next)) ? inst.clone(list) : prev.value;
            fn(list);
            if (list.length !== end) {
                is_misaligned = true;
                return;
            }
            if (!places || is_misaligned) {
                return;
            }
            let original_rows;
            for (let i = 0; i < end; ++i) {
                const row = list[i];
                if (row === places[i]) {
                    continue;
                }

                // Two distinct rows can have identical fields.
                if (row && (typeof row === 'object')) {
                    original_rows ??= new Set(places);
                    if (original_rows.has(row)) {
                        is_misaligned = true;
                        return;
                    }
                }
                const single = [inst.clone(before[i])];
                fn(single);
                if ((single.length !== 1) || !is_same_json(single[0], row)) {
                    is_misaligned = true;
                    return;
                }
            }
        }
    }

    // A copy of the value as it was `steps` undos ago, 0 for now; null when
    // there are fewer steps. Nothing is undone
    function value_at(steps) {
        if (steps > out.undo_length) {
            return null;
        }
        let value = inst.clone((steps > 0) ? prev.value : value_raw());
        for (let i = 1; i <= steps; ++i) {
            value = unpatch(value, diff_of(state.steps_undo[out.undo_length - i]));
        }
        return value;
    }

    // Takes what changed since the last step, and what the listeners change in
    // answer. With nothing new they answer the last step, or an undo or a redo:
    // what they change is no step, for it is not the user's
    function capture() {
        // From a listener that ends a step of its own
        if (is_capturing) {
            return;
        }
        const is_answer = !out.is_step_open && (listeners.size > 0) && !diff_untold();
        listeners_ask();
        if (out.is_step_open) {
            return;
        }
        if (is_answer) {
            step_amend();
        }
        else {
            capture_force();
        }
        open_time = null;
    }

    // Vue tells of each change, of what the listeners changed too. Asked again of
    // the value as they left it, one that builds a list anew each time would
    // have no end
    function capture_told() {
        const is_answered = is_same_json(answered, value_raw());
        if (!is_answered || (!out.is_step_open && diff_untold())) {
            capture();
        }
    }

    // Once the app's own watchers are done, however late Vue woke them
    function capture_later() {
        if (unanswered) {
            unanswered.is_told = true;
        }
        nextTick(capture_answered);
    }

    // What the watchers changed in answer to a change already taken is a part of
    // its step
    function capture_answered() {
        // It was taken after Vue told: what answers it Vue tells next
        if (unanswered && !unanswered.is_told) {
            return;
        }
        const is_answer = (unanswered !== null) && !out.is_step_open && Boolean(diff_untold());
        unanswered = null;
        if (is_answer) {
            listeners_ask();
            step_amend();
        }
        else {
            capture_told();
        }
    }

    // A change was taken: with `post`, the watchers' answers are still to come. Vue
    // tells of a change of this very tick before `nextTick` comes; when it tells of
    // none, the change is an older one, answered already
    function answers_await() {
        if (options.flush !== 'post') {
            return;
        }
        const awaited = {is_told: false};
        unanswered = awaited;
        nextTick(function () {
            if ((unanswered === awaited) && !awaited.is_told) {
                unanswered = null;
            }
        });
    }

    // Asks the listeners until they leave the value alone: one may answer what
    // another has changed
    function listeners_ask() {
        if (listeners.size === 0) {
            return;
        }
        is_capturing = true;
        try {
            answered = inst.clone(value_raw());
            for (let i = 0; i < ANSWERS_MAX; ++i) {
                for (const {fn} of listeners) {
                    fn();
                }
                if (is_same_json(answered, value_raw())) {
                    return;
                }
                answered = inst.clone(value_raw());
            }
        }
        finally {
            is_capturing = false;
        }
    }

    // Takes what changed since the last step, and asks no listener
    function capture_force() {
        const diff = diff_untold();
        if (diff) {
            state.steps_redo = [];
            step_add(diff);
            prev.value = inst.clone(value_raw());
            answers_await();
        }
    }

    function capture_untold() {
        if (diff_untold()) {
            capture();
        }
    }

    // What changed since the last step. A replaced value that still stands there
    // is no change
    function diff_untold() {
        const is_replaced = (replaced !== null) && (replaced.value === object[prop]);
        return is_replaced ? undefined : inst.diff(prev.value, value_raw());
    }

    function step_add(diff) {
        const time = Date.now();
        if (is_squash_open(time)) {
            const last = {value: diff_of(state.steps_undo[out.undo_length - 1])};
            options.before_squash?.(last.value, diff);
            switch (diff_squash(last, {value: diff})) {
            case 'return_to_origin':
                // The gesture came back to where it began: its next change is
                // a step of its own, not a part of the step before the gesture
                step_drop();
                return;
            case 'squash':
                step_replace(last.value);
                squash_gesture_index = gesture.index;
                squash_time = time;
                return;
            }
        }
        state.steps_undo.push({uid: state_uid_next(), diff_json: JSON.stringify(diff)});
        squash_gesture_index = gesture.index;
        squash_time = time;
    }

    function step_replace(diff) {
        state.steps_undo.splice(-1, 1, {uid: state_uid_next(), diff_json: JSON.stringify(diff)});
    }

    // What changed since the last step becomes a part of it. With no step there,
    // the history starts from it
    function step_amend() {
        if (!diff_untold()) {
            return;
        }
        const step = state.steps_undo[out.undo_length - 1];
        const before = (step && !step.is_misaligned) ? value_at(1) : null;
        redo_rebase();
        prev.value = inst.clone(value_raw());
        answers_await();
        if (!step) {
            state.start_uid = state_uid_next();
            return;
        }
        if (step.is_misaligned) {
            // A listener can still update the value, but it cannot repair the step.
            step.uid = state_uid_next();
            return;
        }
        const diff = inst.diff(before, value_raw());
        if (diff) {
            step_replace(diff);
        }
        else {
            step_drop();
        }
    }

    function step_drop() {
        state.steps_undo.pop();
        squash_gesture_index = null;
    }

    // The value first, the stacks after: a step that cannot be applied throws
    // and leaves everything as it was. It is applied to a copy, which Vue 2
    // makes reactive whole: a field put back on the live value would not be
    function step_move(src, dest, apply) {
        const step = src[src.length - 1];
        const diff = diff_of(step);
        value_set(apply(inst.clone(prev.value), diff));
        src.pop();
        dest.push(step);
        capture_answers();
    }

    function value_set(next) {
        const {value} = prev;
        prev.value = inst.clone(next);
        try {
            object[prop] = next;
        }
        catch (error) {
            // A setter of the app's that refused: the value is what it was
            prev.value = value;
            throw error;
        }
        squash_gesture_index = null;
    }

    // The listeners hear of an undo or a redo at once. Not when the value is
    // still the old one: with v-model the new one comes back a tick later, and
    // the old one would be taken for a change
    function capture_answers() {
        if (!inst.diff(prev.value, value_raw())) {
            capture();
            return;
        }
        replaced = {value: object[prop]};
        nextTick(function () {
            replaced = null;
        });
    }

    // The value without the proxies Vue 3 puts around it: faster to read, and a
    // field named as a method of theirs, `hasOwnProperty`, is the app's
    function value_raw() {
        return toRaw(object[prop]);
    }

    // The steps to redo, made again over a value that `into_last_step` changed: a
    // step that takes a row away holds the row whole, as it was. One that no
    // longer fits goes, and all after it: it would take away another row
    function redo_rebase() {
        const steps = [];

        // What the next step was made over, and what it is to be made over now
        let before_was = prev.value;
        let before = inst.clone(value_raw());
        for (let i = out.redo_length - 1; i >= 0; --i) {
            const step = state.steps_redo[i];
            if (step.is_misaligned) {
                break;
            }
            const diff = diff_of(step);
            if (!is_diff_fitting(diff, before_was, before, key_from_row)) {
                break;
            }
            const after_was = patch(inst.clone(before_was), diff);
            const after = patch(inst.clone(before), diff);
            const diff_next = inst.diff(before, after);

            // No diff at all: `into_last_step` did what the step would do
            if (diff_next) {
                const uid_next = is_same_json(after, after_was) ? step.uid : state_uid_next();
                steps.unshift({uid: uid_next, diff_json: JSON.stringify(diff_next)});
            }
            before_was = after_was;
            before = after;
        }
        state.steps_redo = steps;
    }

    function is_squash_open(time) {
        if ((squash_gesture_index === null) || (out.undo_length === 0)) {
            return false;
        }
        const timeout_ms = options.squash_timeout_ms ?? (options.squash ? Infinity : SQUASH_TIMEOUT_MS);

        // A step that was open is taken as it closes: the pause before it ran until it
        // began
        const is_pause_short = ((open_time ?? time) - squash_time < timeout_ms);
        if (squash_gesture_index === gesture.index) {
            return gesture.is_pointer_down || is_pause_short;
        }
        return Boolean(options.squash) && is_pause_short;
    }
}

function diff_of(step)
{
    assert_step_fits(!step.is_misaligned);
    return JSON.parse(step.diff_json);
}

// One for each state of a history: two are equal only when it is the same state
function state_uid_next()
{
    return ++state_uid_last;
}

// Numbers and strings are row keys. Use null for a plain value and
// undefined for a row matched by place so neither can pass for a key.
function key_from_row(row)
{
    if ((row === null) || (typeof row !== 'object')) {
        return null;
    }
    const key = row.uid ?? row.id;
    return ['number', 'string'].includes(typeof key) ? key : undefined;
}

// Undefined for a text that is no JSON, which then is not the value
function json_parse(text)
{
    try {
        return JSON.parse(text);
    }
    catch {
        return undefined;
    }
}

export default vue_history;
