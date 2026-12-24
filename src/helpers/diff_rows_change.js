import is_same_json from './is_same_json.js';
import unpatch from './unpatch.js';

// A step on a list as if `fn(rows)` had changed the rows before it, null when
// nothing is left of it. `rows` is the list as the step leaves it: of a row that
// stays the step holds only what changed, and with neither `uid` nor `id` that is
// how one row differs from the next at its place. So it is told anew, by the
// whole row before the step and after it
function diff_rows_change(inst, diff_json, rows, fn)
{
    const diff = JSON.parse(diff_json);
    if (Array.isArray(diff)) { // The list came in place of null, or went
        const lists = diff.filter(Array.isArray);
        for (const list of lists) {
            fn(list);
        }
    }
    else if (diff._t === 'a') {
        deltas_change(inst, diff, rows, fn);
        if (Object.keys(diff).length === 1) {
            return null;
        }
    }

    // The same step keeps its text, and a `mark` with it
    return is_same_json(diff, JSON.parse(diff_json)) ? diff_json : JSON.stringify(diff);
}

function deltas_change(inst, diff, rows, fn)
{
    for (const [key, delta] of Object.entries(diff)) {
        if ((key === '_t') || (delta[2] === 3)) { // ['', index now, 3], moved
            continue;
        }
        if (Array.isArray(delta)) { // [new], [old, new] or [old, 0, 0]
            diff[key] = (delta.length === 3) ? [row_change(delta[0], fn), 0, 0] : delta.map(v => row_change(v, fn));
            continue;
        }
        const after = inst.clone(rows[key]);
        const before = unpatch(inst.clone(after), delta);
        diff[key] = inst.diff(row_change(before, fn), row_change(after, fn));
        if (!diff[key]) {
            delete diff[key];
        }
    }
}

// Alone in its list: `fn` may look for its row with `find`, and a step holds a
// row twice, before and after. It may put another object in its place, but with
// a row more or less than before the step stays as it is, for undo to refuse it
function row_change(row, fn)
{
    const rows = [row];
    fn(rows);
    return (rows.length === 1) ? rows[0] : row;
}

export default diff_rows_change;
