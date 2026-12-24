import field_of from './field_of.js';

// How two objects are compared, in place of jsondiffpatch's own filter: that one
// reads a field an object lacks from what every object inherits, so a field named
// `constructor` or `toString` is not seen when it is added, and throws when it is
// removed. It goes on with the fields that differ alone: most do not
//
// Filters: https://github.com/benjamine/jsondiffpatch/blob/master/docs/plugins.md
function diff_objects(context)
{
    if (context.leftIsArray || (context.leftType !== 'object')) {
        return;
    }
    const {left, right} = context;
    for (const key of Object.keys(left)) {
        field_push(context, key, left[key], field_of(right, key));
    }
    for (const key of Object.keys(right)) {
        if (field_of(left, key) === undefined) {
            field_push(context, key, undefined, right[key]);
        }
    }
    if (!context.children) {
        context.setResult(undefined);
    }
    context.exit();
}

function field_push(context, key, value_left, value_right)
{
    if (value_left !== value_right) {
        context.push(new context.constructor(value_left, value_right), key);
    }
}

diff_objects.filterName = 'objects';

export default diff_objects;
