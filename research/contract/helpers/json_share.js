import field_of from '../../../src/helpers/field_of.js';
import field_set from './field_set.js';
import is_node from './is_node.js';

// A frozen copy of `value`, plain JSON, that keeps every part of `prev` that is
// the same, and is `prev` itself when nothing differs. So a row of states that
// change a field each holds the rest once, and nothing is made anew for a part
// that did not change.
//
// As in JSON, a field that is undefined or a function is no field, and in a
// list it is null; so is a number that is none. A date and a pattern are kept,
// each as a copy. With no value at all there is none: undefined
function json_share(value, prev)
{
    return (value === undefined) ? undefined : part_share(value, prev);
}

function part_share(value, prev)
{
    if (value === prev) {
        return is_json(value) ? value : null;
    }
    if (Array.isArray(value)) {
        return list_share(value, prev);
    }
    return is_node(value) ? object_share(value, prev) : leaf_share(value, prev);
}

// The list is made at the first row that differs, with as many places as it
// has rows: one that grew row by row would keep room for half as many more
function list_share(list, prev)
{
    const end = list.length;
    const prev_list = Array.isArray(prev) ? prev : [];
    const moved = [];

    let next = null;
    for (let i = 0; i < end; ++i) {
        const row = part_share(list[i], prev_list[i]);
        if (row === prev_list[i]) {
            continue;
        }
        next ??= rows_begin(prev_list, list, end);
        next[i] = row;
        if (is_node(row)) {
            moved.push(i);
        }
    }
    if ((next === null) && (end === prev_list.length) && Array.isArray(prev)) {
        return prev;
    }
    next ??= prev_list.slice(0, end);

    // A row that only moved, or stands after one that came or went, is the
    // same row at another place: its text finds the one to share with. One row
    // changed where it stands is not looked for
    if ((moved.length > 1) || ((moved.length > 0) && (end !== prev_list.length))) {
        const prev_by_text = new Map(prev_list.filter(is_node).map(v => [JSON.stringify(v), v]));
        for (const i of moved) {
            next[i] = part_share(next[i], prev_by_text.get(JSON.stringify(next[i])) ?? next[i]);
        }
    }
    return Object.freeze(next);
}

// `end` rows, the rows of `prev_list` first: each row that differs is put at
// its place after
function rows_begin(prev_list, list, end)
{
    if (end <= prev_list.length) {
        return prev_list.slice(0, end);
    }
    return prev_list.concat(list.slice(prev_list.length, end));
}

// The object is made at the first field that differs. A field named
// `__proto__` is a field as any other
function object_share(object, prev)
{
    const prev_object = (is_node(prev) && !Array.isArray(prev)) ? prev : null;
    const keys = Object.keys(object);

    let next = null;
    let fields = 0;
    for (let i = 0, end = keys.length; i < end; ++i) {
        const value = field_read(object, keys[i]);
        if (!is_json(value)) {
            continue;
        }
        fields++;
        const prev_field = prev_object ? field_of(prev_object, keys[i]) : undefined;
        const field = part_share(value, prev_field);
        if ((next === null) && (field === prev_field)) {
            continue;
        }
        next ??= fields_pick(prev_object, keys_json(object, keys.slice(0, i)));
        field_set(next, keys[i], field);
    }
    if ((next === null) && prev_object && (fields === Object.keys(prev_object).length)) {
        return prev_object;
    }
    return Object.freeze(next ?? fields_pick(prev_object, keys_json(object, keys)));
}

// A field as the object holds it. Vue 3 answers `hasOwnProperty` of an object
// it watches with a function of its own, whatever the field holds
function field_read(object, key)
{
    const value = object[key];
    return (typeof value === 'function') ? Object.getOwnPropertyDescriptor(object, key)?.value : value;
}

// The keys whose fields JSON keeps
function keys_json(object, keys)
{
    return keys.filter(v => is_json(field_read(object, v)));
}

function fields_pick(object, keys)
{
    const out = {};
    for (const key of keys) {
        field_set(out, key, object[key]);
    }
    return out;
}

// A date and a pattern are the copy before when they read the same. A text, a
// boolean and a number that JSON can hold are themselves: the rest is null
function leaf_share(value, prev)
{
    if (value instanceof Date) {
        return ((prev instanceof Date) && (prev.getTime() === value.getTime())) ? prev : new Date(value.getTime());
    }
    if (value instanceof RegExp) {
        return ((prev instanceof RegExp) && (String(prev) === String(value))) ? prev : new RegExp(value);
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }
    return ['boolean', 'string'].includes(typeof value) ? value : null;
}

// What JSON keeps: undefined and a function are no field of an object
function is_json(value)
{
    return (value === null) || ['boolean', 'number', 'object', 'string'].includes(typeof value);
}

export default json_share;
