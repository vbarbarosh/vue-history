# Redo leaves the replacement row unchanged

I start with one row, `{uid: '$$index:0', left: 0}`. I set `left` to 10
and press Undo.

I replace the row with `{left: 3}` inside `into_last_step`, then call `redo()`.

## Expected

Replacing the row clears the pending move to 10 and adds no Undo step.
Calling `redo()` does nothing. The new row’s `left` stays at 3.

| After | Row | `left` | Undo | Redo |
|---|---|---:|---:|---:|
| Undo | Original | 0 | 0 | 1 |
| Replace the row | New | 3 | 0 | 0 |
| Call `redo()` | New | 3 | 0 | 0 |

## Why

The edit belongs to the original row. Its key looks like a position in the
list, but the new row has no key.
