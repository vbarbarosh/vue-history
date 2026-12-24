import field_of from './field_of.js';
import is_same_json from './is_same_json.js';

// The value before a change: `unpatch(b, diff(a, b))` is a. `b` is changed in
// place. The value has to be as the change left it: undo over anything else
// would take away a row that is not the one it added.
//
// jsondiffpatch has an unpatch too; it puts a change on the wrong row when rows
// moved in the same diff: https://github.com/benjamine/jsondiffpatch/issues/295
function unpatch(b, diff)
{
    if (diff === undefined) {
        return b;
    }
    if (Array.isArray(diff)) {
        return unpatch_value(b, diff);
    }
    const is_list = (diff._t === 'a');
    assert_fits(is_list ? Array.isArray(b) : ((typeof b === 'object') && (b !== null)));
    return is_list ? unpatch_array(b, diff) : unpatch_object(b, diff);
}

function unpatch_value(b, diff)
{
    switch (diff.length) {
    case 1: // [new], there was nothing before
        assert_same_json(b, diff[0]);
        return undefined;
    case 2: // [old, new]
        assert_same_json(b, diff[1]);
        return diff[0];
    default: // [old, 0, 0], there is nothing now
        assert_fits(b === undefined);
        return diff[0];
    }
}

function unpatch_object(b, diff)
{
    for (const key of Object.keys(diff)) {
        const value = unpatch(field_of(b, key), diff[key]);
        if (is_added(diff[key])) {
            delete b[key];
        }
        else {
            b[key] = value;
        }
    }
    return b;
}

// The rows changed where they stand come first, a moved row among them: the
// keys with a bare index precede the `_index` ones. Then the rows added or
// moved leave, from the end, and the rows removed or moved return, from the
// start, each to its old place
function unpatch_array(b, diff)
{
    const leaving_indexes = [];
    const returning_rows = [];

    for (const [key, delta] of Object.entries(diff)) {
        if (key === '_t') {
            continue;
        }
        if (key[0] !== '_') {
            if (is_added(delta)) {
                assert_same_json(b[key], delta[0]);
                leaving_indexes.push(Number(key));
            }
            else {
                b[key] = unpatch(b[key], delta);
            }
            continue;
        }
        const index = Number(key.slice(1));
        if (delta[2] === 3) { // ['', index now, 3], moved
            assert_fits(delta[1] < b.length);
            returning_rows.push({index, row: b[delta[1]]});
            leaving_indexes.push(delta[1]);
        }
        else { // [old, 0, 0], removed
            returning_rows.push({index, row: delta[0]});
        }
    }

    leaving_indexes.sort((a, b) => b - a);
    for (const index of leaving_indexes) {
        b.splice(index, 1);
    }

    returning_rows.sort((a, b) => a.index - b.index);
    for (const {index, row} of returning_rows) {
        b.splice(index, 0, row);
    }

    return b;
}

function is_added(diff)
{
    return Array.isArray(diff) && (diff.length === 1);
}

function assert_same_json(value, expected)
{
    assert_fits(is_same_json(json_clone(value), expected));
}

function json_clone(value)
{
    return (value === undefined) ? undefined : JSON.parse(JSON.stringify(value));
}

function assert_fits(is_fitting)
{
    if (is_fitting) {
        return;
    }
    const error = new Error('The value is not as the last step left it: a change of it was not taken into its history');
    error.name = 'AssertionError';
    throw error;
}

export default unpatch;
