# A save is remembered by its state

I start with a document titled "one". I title it "two" and save it:
the app keeps `state_uid` as the state that was saved. I title it
"three", then I undo that, then I redo it. An upload ends, and its
address goes into every step.

## Expected

The document has changes to save exactly when `state_uid` is not the
one that was kept. An undo back to the saved state brings its uid
back, and nothing is left to save.

| After | Title | `state_uid` | Changes to save |
|---|---|---|---|
| Title it "two", save | two | the saved one | no |
| Title it "three" | three | another | yes |
| Call `undo_as_one(1)` | two | the saved one | no |
| Call `redo()` | three | the one before the undo | yes |
| The upload ends | three | the same | yes |

An undo past the saved state leaves changes to save. So does the title
"two" typed again after "three": the value is the same, the state is
another.

## Why

Two uids are equal only when the value is in the same state, so the
app compares one number and keeps no copy of the document. What goes
into every step makes no new state: the app that saves addresses too
notes that change by itself.
