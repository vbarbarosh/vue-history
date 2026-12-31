# A look back undoes nothing

I start with box A at `left` 0. I drag it to 10, and later I drag it to
20: two steps. I ask for the value as it was one step ago, two steps
ago and three steps ago, and for the value as it is now. I change the
copy I got.

## Expected

Each answer is a copy of the rows as they were. Nothing is undone: the
box stays at 20, with two steps to undo and none to redo. What I do to
a copy changes neither the value nor the history.

| Asked | Answer | `left` now | Undo | Redo |
|---|---|---:|---:|---:|
| `value_at(1)` | A = 10 | 20 | 2 | 0 |
| `value_at(2)` | A = 0 | 20 | 2 | 0 |
| `value_at(3)` | `null` | 20 | 2 | 0 |
| `value_at(0)` | A = 20 | 20 | 2 | 0 |

After an undo the look back starts from where the history stands.

## Why

To show what a step changed, or to compare with an older value, the
app must not move the history: an undo and a redo would put a new
value in place twice, and empty what there is to redo if anything
changed in between.
