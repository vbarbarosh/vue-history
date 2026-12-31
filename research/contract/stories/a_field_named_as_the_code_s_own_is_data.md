# A field named as the code's own is data

I start with one row whose fields bear the names that code keeps for
itself: its `uid` is `$$index:0`, and it has fields named `_t`,
`__proto__`, `constructor` and `hasOwnProperty`. I change `_t` and
`__proto__`, I add a second such row before the first, and I take
everything back with `undo_as_one(2)`. Then I call `redo()`.

## Expected

The rows come back field for field, and go forth again, as rows with
any other names do. `__proto__` stays a field of the row, and the row a
plain object. What goes into every step goes into such a row too.

| After | Rows | Undo | Redo |
|---|---|---:|---:|
| Change `_t` and `__proto__` | one row, changed | 1 | 0 |
| Add a row before it | two rows | 2 | 0 |
| Call `undo_as_one(2)` | one row, as at the start | 0 | 1 |
| Call `redo()` | two rows, the first changed | 1 | 0 |

## Why

A document is the user's: a layer may be named anything. No value
here is worked out of a diff, which has marks of its own, `_t` among
them, so no name in the data can be taken for one of them.
