import call_finally from '../../src/helpers/call_finally.js';
import is_same_json from '../../src/helpers/is_same_json.js';
import vue_history_core from './vue_history_core.js';

import {computed, effectScope, reactive, toRaw, watch} from 'vue';

// The listeners are asked again while they go on changing the value: so many
// times at most, for one that never leaves it alone
const ANSWERS_MAX = 10;

// vue_history as apps call it, over the history by the contract: its 13 names
// as they are, and 8 more, each written here from those 13, from Vue and from
// the value alone. `diffs_undo` and `diffs_redo` are not here: that history
// holds no diff.
//
// Two of the 8 are not the same as in vue_history: `step_end` closes its step
// a tick later, and `on_change` hears of a change when Vue tells of it, not
// when a function of the history takes it.
function vue_history_from_core(object, prop, options = {})
{
    const scope = effectScope(true);
    return scope.run(() => make_history(object, prop, options));
}

function make_history(object, prop, options)
{
    const listeners = new Set();

    // The value as the listeners left it, in JSON
    let answered_json = null;
    let is_asking = false;

    // The steps that `step_begin` opened, each as the function that closes it
    const ends = [];

    // The listeners' watcher is made before the history's own: what they change
    // is in the value when the history takes the change
    const listeners_stop = watch(() => object[prop], listeners_told, {deep: true});
    const core = vue_history_core(object, prop, options);

    // The saved text is the app's own, and so is the value as last taken
    const own = reactive({saved_json: JSON.stringify(value_raw()), taken_json: JSON.stringify(value_raw())});

    // Read again when the history moves, not at each change of the value: a
    // drag compares nothing
    const taken_stop = watch(() => [core.state_uid, object[prop]], taken_refresh, {flush: 'sync'});
    return reactive({
        undo_length: computed(() => core.undo_length),
        redo_length: computed(() => core.redo_length),
        is_undo_disabled: computed(() => core.is_step_open || (core.undo_length === 0)),
        is_redo_disabled: computed(() => core.is_step_open || (core.redo_length === 0)),
        is_step_open: computed(() => core.is_step_open),
        state_uid: computed(() => core.state_uid),
        saved_json: computed({
            get: () => own.saved_json,
            set: function (next) {
                own.saved_json = next;
            },
        }),
        has_changes_for_save: computed(() => (own.taken_json !== own.saved_json) && !is_same_json(json_parse(own.saved_json), json_parse(own.taken_json))),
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
        value_at: core.value_at,
    });

    function on_change(fn) {
        const listener = {fn};
        listeners.add(listener);
        return function () {
            listeners.delete(listener);
        };
    }

    function destroy() {
        listeners_stop();
        taken_stop();
        core.destroy();
    }

    function undo() {
        undo_as_one(1);
    }

    // After what the history itself did to the value, the listeners' answer
    // goes into the last step
    function undo_as_one(steps) {
        core.undo_as_one(steps);
        core.into_last_step(listeners_ask);
    }

    function redo() {
        core.redo();
        core.into_last_step(listeners_ask);
    }

    // A load makes the value as it is the saved one
    function clear() {
        core.clear();
        core.into_last_step(listeners_ask);
        own.saved_json = JSON.stringify(value_raw());
        taken_refresh();
    }

    // As a step closes the listeners are asked once more, the step still open
    function as_one_step(fn) {
        return core.as_one_step(() => call_finally(fn, listeners_ask));
    }

    function as_separate_step(fn) {
        return core.as_separate_step(() => call_finally(fn, listeners_ask));
    }

    function into_last_step(fn) {
        if (is_asking) {
            fn();
            return;
        }
        core.into_last_step(function () {
            const before_json = JSON.stringify(value_raw());
            fn();
            if (JSON.stringify(value_raw()) !== before_json) {
                listeners_ask();
            }
        });
    }

    function into_every_step(fn) {
        try {
            core.into_every_step(fn);
            core.into_last_step(listeners_ask);
        }
        finally {
            taken_refresh();
        }
    }

    // A step that stays open until `step_end`: the promise of as_one_step ends
    // there, so the step closes a tick after it
    function step_begin() {
        as_one_step(() => new Promise(v => ends.push(v)));
    }

    function step_end() {
        ends.pop()?.();
    }

    // Vue tells of a change: the listeners answer it before the history takes it
    function listeners_told() {
        if (JSON.stringify(value_raw()) !== answered_json) {
            listeners_ask();
        }
    }

    // Asks the listeners until they leave the value alone: one may answer what
    // another has changed
    function listeners_ask() {
        if (is_asking || (listeners.size === 0)) {
            return;
        }
        is_asking = true;
        try {
            answered_json = JSON.stringify(value_raw());
            for (let i = 0; i < ANSWERS_MAX; ++i) {
                // As they are now: one that takes itself off and on again
                // is asked once
                for (const listener of [...listeners]) {
                    if (listeners.has(listener)) {
                        listener.fn();
                    }
                }
                const json = JSON.stringify(value_raw());
                if (json === answered_json) {
                    return;
                }
                answered_json = json;
            }
        }
        finally {
            is_asking = false;
        }
    }

    function taken_refresh() {
        if (!core.is_step_open) {
            own.taken_json = JSON.stringify(value_raw());
        }
    }

    function value_raw() {
        return toRaw(object[prop]);
    }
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

export default vue_history_from_core;
