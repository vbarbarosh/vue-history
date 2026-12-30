# Redo keeps both rows after a reorder

I start with A, B. I remove B and press Undo. B is back, and Redo
would remove it again.

Now I reverse the rows to B, A with `into_last_step`.

## Expected

The reversal adds no Undo step and clears the pending removal from Redo.
Both counts are zero. Calling `redo()` does nothing. The list stays B, A.

## Why

The removal would delete the second row. That row is now A.
