// The value of a field, undefined when the object has none of its own: every
// object inherits a `constructor` and a `toString`
function field_of(object, key)
{
    return Object.prototype.hasOwnProperty.call(object, key) ? object[key] : undefined;
}

export default field_of;
