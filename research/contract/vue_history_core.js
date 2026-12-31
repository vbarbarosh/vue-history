import call_finally from '../../src/helpers/call_finally.js';
import diff_arrays from '../../src/helpers/diff_arrays.js';
import diff_objects from '../../src/helpers/diff_objects.js';
import diff_squash from '../../src/helpers/diff_squash.js';
import gesture_listen from '../../src/helpers/gesture_listen.js';
import json_copy from './helpers/json_copy.js';
import json_rebase from './helpers/json_rebase.js';
import json_share from './helpers/json_share.js';
import key_from_row from './helpers/key_from_row.js';

import {computed, effectScope, nextTick, reactive, toRaw, watch} from 'vue';
import {create as jsondiffpatch_create} from 'jsondiffpatch';

// With no press held, changes keep one gesture while they come less than
// this apart: a field typed, a row nudged by keys. `options.squash_timeout_ms`
// takes its place
const SQUASH_TIMEOUT_MS = 1000;

// The uid of the last state of any history on the page
let state_uid_last = 0;

// The undo and redo of `object[prop]`, the value, by its smallest contract:
// 9 functions and 4 values. What one step is, the options and the two
// versions of Vue are those of vue_history.
//
// The history is a row of states, the value at the start and after each
// step, whole. An undo puts back the state before: no value is worked out of
// a diff, so none comes out wrong, and no step can fail to fit. The states
// share all that is the same in them (json_share).
function vue_history_core(object, prop, options = {})
{
    // A scope of its own: the value may outlive the component that asked for
    // its history, and so does the history
    const scope = effectScope(true);
    return scope.run(() => make_history(object, prop, options));
}

