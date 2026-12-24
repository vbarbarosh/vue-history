// Merges the diff of a change into the diff of the step before it, in place.
//
// The two merge when they touch the very same fields, each going from one
// value to another ([old, new]). A row or a field added, removed or moved is
// never merged; a text swapped for another in a list of texts is. Returns
// 'squash'; 'return_to_origin' when the change took the step back; false when
// they do not merge, `diff_prev` then being half merged.
//
// Diffs: https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md
function diff_squash(diff_prev, diff_next, ctx = {return_to_origin: true})
{
    if (Array.isArray(diff_prev) && Array.isArray(diff_next)) {
        if ((diff_prev.length !== 2) || (diff_next.length !== 2)) {
            return false;
        }
        diff_prev[1] = diff_next[1];
        if (diff_prev[0] !== diff_prev[1]) {
            ctx.return_to_origin = false;
        }
        return true;
    }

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
        if (!diff_squash(diff_prev[key], diff_next[key], ctx)) {
            return false;
        }
    }

    return ctx.return_to_origin ? 'return_to_origin' : 'squash';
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
