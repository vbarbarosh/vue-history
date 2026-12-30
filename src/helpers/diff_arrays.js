import is_same_json from './is_same_json.js';

// How two lists are compared, in place of jsondiffpatch's own filter: that one
// looks at each row against every other, 10 seconds for 10,000 rows turned
// round. Rows are matched by their keys here, values by themselves, and the
// longest run that keeps its order stays; what is left of the matched has moved
//
// The diff is the same: https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md
function diff_arrays(context)
{
    if (!context.leftIsArray) {
        return;
    }
    const {left, right, options} = context;
    const index_by_place = is_values_changed(left, right) ? left.map((v, i) => i) : indexes_match(left, right, options.objectHash);
    const places_kept = places_keep_order(index_by_place);
    const places_by_index = new Set(index_by_place);
    const result = {_t: 'a'};

    for (let i = 0, end = left.length; i < end; ++i) {
        if (!places_by_index.has(i)) {
            result[`_${i}`] = [left[i], 0, 0];
        }
    }
    for (let i = 0, end = right.length; i < end; ++i) {
        const index = index_by_place[i];
        if (index === null) {
            result[i] = [right[i]];
            continue;
        }
        if (!places_kept.has(i)) {
            result[`_${index}`] = ['', i, 3];
        }
        if (left[index] !== right[i]) {
            context.push(new context.constructor(left[index], right[i]), i);
        }
    }
    context.setResult((Object.keys(result).length > 1) ? result : undefined).exit();
}

// As many values as before, texts or numbers: each is compared with the one at
// its place. A point [10, 15] moved to [15, 20] has two values changed, none
// moved
function is_values_changed(left, right)
{
    return (left.length === right.length) && !left.some(is_object) && !right.some(is_object);
}

// The index in `left` of each row of `right`, null for a new one. Most rows stand
// before or after all that has changed: they need no table of keys
function indexes_match(left, right, key_from_row)
{
    const out = new Array(right.length).fill(null);
    let begin = 0;
    let end_left = left.length;
    let end_right = right.length;
    while ((begin < end_left) && (begin < end_right) && is_same_row(left, begin, right, begin, key_from_row)) {
        out[begin] = begin;
        begin++;
    }
    while ((begin < end_left) && (begin < end_right) && is_same_row(left, end_left - 1, right, end_right - 1, key_from_row)) {
        end_left--;
        end_right--;
        out[end_right] = end_left;
    }

    const indexes_by_key = new Map();
    for (let i = begin; i < end_left; ++i) {
        const key = match_key(left[i], i, key_from_row);
        const indexes = indexes_by_key.get(key);
        if (indexes) {
            indexes.push(i);
        }
        else {
            indexes_by_key.set(key, [i]);
        }
    }

    // Of rows with one key, and of equal values, the first goes with the first
    const taken_by_key = new Map();
    const indexes_taken = new Set();
    for (let i = begin; i < end_right; ++i) {
        const key = match_key(right[i], i, key_from_row);
        const taken = taken_by_key.get(key) ?? 0;
        const index = indexes_by_key.get(key)?.[taken] ?? null;
        taken_by_key.set(key, taken + 1);
        indexes_taken.add(index);
        out[i] = index;
    }

    // A row whose own key was changed, and nothing else, is the same row
    for (let i = begin, end = Math.min(end_left, end_right); i < end; ++i) {
        if ((out[i] === null) && !indexes_taken.has(i) && is_renamed(left[i], right[i], key_from_row)) {
            out[i] = i;
        }
    }
    return out;
}

function is_same_row(left, i, right, j, key_from_row)
{
    if (is_object(left[i]) && is_object(right[j])) {
        const key = key_from_row(left[i], i);
        if ((key === undefined) && (i !== j)) {
            return false;
        }
        return key === key_from_row(right[j], j);
    }
    return left[i] === right[j];
}

// A position, a row key and a text value each have their own prefix
function match_key(row, index, key_from_row)
{
    if (is_object(row)) {
        const key = key_from_row(row, index);
        return (key === undefined) ? `place ${index}` : `${typeof key} ${key}`;
    }
    return (typeof row === 'string') ? `text ${row}` : row;
}

function is_renamed(row_prev, row_next, key_from_row)
{
    if (!is_object(row_prev) || !is_object(row_next)) {
        return false;
    }
    const key_prev = key_from_row(row_prev, 0);
    const key_next = key_from_row(row_next, 0);
    if ((key_prev === undefined) || (key_next === undefined)) {
        return false;
    }
    const name = ['uid', 'id'].find(v => (row_prev[v] === key_prev) && (row_next[v] === key_next));
    return (name !== undefined) && is_same_json({...row_prev, [name]: null}, {...row_next, [name]: null});
}

// The places of the longest run of rows that keep their order: a growing run of
// indexes, found as in https://en.wikipedia.org/wiki/Longest_increasing_subsequence
function places_keep_order(index_by_place)
{
    const place_before = new Array(index_by_place.length);
    const places_last = []; // The place the best run of each length ends at
    for (let i = 0, end = index_by_place.length; i < end; ++i) {
        const index = index_by_place[i];
        if (index === null) {
            continue;
        }
        let start = 0;
        let finish = places_last.length;
        while (start < finish) {
            const middle = Math.floor((start + finish)/2);
            if (index_by_place[places_last[middle]] < index) {
                start = middle + 1;
            }
            else {
                finish = middle;
            }
        }
        place_before[i] = (start > 0) ? places_last[start - 1] : null;
        places_last[start] = i;
    }
    const out = new Set();
    let place = places_last[places_last.length - 1] ?? null;
    while (place !== null) {
        out.add(place);
        place = place_before[place];
    }
    return out;
}

function is_object(value)
{
    return (typeof value === 'object') && (value !== null);
}

diff_arrays.filterName = 'arrays';

export default diff_arrays;
