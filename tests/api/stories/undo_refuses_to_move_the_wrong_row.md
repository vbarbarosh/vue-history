# Undo refuses to move the wrong row

I start with row A and change its `left` from 0 to 10.
I mistakenly use `into_every_step` to insert B before A. B also has
`left` set to 10. I press Undo.

## Expected

Undo throws an `AssertionError`. Both rows stay at 10 and the move
remains on the Undo stack.

| After | Rows in order | Undo | Redo |
|---|---|---:|---:|
| Move A | A = 10 | 1 | 0 |
| Insert B | B = 10, A = 10 | 1 | 0 |
| Call `undo()` | B = 10, A = 10 | 1 | 0 |

## Why

The move belongs to A. B now has the same position in the list and the
same `left` value that A had. Use an ordinary step to insert a row.
