// The key a row of a list is told apart by: its `uid`, else its `id`, a number
// or a text. Null for a plain value and undefined for a row with no key, known
// by its place alone, so that neither passes for a key
function key_from_row(row)
{
    if ((row === null) || (typeof row !== 'object')) {
        return null;
    }
    const key = row.uid ?? row.id;
    return ['number', 'string'].includes(typeof key) ? key : undefined;
}

export default key_from_row;