function make_history(object, prop, options)
{
    // Diffs tell only whether two changes touch the same fields. Texts are
    // kept whole: jsondiffpatch compares long ones by letters as soon as the
    // app itself does so once, for the two share one setting
    const inst = jsondiffpatch_create({objectHash: key_from_row, textDiff: {minLength: Infinity}});
    inst.processor.pipes.diff.replace('arrays', diff_arrays);
    inst.processor.pipes.diff.replace('objects', diff_objects);
    const gesture = gesture_listen();

    // A state is {uid, value}. The one the value is in stands at `place`: the
    // ones before it are to undo, the ones after it to redo
    const states = [state_make(json_share(value_raw()))];
    let place = 0;

    // What the app sees of the states
    const seen = reactive({undo_length: 0, redo_length: 0, state_uid: states[0].uid, open_counter: 0});
    const out = reactive({
        undo_length: computed(() => seen.undo_length),
        redo_length: computed(() => seen.redo_length),
        is_step_open: computed(() => seen.open_counter > 0),
        state_uid: computed(() => seen.state_uid),
        as_one_step,
        as_separate_step,
        clear,
        destroy,
        into_every_step,
        into_last_step,
        redo,
        undo_as_one,
        value_at,
    });

    // The gesture of the last change in the last step, null once the step is
    // closed to merging; the time of that change; and the diff of the step, as
    // its changes merged, null when it is to be made from the states
    let squash_gesture_index = null;
    let squash_time = 0;
    let squash_diff = null;

    // When the step that is open began
    let open_time = null;

    // With `post`, a change that was taken before the app's own watchers have
    // answered it: {is_told}, whether Vue has told of a change since
    let unanswered = null;

    // The value an undo or a redo has replaced, while the new one is on its way:
    // with v-model it comes a tick later
    let replaced = null;

    let is_destroyed = false;

    const watch_stop = watch(() => object[prop], (options.flush === 'post') ? capture_later : capture, {deep: true});
    return out;

    // Watches the value no more: a change that waits to be taken is not taken
    function destroy() {
        is_destroyed = true;
        watch_stop();
    }

    // Takes back the last `steps` changes as one: a single redo brings them
    // all back. A change made in this very tick is taken first, and is the
    // first to go
    function undo_as_one(steps) {
        capture();
        if (out.is_step_open || !Number.isInteger(steps) || (steps < 1) || (steps > place)) {
            return;
        }
        const top = states[place];
        place_set(place - steps);

        // The states between go. With the same value here as there the steps
        // cancelled out, and nothing is left to redo of them
        const value = json_share(top.value, states[place].value);
        const redone = (value === states[place].value) ? [] : [{uid: top.uid, value}];
        states.splice(place + 1, steps, ...redone);
        states_tell();
        replaced_await();
    }

    function redo() {
        capture();
        if (out.is_step_open || (place === states.length - 1)) {
            return;
        }
        place_set(place + 1);
        states_tell();
        replaced_await();
    }

    // Empties the history: the value as it is now is where it starts
    function clear() {
        states.splice(0, states.length, state_make(json_share(value_raw(), states[place].value)));
        place = 0;
        squash_close();
        answers_await();
        states_tell();
    }

    // All that changes until `fn` has ended is one step. `fn` may return a promise,
    // of a drag or a load: the step is open until it settles. The calls nest
    function as_one_step(fn) {
        open_time ??= Date.now();
        seen.open_counter++;
        return call_finally(fn, step_close);
    }

    function step_close() {
        seen.open_counter--;
        capture();
    }

    // As as_one_step, and the step stands apart: it joins no step of the user's
    // gesture before it, and no change after it joins it. For changes that are not
    // the user's, which one undo has to take back alone. In a step that is open
    // it stands apart too: what the open step changed before it is a step, and
    // what it changes after is another
    function as_separate_step(fn) {
        separate_close();
        return call_finally(() => as_one_step(fn), separate_close);
    }

    // What changed until now is taken at once, a step around it open or not,
    // and no change to come joins it
    function separate_close() {
        capture_force();
        if (!out.is_step_open) {
            open_time = null;
        }
        squash_close();
    }

    // What `fn` changes goes into the last step, and is undone with it: the length
    // of a sound, measured after it was added, belongs to the change that added it.
    // With no step there, the history starts from it; while a step is open, the
    // step to come takes it as any other change
    function into_last_step(fn) {
        if (out.is_step_open) {
            fn();
            return;
        }
        capture_force();

        // A step that `fn` makes is no step of its own either. What `fn` changed
        // before it threw is in the last step too
        seen.open_counter++;
        try {
            fn();
        }
        finally {
            seen.open_counter--;
            step_amend();
            open_time = null;
        }
    }

    // What `fn(value)` changes goes into every state and into the value: no undo
    // or redo loses it, and the history reads as if it had always been so. `fn`
    // is called with a copy of each state, then with a copy of the value, and
    // with the value itself last: when it throws at a copy, nothing has
    // changed. A step with nothing left to change is gone
    function into_every_step(fn) {
        const kept = [];

        let place_next = 0;
        for (let i = 0, end = states.length; i < end; ++i) {
            const value = json_copy(states[i].value);
            if (value) { // Null while there is no value
                fn(value);
            }
            const prev = (i > 0) ? kept[kept.length - 1].value : states[i].value;
            const state = {uid: states[i].uid, value: json_share(value, prev)};
            if ((i === 0) || (state.value !== prev)) {
                kept.push(state);
            }
            if (i === place) {
                place_next = kept.length - 1;
            }
        }
        const current = object[prop];
        if (current) {
            fn(value_copy());
            fn(current);
        }

        // The last step is gone: the next change is a step of its own
        if (kept[place_next].uid !== states[place].uid) {
            squash_close();
        }
        squash_diff = null;
        states.splice(0, states.length, ...kept);
        place = place_next;
        states_tell();
    }

    // A copy of the value as it was `steps` undos ago, 0 for now; null when
    // there are fewer steps. Nothing is undone
    function value_at(steps) {
        if (steps > place) {
            return null;
        }
        return (steps > 0) ? json_copy(states[place - Math.floor(steps)].value) : value_copy();
    }

    // Takes what changed since the last step, unless a step is open
    function capture() {
        if (out.is_step_open) {
            return;
        }
        capture_force();
        open_time = null;
    }

    // Any change empties the states to redo
    function capture_force() {
        const untold = value_untold();
        if (untold === null) {
            return;
        }
        states.splice(place + 1);
        step_add(untold.value);
        answers_await();
        states_tell();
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
        if (is_destroyed) {
            return;
        }

        // It was taken after Vue told: what answers it Vue tells next
        if (unanswered && !unanswered.is_told) {
            return;
        }
        const is_answer = (unanswered !== null) && !out.is_step_open;
        unanswered = null;
        if (is_answer) {
            step_amend();
        }
        else {
            capture();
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

    // {value} when the value is not as the last step left it, a copy that
    // shares with the state it is in; else null. A replaced value that still
    // stands there is no change
    function value_untold() {
        if ((replaced !== null) && (replaced.value === object[prop])) {
            return null;
        }
        const value = json_share(value_raw(), states[place].value);
        return (value === states[place].value) ? null : {value};
    }

    // A new state, unless the change joins the step before it: then the state
    // of that step is the new value, and a step that came back to where it
    // began is gone
    function step_add(value) {
        const time = Date.now();
        const diff = is_squash_open(time) ? inst.diff(states[place].value, value) : null;
        if (diff) {
            const last = {value: squash_diff ?? inst.diff(states[place - 1].value, states[place].value)};
            options.before_squash?.(last.value, diff);
            switch (diff_squash(last, {value: diff})) {
            case 'return_to_origin':
                // The gesture came back to where it began: its next change is
                // a step of its own, not a part of the step before the gesture
                step_drop();
                return;
            case 'squash':
                states[place] = state_make(value);
                squash_diff = last.value;
                squash_gesture_index = gesture.index;
                squash_time = time;
                return;
            }
        }
        states.push(state_make(value));
        place++;
        squash_diff = diff;
        squash_gesture_index = gesture.index;
        squash_time = time;
    }

    // What changed since the last step becomes a part of it. With no step there,
    // the history starts from it
    function step_amend() {
        const untold = value_untold();
        if (untold === null) {
            return;
        }
        redo_rebase(states[place].value, untold.value);
        states[place] = state_make(untold.value);
        squash_diff = null;

        // Nothing is left of the step
        if ((place > 0) && is_same_value(untold.value, states[place - 1].value)) {
            step_drop();
        }
        answers_await();
        states_tell();
    }

    function step_drop() {
        states.splice(place, 1);
        place--;
        squash_close();
    }

    // The states to redo, made again over a value that `into_last_step` changed.
    // One whose step no longer fits goes, and all after it: its rows cannot be
    // told from the ones that came, went or moved. One whose step has nothing
    // left to do goes alone
    function redo_rebase(base, amended) {
        const kept = [];

        // What the next state was made from, and what it is made from now
        let was = base;
        let now = amended;
        for (let i = place + 1, end = states.length; i < end; ++i) {
            const state = states[i];
            const rebased = json_rebase(state.value, was, now);
            if (rebased === null) {
                break;
            }
            was = state.value;
            if (is_same_value(rebased.value, now)) {
                continue;
            }
            kept.push((rebased.value === state.value) ? state : state_make(rebased.value));
            now = rebased.value;
        }
        states.splice(place + 1, states.length, ...kept);
    }

    // The place first, the value after: a setter of the app's that refuses it
    // throws, and all is as it was. The value is a new copy, which Vue 2 makes
    // reactive whole
    function place_set(next) {
        const place_was = place;
        place = next;
        try {
            object[prop] = json_copy(states[place].value);
        }
        catch (error) {
            place = place_was;
            throw error;
        }
        squash_close();
    }

    // With v-model the new value comes a tick later: until then the old one,
    // still there, is no change
    function replaced_await() {
        if (is_same_value(value_raw(), states[place].value)) {
            return;
        }
        replaced = {value: object[prop]};
        nextTick(function () {
            replaced = null;
        });
    }

    function states_tell() {
        seen.undo_length = place;
        seen.redo_length = states.length - 1 - place;
        seen.state_uid = states[place].uid;
    }

    function squash_close() {
        squash_gesture_index = null;
        squash_diff = null;
    }

    function is_squash_open(time) {
        if ((squash_gesture_index === null) || (place === 0)) {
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

    // The value without the proxies Vue 3 puts around it: faster to read, and a
    // field named as a method of theirs, `hasOwnProperty`, is the app's
    function value_raw() {
        return toRaw(object[prop]);
    }

    // A copy of the value as a state would hold it: plain JSON
    function value_copy() {
        return json_copy(json_share(value_raw(), states[place].value));
    }
}

// One for each state of a history: two are equal only when it is the same state
function state_make(value)
{
    return {uid: ++state_uid_last, value};
}

// Whether `value` is the same JSON as `state_value`, the value of a state
function is_same_value(value, state_value)
{
    return json_share(value, state_value) === state_value;
}

export default vue_history_core;
