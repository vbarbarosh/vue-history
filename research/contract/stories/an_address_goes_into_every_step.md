# An address goes into every step

I add a picture: while its file uploads it shows from a temporary
address, `blob:1`. I move it to 10, then I title it "Sky". The upload
ends: the app puts the final address, `/files/1.png`, into the row
with `into_every_step`. I call `undo_as_one(1)` three times, then
`redo()`.

## Expected

The address adds no step and `state_uid` stays the same. At every
step back the picture has the final address; where there was no
picture yet there is none; the redo brings it back with the final
address.

| After | Picture | Address | Undo | Redo |
|---|---|---|---:|---:|
| Add, move, title | 10, "Sky" | `blob:1` | 3 | 0 |
| The upload ends | 10, "Sky" | `/files/1.png` | 3 | 0 |
| Call `undo_as_one(1)` | 10, no title | `/files/1.png` | 2 | 1 |
| Call `undo_as_one(1)` | 0, no title | `/files/1.png` | 1 | 2 |
| Call `undo_as_one(1)` | no picture | | 0 | 3 |
| Call `redo()` | 0, no title | `/files/1.png` | 1 | 2 |

A step I undid before the upload ended has the final address too. When
the function throws, nothing has changed.

## Why

The upload is no act of mine, and no undo may bring the temporary
address back: it leads nowhere once the upload is done. The function is
given the value as it was at each step, whole, and the value itself
last: it finds its row by a field, and the start, which has no such
row, is left as it is.
