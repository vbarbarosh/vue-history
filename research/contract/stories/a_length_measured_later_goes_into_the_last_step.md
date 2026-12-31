# A length measured later goes into the last step

I start with a box at `left` 0. I add a sound: its `length` is not
known yet. I move the box to 10 and undo that move. Now the length
arrives, 12 seconds: the app sets it inside `into_last_step`. I call
`redo()`, then `undo_as_one(2)`, then `redo()`.

## Expected

The length adds no step and stays through every undo and redo: it is a
part of the step that added the sound, which is in a new state with
it. The move I undid is still there to redo.

| After | Box | Sound | Undo | Redo |
|---|---:|---|---:|---:|
| Add the sound | 0 | no length | 1 | 0 |
| Move the box | 10 | no length | 2 | 0 |
| Call `undo_as_one(1)` | 0 | no length | 1 | 1 |
| The length arrives | 0 | 12 | 1 | 1 |
| Call `redo()` | 10 | 12 | 2 | 0 |
| Call `undo_as_one(2)` | 0 | no sound | 0 | 1 |
| Call `redo()` | 10 | 12 | 1 | 0 |

A step to redo goes only when it no longer fits. With the box taken
away inside `into_last_step`, there is no box to move, and nothing is
left to redo.

## Why

The sound and its length are one act of mine: an undo that left a
sound with no length, or a length with no sound, would show a state I
never made. A step I undid is not lost because a measurement came in
meanwhile.
