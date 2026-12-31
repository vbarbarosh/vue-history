import field_set from './field_set.js';
import is_node from './is_node.js';

// A copy of a state for the app, which may change it: every list, object, date
// and pattern is made anew. A field named `__proto__` is a field as any other
function json_copy(value)
{
    if (Array.isArray(value)) {
        return value.map(v => json_copy(v));
    }
    if (value instanceof Date) {
        return new Date(value.getTime());
    }
    if (value instanceof RegExp) {
        return new RegExp(value);
    }
    if (!is_node(value)) {
        return value;
    }
    const out = {};
    for (const key of Object.keys(value)) {
        field_set(out, key, json_copy(value[key]));
    }
    return out;
}

export default json_copy;
