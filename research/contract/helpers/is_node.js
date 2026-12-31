// A list or an object, which a history goes into. A date and a pattern are
// values, as a text is
function is_node(value)
{
    return (value !== null) && (typeof value === 'object') && !(value instanceof Date) && !(value instanceof RegExp);
}

export default is_node;
