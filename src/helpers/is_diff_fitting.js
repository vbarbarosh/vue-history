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
    if ((a.length !== b.length) || a.some((v, i) => key_from_row(v, i) !== key_from_row(b[i], i))) {
        return false;
    }

    // A row changed is at its new place in the diff: where it moved in the same
    // step, the two values still have it at the old one
    const keys_changed = Object.keys(diff).filter(v => is_diff_node(diff[v]));
    const diff_moves = Object.fromEntries(Object.entries(diff).filter(v => !is_diff_node(v[1])));
    const indexes = patch(a.map((v, i) => i), diff_moves);
    return keys_changed.every(v => is_diff_fitting(diff[v], a[indexes[v]], b[indexes[v]], key_from_row));
}

function is_diff_node(diff)
{
    return (typeof diff === 'object') && !Array.isArray(diff);
}

export default is_diff_fitting;
