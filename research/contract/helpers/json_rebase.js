import field_of from '../../../src/helpers/field_of.js';
import field_set from './field_set.js';
import is_node from './is_node.js';
import json_share from './json_share.js';
import key_from_row from './key_from_row.js';

const NO_FIT = {};

// What `next` would be, had it been made from `amended` and not from `base`:
// what changed from `base` to `next` is done again over `amended`. All three
// are copies of json_share, `next` and `amended` each made from `base`.
//
// Returns {value}, a copy that shares with `next`. Returns null when the
// change no longer fits: it goes into a part that is gone, or into a list
// whose rows cannot be told to stand where they stood. No row is guessed
function json_rebase(next, base, amended)
{
    const value = part_rebase(next, base, amended);
    return (value === NO_FIT) ? null : {value: json_share(value, next)};
}

function part_rebase(next, base, amended)
{
    if ((next === base) || (next === amended)) {
        return amended;
    }
    if (amended === base) {
        return next;
    }

    // The change put another value here, or took this one away: so it does again
    if (!is_node(next) || (kind_of(next) !== kind_of(base))) {
        return next;
    }

    // The change went into this part: it has to be there still
    if (kind_of(amended) !== kind_of(base)) {
        return NO_FIT;
    }
    return Array.isArray(next) ? list_rebase(next, base, amended) : object_rebase(next, base, amended);
}

function object_rebase(next, base, amended)
{
    const keys = new Set([...Object.keys(next), ...Object.keys(base), ...Object.keys(amended)]);
    const out = {};
    for (const key of keys) {
        const field = part_rebase(field_of(next, key), field_of(base, key), field_of(amended, key));
        if (field === NO_FIT) {
            return NO_FIT;
        }
        if (field !== undefined) {
            field_set(out, key, field);
        }
    }
    return out;
}

// The rows that `next` and `base` share at both ends stood still, and so did
// one row alone between them. Among several, a row of `next` is a row of
// `base` when it is the same copy, or has its key
function list_rebase(next, base, amended)
{
    if (!is_list_in_place(base, amended)) {
        return NO_FIT;
    }
    const head = head_shared(next, base);
    const tail = tail_shared(next, base, head);
    const base_end = base.length - tail;
    const rows = next.slice(head, next.length - tail);
    const rows_base = base.slice(head, base_end);
    const rows_amended = amended.slice(head, base_end);

    let between = rows;
    if ((rows.length === 1) && (rows_base.length === 1)) {
        between = [row_rebase(rows[0], rows_base[0], rows_amended[0])];
    }
    else if (rows_amended.some((v, i) => v !== rows_base[i])) {
        between = rows_rebase(rows, rows_base, rows_amended);
    }
    return between.includes(NO_FIT) ? NO_FIT : [...amended.slice(0, head), ...between, ...amended.slice(base_end)];
}

// Whether the rows of `amended` stand at the places of `base` for sure: one
// row changed, or each changed row has a key of its own, the same before and
// after. Two changed rows with no such key may have traded places
function is_list_in_place(base, amended)
{
    if (amended.length !== base.length) {
        return false;
    }
    const places = [];
    for (let i = 0, end = base.length; i < end; ++i) {
        if (amended[i] !== base[i]) {
            places.push(i);
        }
    }
    if (places.length < 2) {
        return true;
    }
    const keys = places.map(v => key_from_row(base[v]));
    const is_keyed = keys.every((v, i) => is_key(v) && (v === key_from_row(amended[places[i]])));
    return is_keyed && (new Set(keys).size === keys.length);
}

// `rows` of `next`, each over the row of `amended` at its place in `base`.
// A row found at no place is new, or one with no key, changed. An amended row
// that no row was found for is gone: with a new row there it may be that one,
// and with another key it is another row than the one that went
function rows_rebase(rows, base, amended)
{
    const places_by_row = new Map();
    const places_by_key = new Map();
    for (let i = 0, end = base.length; i < end; ++i) {
        const key = key_from_row(base[i]);
        if (is_node(base[i])) {
            places_by_row.set(base[i], places_by_row.has(base[i]) ? null : i);
        }
        if (is_key(key)) {
            places_by_key.set(key, places_by_key.has(key) ? null : i);
        }
    }

    const places_found = new Set();
    const out = [];
    for (const row of rows) {
        const place = places_by_row.get(row) ?? places_by_key.get(key_from_row(row));
        if ((place === null) || places_found.has(place)) {
            return [NO_FIT];
        }
        if (place === undefined) {
            out.push(row);
            continue;
        }
        places_found.add(place);
        out.push(row_rebase(row, base[place], amended[place]));
    }
    const is_row_new = (places_found.size < rows.length);
    for (let i = 0, end = base.length; i < end; ++i) {
        const is_gone = (amended[i] !== base[i]) && !places_found.has(i);
        if (is_gone && (is_row_new || (key_from_row(amended[i]) !== key_from_row(base[i])))) {
            return [NO_FIT];
        }
    }
    return out;
}

// A row with another key is another row: a change that went into the row finds
// it gone, and one that put another row there does so again
function row_rebase(next, base, amended)
{
    if ((next === base) || (amended === base)) {
        return part_rebase(next, base, amended);
    }
    if (key_from_row(amended) !== key_from_row(base)) {
        return NO_FIT;
    }
    return (key_from_row(next) === key_from_row(base)) ? part_rebase(next, base, amended) : next;
}

// How many rows two lists share at the start
function head_shared(a, b)
{
    const end = Math.min(a.length, b.length);

    let out = 0;
    while ((out < end) && (a[out] === b[out])) {
        ++out;
    }
    return out;
}

// How many rows two lists share at the end, the first `head` of each left out
function tail_shared(a, b, head)
{
    const end = Math.min(a.length, b.length) - head;

    let out = 0;
    while ((out < end) && (a[a.length - 1 - out] === b[b.length - 1 - out])) {
        ++out;
    }
    return out;
}

function is_key(key)
{
    return (key !== null) && (key !== undefined);
}

function kind_of(value)
{
    if (!is_node(value)) {
        return 'leaf';
    }
    return Array.isArray(value) ? 'list' : 'object';
}

export default json_rebase;
