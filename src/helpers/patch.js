// The value after a change: `patch(a, diff(a, b))` is b. `a` is changed in
// place.
//
// jsondiffpatch has a patch too; it loses an object whose field `_t` changed:
// `_t` marks the diff of a list, and it takes the diff of the object for one
function patch(a, diff)
{
    if (Array.isArray(diff)) {
        return patch_value(diff);
    }
    return (diff._t === 'a') ? patch_array(a, diff) : patch_object(a, diff);
}

// [new], [old, new] or [old, 0, 0], which leaves nothing
function patch_value(diff)
{
    return is_removed(diff) ? undefined : diff[diff.length - 1];
}

function patch_object(a, diff)
{
    for (const key of Object.keys(diff)) {
        if (is_removed(diff[key])) {
            delete a[key];
        }
        else {
            a[key] = patch(a[key], diff[key]);
        }
    }
    return a;
}

// The rows removed or moved leave first, from the end. Then the rows added or
// moved come in, from the start, each to its new place. The rows changed where
// they stand come last, a moved row among them: a bare index is a place in the
// new list
function patch_array(a, diff)
{
    const leaving_indexes = [];
    const coming_rows = [];
    const changes = [];

    for (const [key, delta] of Object.entries(diff)) {
        if (key === '_t') {
            continue;
        }
        if (key[0] !== '_') {
            if (is_added(delta)) {
                coming_rows.push({index: Number(key), row: delta[0]});
            }
            else {
                changes.push({index: Number(key), delta});
            }
            continue;
        }
        const index = Number(key.slice(1));
        leaving_indexes.push(index);
        if (delta[2] === 3) { // ['', index now, 3], moved
            coming_rows.push({index: delta[1], row: a[index]});
        }
    }

    leaving_indexes.sort((a, b) => b - a);
    for (const index of leaving_indexes) {
        a.splice(index, 1);
    }

    coming_rows.sort((a, b) => a.index - b.index);
    for (const {index, row} of coming_rows) {
        a.splice(index, 0, row);
    }

    for (const {index, delta} of changes) {
        a[index] = patch(a[index], delta);
    }

    return a;
}

function is_added(diff)
{
    return Array.isArray(diff) && (diff.length === 1);
}

function is_removed(diff)
{
    return Array.isArray(diff) && (diff.length === 3);
}

export default patch;
