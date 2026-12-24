import is_same_json from './is_same_json.js';

// Merges the diff of a change into the diff of the step before it, in place.
//
// The two merge when they touch the very same fields. A row added, removed or
// moved is never merged; a text swapped for another in a list of texts is.
// Returns 'squash'; 'return_to_origin' when the change took the step back;
// false when they do not merge, `diff_prev` then being half merged.
//
// Diffs: https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md
function diff_squash(diff_prev, diff_next, ctx = {return_to_origin: true})
{
    if (!is_diff_node(diff_prev) || !is_diff_node(diff_next)) {
        return false;
    }

    const keys_prev = Object.keys(diff_prev).sort();
    const keys_next = Object.keys(diff_next).sort();
    if (JSON.stringify(keys_prev) !== JSON.stringify(keys_next)) {
        return false;
    }

    for (const key of keys_prev) {
        // `_t: 'a'` marks the diff of a list
        if (diff_prev[key] === 'a') {
            continue;
        }
        diff_prev[key] = diff_swap_texts(diff_prev[key]);
        diff_next[key] = diff_swap_texts(diff_next[key]);
        if (!Array.isArray(diff_prev[key]) || !Array.isArray(diff_next[key])) {
            if (!diff_squash(diff_prev[key], diff_next[key], ctx)) {
                return false;
            }
            continue;
        }
        if ((diff_prev._t === 'a') && ((diff_prev[key].length !== 2) || (diff_next[key].length !== 2))) {
            return false;
        }
        const delta = delta_squash(diff_prev[key], diff_next[key]);
        if (delta) {
            diff_prev[key] = delta;
        }
        else {
            delete diff_prev[key];
        }
        if (delta && !((delta.length === 2) && is_same_json(delta[0], delta[1]))) {
            ctx.return_to_origin = false;
        }
    }

    return ctx.return_to_origin ? 'return_to_origin' : 'squash';
}

// Two changes of one field as one: from what it had before the first, or from
// nothing, to what it has after the second, or to nothing. Null for a field that
// came and went
function delta_squash(delta_prev, delta_next)
{
    const has_old = (delta_prev.length > 1);
    if (delta_next.length === 3) { // [old, 0, 0], there is nothing now
        return has_old ? [delta_prev[0], 0, 0] : null;
    }
    const value = delta_next[delta_next.length - 1];
    return has_old ? [delta_prev[0], value] : [value];
}

// A text swapped for another in a list is one removed and one added at the same
// place: `_1: [old, 0, 0]` and `1: [new]`. Here it becomes `1: [old, new]`,
// as the change of a field is. With anything else in the diff the places may
// not be the same, and it is left as it is
function diff_swap_texts(diff)
{
    if (diff._t !== 'a') {
        return diff;
    }
    const out = {_t: 'a'};
    for (const key of Object.keys(diff)) {
        if (key === '_t') {
            continue;
        }
        const index = key.replace('_', '');
        const removed = diff[`_${index}`];
        const added = diff[index];
        if (!is_text_delta(removed, 3) || !is_text_delta(added, 1)) {
            return diff;
        }
        out[index] = [removed[0], added[0]];
    }
    return out;
}

// [new] or [old, 0, 0] of a text, a number, a boolean or null; a move is
// ['', index, 3]
function is_text_delta(delta, length)
{
    if (!Array.isArray(delta) || (delta.length !== length) || (delta[2] === 3)) {
        return false;
    }
    return (delta[0] === null) || (typeof delta[0] !== 'object');
}

function is_diff_node(diff)
{
    return (typeof diff === 'object') && !Array.isArray(diff);
}

export default diff_squash;
