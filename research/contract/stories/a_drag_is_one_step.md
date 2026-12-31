# A drag is one step

I start with box A at `left` 0. I press on it, and the app gives the
whole drag to `as_one_step`, as a function that returns a promise. I
move the box to 10, 20 and 30, then let go: the promise settles. I
call `undo_as_one(1)`.

## Expected

While I hold the box, `is_step_open` is true and there is nothing to
undo. Letting go leaves one step, and one undo puts the box back at 0.
An undo asked for while I hold the box does nothing.

| After | `left` | `is_step_open` | Undo | Redo |
|---|---:|---|---:|---:|
| Press | 0 | true | 0 | 0 |
| Move three times | 30 | true | 0 | 0 |
| Let go | 30 | false | 1 | 0 |
| Call `undo_as_one(1)` | 0 | false | 0 | 1 |

A drag that an error breaks off closes its step all the same, with
what changed until then in it.

## Why

A drag is one act of the user's, however long it takes and however
many times the value changes meanwhile. The step is open for as long as
the promise is, so no step is left open by an error or an early return.
