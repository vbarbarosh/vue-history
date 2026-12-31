# One redo brings back steps undone as one

I start with rows A and B, both at `left` 0, A titled "old". I move A
to 10, I move B to 20 and I title A "new": three steps. I call
`undo_as_one(3)`, then `redo()`, then `undo_as_one(1)`.

## Expected

The three steps go back at once and are one step from then on: one
redo brings all three back, and one undo takes them back again.

| After | A | B | Undo | Redo |
|---|---|---|---:|---:|
| Three steps | 10, "new" | 20 | 3 | 0 |
| Call `undo_as_one(3)` | 0, "old" | 0 | 0 | 1 |
| Call `redo()` | 10, "new" | 20 | 1 | 0 |
| Call `undo_as_one(1)` | 0, "old" | 0 | 0 | 1 |

Asking for two takes back the last two and leaves the first. Asking
for more steps than there are, or for none, changes nothing.

## Why

A command that made several changes is taken back whole, and a redo
must not leave the value halfway through it. An undo of one step is
the same call with 1: `undo()` needs no function of its own.
