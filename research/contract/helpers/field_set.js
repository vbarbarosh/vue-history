// Sets a field of the object's own, whatever its name: one named `__proto__`
// would else change what the object inherits
function field_set(object, key, value)
{
    if (key === '__proto__') {
        Object.defineProperty(object, key, {value, enumerable: true, configurable: true, writable: true});
        return;
    }
    object[key] = value;
}

export default field_set;
