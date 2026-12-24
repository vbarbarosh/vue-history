// Two JSON values are the same whatever the order of their keys
function is_same_json(a, b)
{
    if (a === b) {
        return true;
    }
    if ((typeof a !== 'object') || (typeof b !== 'object') || (a === null) || (b === null)) {
        return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) {
        return false;
    }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) {
        return false;
    }
    return keys.every(v => (v in b) && is_same_json(a[v], b[v]));
}

export default is_same_json;
