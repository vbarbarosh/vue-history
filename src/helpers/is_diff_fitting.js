import is_same_json from './is_same_json.js';
import patch from './patch.js';

// Whether a step made over the value `a` can be made over `b` as well: each
// object and list it goes into is there, and each such list has the same rows
// at the same places. A step knows a row by its place alone
function is_diff_fitting(diff, a, b, key_from_row)
{
    if (Array.isArray(diff)) {
        return true;
    }
    if ((typeof b !== 'object') || (b === null) || (Array.isArray(a) !== Array.isArray(b))) {
        return false;
    }
    if (diff._t !== 'a') {
        return Object.keys(diff).every(v => is_diff_fitting(diff[v], a[v], b[v], key_from_row));
    }
    if (!is_same_order(diff, a, b, key_from_row)) {
        return false;
    }

    // A row changed is at its new place in the diff: where it moved in the same
    // step, the two values still have it at the old one
    const keys_changed = Object.keys(diff).filter(v => is_diff_node(diff[v]));
    const diff_moves = Object.fromEntries(Object.entries(diff).filter(v => !is_diff_node(v[1])));
    const indexes = patch(a.map((v, i) => i), diff_moves);
    return keys_changed.every(v => is_diff_fitting(diff[v], a[indexes[v]], b[indexes[v]], key_from_row));
}

// A key alone cannot tell apart two rows with the same key, or two with
// none. A row that left one place and turned up at another has moved.
function is_same_order(diff, a, b, key_from_row)
{
    if (a.length !== b.length) {
        return false;
    }
    let moved_left = false;
    let moved_right = false;

    const by_place = Object.values(diff).every(v => (v === 'a') || (Array.isArray(v) && (v.length === 2)));
    const left = new Set();
    const arrived = new Set();
    for (let i = 0, end = a.length; i < end; ++i) {
        if (key_from_row(a[i], i) !== key_from_row(b[i], i)) {
            return false;
        }
        if (is_same_json(a[i], b[i])) {
            continue;
        }
        const before = JSON.stringify(a[i], fields_sort);
        const after = JSON.stringify(b[i], fields_sort);
        moved_right ||= left.has(after);
        moved_left ||= arrived.has(before);

        // Edits by place can share a value, as when a point goes from
        // [10, 15] to [15, 20]. A swap crosses in both directions. For
        // a removal or a change inside a row even one shift is unsafe.
        if (by_place ? (moved_left && moved_right) : (moved_left || moved_right)) {
            return false;
        }
        left.add(before);
        arrived.add(after);
    }
    return true;
}

// Two copies of a row need not have their fields in the same order
function fields_sort(key, value)
{
    if ((value === null) || (typeof value !== 'object') || Array.isArray(value)) {
        return value;
    }
    return Object.fromEntries(Object.keys(value).sort().map(v => [v, value[v]]));
}

function is_diff_node(diff)
{
    return (typeof diff === 'object') && !Array.isArray(diff);
}

export default is_diff_fitting;
