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
    const listeners_by_event = {before_capture: new Set()};

    // The value as last taken, which the next change is measured from
    const prev = shallowRef(inst.clone(value_raw()));
    const saved = computed(() => json_parse(out.saved_json));
    const out = reactive({
        // The steps, each a diff in JSON, the next one to undo or to redo last
        diffs_undo: [],
        diffs_redo: [],
        disable_counter: 0,
        // The value as its last save holds it, in JSON: a save keeps the
        // text here, and so does `clear`, after a load
        saved_json: JSON.stringify(value_raw()),
        // Asked of `prev`, which is new with each change taken: a drag, which
        // holds the history off, does not compare the whole value at each move.
        // Two texts may differ in nothing but the order of the keys
        has_changes_for_save: computed(() => (JSON.stringify(prev.value) !== out.saved_json) && Boolean(inst.diff(saved.value, prev.value))),
        is_enabled: computed(() => out.disable_counter === 0),
        is_disabled: computed(() => !out.is_enabled),
        is_undo_enabled: computed(() => out.is_enabled && (out.undo_length > 0)),
        is_undo_disabled: computed(() => !out.is_undo_enabled),
        is_redo_enabled: computed(() => out.is_enabled && (out.redo_length > 0)),
        is_redo_disabled: computed(() => !out.is_redo_enabled),
        undo_length: computed(() => out.diffs_undo.length),
        redo_length: computed(() => out.diffs_redo.length),
        $destroy,
        $off,
        $on,
        amend_for,
        as_one_step,
        as_one_step_async,
        as_step_alone_async,
        capture,
        capture_force,
        clear,
        disable,
        enable,
        mark,
        redo,
        silent,
        undo,
        undo_as_one,
        value_at,
    });

    // The gesture of the last change in the last step, null once the step is
    // closed to merging, and the time of that change
    let squash_gesture_index = null;
    let squash_time = 0;

    // When the change to be taken next began, if it is held off
    let hold_time = null;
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

    // `before_capture`: a change is about to be taken. What the listener
    // changes in the value is part of that change
    function $on(event, listener) {
        listeners_by_event[event].add(listener);
    }

    function $off(event, listener) {
        listeners_by_event[event].delete(listener);
    }

    // Watches the value no more
    function $destroy() {
        watch_stop();
    }

    // An undo takes back a change made in this very tick, and after such a change
    // there is nothing to redo, though Vue has not told of it yet
    function undo() {
        capture_untold();
        if (out.is_undo_enabled) {
            step_move(out.diffs_undo, out.diffs_redo, unpatch);
        }
    }

    function redo() {
        capture_untold();
        if (out.is_redo_enabled) {
            step_move(out.diffs_redo, out.diffs_undo, patch);
        }
    }

    // Takes back the last `steps` changes as one: a single redo brings them
    // all back, as a single undo then takes them back
    function undo_as_one(steps) {
        capture_untold();
        if (out.is_disabled || (steps < 1) || (steps > out.undo_length)) {
            return;
        }
        const next = value_at(steps);
        const diff_json = JSON.stringify(inst.diff(next, prev.value));
        value_set(next);
        out.diffs_undo.splice(-steps, steps);

        // No diff at all: the steps cancelled out
        if (diff_json) {
            out.diffs_redo.push(diff_json);
        }
        capture_answers();
    }

    // Empties the history: the value as it is now is where it starts, and is
    // the saved one
    function clear() {
        out.diffs_undo = [];
        out.diffs_redo = [];
        out.saved_json = JSON.stringify(value_raw());
        prev.value = inst.clone(value_raw());
        squash_gesture_index = null;
        answers_await();
    }

    // Holds the history off until `enable`, which takes what changed meanwhile
    // as one change. The calls nest; an `enable` too many does no harm
    function disable() {
        hold_time ??= Date.now();
        out.disable_counter++;
    }

    function enable() {
        out.disable_counter = Math.max(0, out.disable_counter - 1);
        capture();
    }

    // The changes `fn` makes are taken all at once, as one change
    function as_one_step(fn) {
        disable();
        try {
            return fn();
        }
        finally {
            enable();
        }
    }

    async function as_one_step_async(fn) {
        disable();
        try {
            return await fn();
        }
        finally {
            enable();
        }
    }

    // As as_one_step_async, and the step stands alone: it joins no step of the
    // user's gesture before it, and no change after it joins it. For changes
    // that are not the user's, which one undo has to take back alone
    async function as_step_alone_async(fn) {
        // What the user changed in this very tick is a step of its own
        capture();
        squash_gesture_index = null;
        try {
            return await as_one_step_async(fn);
        }
        finally {
            squash_gesture_index = null;
        }
    }

    // The changes `fn` makes join the last step, not a step of their own: a
    // fact found about the value, as the length of a file just added, belongs
    // to the change that brought it. With no step to join, the history starts
    // from them; inside a batch, or in a listener, the step to come takes them
    // as any other
    function amend_for(fn) {
        if (out.is_disabled || is_capturing) {
            fn();
            return;
        }
        capture_force();

        // A batch that `fn` makes is no step of its own either
        out.disable_counter++;
        try {
            fn();
        }
        finally {
            out.disable_counter--;
        }
        if (diff_untold()) {
            listeners_ask();
            step_amend();
        }
        hold_time = null;
    }

    // The changes `fn(rows)` makes are no step and no part of one: a fact that
    // arrives from outside, as the address of a file uploaded in the
    // background. The history reads as if the rows had always been so: undo and
    // redo never take the change back. For a value that is a list. The value
    // itself comes last: when `fn` throws, nothing has changed
    function silent(fn) {
        const value_next = inst.clone(prev.value);
        const diffs_undo = out.diffs_undo.slice();
        const diffs_redo = out.diffs_redo.slice();

        let rows = inst.clone(prev.value);
        for (let i = diffs_undo.length - 1; i >= 0; --i) {
            const diff = JSON.parse(diffs_undo[i]);
            diffs_undo[i] = diff_rows_change(inst, diffs_undo[i], rows, fn);
            rows = unpatch(rows, diff);
        }

        rows = inst.clone(prev.value);
        for (let i = diffs_redo.length - 1; i >= 0; --i) {
            rows = patch(rows, JSON.parse(diffs_redo[i]));
            diffs_redo[i] = diff_rows_change(inst, diffs_redo[i], rows, fn);
        }

        for (const value of [value_next, object[prop]]) {
            if (value) { // Null while there is no list
                fn(value);
            }
        }

        prev.value = value_next;
        if (diffs_undo[diffs_undo.length - 1] === null) {
            squash_gesture_index = null;
        }
        out.diffs_undo = diffs_undo.filter(Boolean);
        out.diffs_redo = diffs_redo.filter(Boolean);
    }

    // Where the history ends: how many steps it has and its last one. A merge
    // rewrites the last step, so the count alone would miss it
    function mark() {
        const {diffs_undo, undo_length} = out;
        return {undo_length, last_diff: diffs_undo[undo_length - 1] ?? null};
    }

    // A copy of the value as it was `steps` undos ago, 0 for now; null when
    // there are fewer steps. Nothing is undone
    function value_at(steps) {
        if (steps > out.undo_length) {
            return null;
        }
        let value = inst.clone((steps > 0) ? prev.value : value_raw());
        for (let i = 1; i <= steps; ++i) {
            value = unpatch(value, JSON.parse(out.diffs_undo[out.undo_length - i]));
        }
        return value;
    }

    // Takes what changed since the last step, and what the listeners change in
    // answer. With nothing new they answer the last step, or an undo or a redo:
    // what they change is no step, for it is not the user's
    function capture() {
        // From a listener that ends a batch of its own
        if (is_capturing) {
            return;
        }
        const is_answer = out.is_enabled && (listeners_by_event.before_capture.size > 0) && !diff_untold();
        listeners_ask();
        if (out.is_disabled) {
            return;
        }
        if (is_answer) {
            step_amend();
        }
        else {
            capture_force();
        }
        hold_time = null;
    }

    // Vue tells of each change, of what the listeners changed too. Asked again of
    // the value as they left it, one that builds a list anew each time would
    // have no end
    function capture_told() {
        const is_answered = is_same_json(answered, value_raw());
        if (!is_answered || (out.is_enabled && diff_untold())) {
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
        const is_answer = (unanswered !== null) && out.is_enabled && Boolean(diff_untold());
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
        const listeners = listeners_by_event.before_capture;
        if (listeners.size === 0) {
            return;
        }
        is_capturing = true;
        try {
            answered = inst.clone(value_raw());
            for (let i = 0; i < ANSWERS_MAX; ++i) {
                for (const listener of listeners) {
                    listener();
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

    // Takes what changed since the last step, now, held off or not
    function capture_force() {
        const diff = diff_untold();
        if (diff) {
            out.diffs_redo = [];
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
        const diff_json = JSON.stringify(diff);
        if (is_squash_open(time)) {
            const last = {value: JSON.parse(out.diffs_undo[out.undo_length - 1])};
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
        out.diffs_undo.push(diff_json);
        squash_gesture_index = gesture.index;
        squash_time = time;
    }

    function step_replace(diff) {
        out.diffs_undo.splice(-1, 1, JSON.stringify(diff));
    }

    // What changed since the last step becomes a part of it. With no step there,
    // the history starts from it
    function step_amend() {
        if (!diff_untold()) {
            return;
        }
        const has_step = (out.undo_length > 0);
        const before = value_at(1);
        redo_rebase();
        prev.value = inst.clone(value_raw());
        answers_await();
        if (!has_step) {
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
        out.diffs_undo.pop();
        squash_gesture_index = null;
    }

    // The value first, the stacks after: a step that cannot be applied throws
    // and leaves everything as it was. It is applied to a copy, which Vue 2
    // makes reactive whole: a field put back on the live value would not be
    function step_move(src, dest, apply) {
        const diff_json = src[src.length - 1];
        value_set(apply(inst.clone(prev.value), JSON.parse(diff_json)));
        src.pop();
        dest.push(diff_json);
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

    // The steps to redo, made again over a value that `amend_for` changed: a
    // step that takes a row away holds the row whole, as it was. One that no
    // longer fits goes, and all after it: it would take away another row
    function redo_rebase() {
        const diffs = [];

        // What the next step was made over, and what it is to be made over now
        let before_was = prev.value;
        let before = inst.clone(value_raw());
        for (let i = out.redo_length - 1; i >= 0; --i) {
            const diff = JSON.parse(out.diffs_redo[i]);
            if (!is_diff_fitting(diff, before_was, before, key_from_row)) {
                break;
            }
            const after = patch(inst.clone(before), diff);
            const diff_next = inst.diff(before, after);

            // No diff at all: `amend_for` did what the step would do
            if (diff_next) {
                diffs.unshift(is_same_json(diff, diff_next) ? out.diffs_redo[i] : JSON.stringify(diff_next));
            }
            before_was = patch(inst.clone(before_was), diff);
            before = after;
        }
        out.diffs_redo = diffs;
    }

    function is_squash_open(time) {
        if ((squash_gesture_index === null) || (out.undo_length === 0)) {
            return false;
        }
        const timeout_ms = options.squash_timeout_ms ?? (options.squash ? Infinity : SQUASH_TIMEOUT_MS);

        // A batch or a drag is taken as it ends: the pause before it ran until it
        // began
        const is_pause_short = ((hold_time ?? time) - squash_time < timeout_ms);
        if (squash_gesture_index === gesture.index) {
            return gesture.is_pointer_down || is_pause_short;
        }
        return Boolean(options.squash) && is_pause_short;
    }
}

// What tells a row of a list from the others: its `uid`, else its `id`, else
// its place. Never undefined: with no key, a list that holds a value twice
// reads as changed when it is not, and an undo makes a step
function key_from_row(row, index)
{
    const key = row && (row.uid ?? row.id);
    return ['number', 'string'].includes(typeof key) ? key : `$$index:${index}`;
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
