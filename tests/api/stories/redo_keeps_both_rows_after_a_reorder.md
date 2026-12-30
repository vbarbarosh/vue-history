# Redo keeps both rows after a reorder

I start with A, B and an empty history. I remove B and press Undo.
B is back, and Redo would remove it again.

Now I reverse the rows with `into_last_step` and call `redo()`.

## Expected

| After | Rows | Undo | Redo |
|---|---|---:|---:|
| Undo | A, B | 0 | 1 |
| Reverse with `into_last_step` | B, A | 0 | 0 |
| Call `redo()` | B, A | 0 | 0 |

The reversal adds no Undo step and clears the pending removal.
Calling `redo()` does nothing.

## Why

The removal would delete the second row. That row is now A.
