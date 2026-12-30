# Redo keeps both rows after a reorder

I start with A, B and an empty history. I remove B and press Undo.
B is back, and Redo would remove it again.

I reverse the rows with `into_last_step` and call `redo()`. I repeat
from the start, this time making both letters lowercase as I reverse them.

## Expected

Both times, the reversal clears the pending removal and adds no Undo step.
Calling `redo()` leaves both rows in their new order.

| After | Reverse only | Reverse and edit | Undo | Redo |
|---|---|---|---:|---:|
| Undo | A, B | A, B | 0 | 1 |
| `into_last_step` | B, A | b, a | 0 | 0 |
| Call `redo()` | B, A | b, a | 0 | 0 |

## Why

The removal targets the second row. After the swap it would delete
`A` in the first run and `a` in the second.
