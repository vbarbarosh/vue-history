// The diff of a step on a list, with `fn(rows)` run over the rows it holds
// whole: [new] added, [old, 0, 0] removed, [old, new] swapped. Undo checks an
// added row against the one the step holds before taking it away
function diff_items_whole_change(diff_json, fn)
{
    const diff = JSON.parse(diff_json);
    if (diff._t !== 'a') {
        return diff_json;
    }
    const rows = [];
    for (const [key, delta] of Object.entries(diff)) {
        if ((key === '_t') || !Array.isArray(delta)) {
            continue;
        }
        switch (delta.length) {
        case 1: // [new]
            rows.push(delta[0]);
            break;
        case 2: // [old, new]
            rows.push(delta[0], delta[1]);
            break;
        case 3: // [old, 0, 0]; a move is ['', index, 3] and holds no row
            if (delta[2] === 0) {
                rows.push(delta[0]);
            }
            break;
        }
    }
    if (rows.length === 0) {
        return diff_json;
    }
    fn(rows);
    return JSON.stringify(diff);
}

export default diff_items_whole_change;
