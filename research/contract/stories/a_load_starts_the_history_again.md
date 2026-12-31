# A load starts the history again

I start with a document titled "one". I title it "two", then "three",
and undo once: one step to undo, one to redo. I load another document,
titled "loaded", into the value and call `clear()`. I title it
"mine" and call `undo_as_one(1)` twice.

## Expected

After `clear()` there is nothing to undo and nothing to redo, and
`state_uid` is a new one. The loaded document is where the history
starts: my next change is step 1, and no undo goes back past the load.

| After | Title | Undo | Redo |
|---|---|---:|---:|
| Two steps, one undone | two | 1 | 1 |
| Load and `clear()` | loaded | 0 | 0 |
| Title it "mine" | mine | 1 | 0 |
| Call `undo_as_one(1)` | loaded | 0 | 1 |
| Call `undo_as_one(1)` | loaded | 0 | 1 |

Without `clear()` the load is a step as any other, and an undo brings
the document before it back.

## Why

A document that was loaded is not a change of the one before it: an
undo that swaps one document for another loses the user's place in
both.
