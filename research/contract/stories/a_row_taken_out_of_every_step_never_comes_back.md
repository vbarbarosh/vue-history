# A row taken out of every step never comes back

I start with rows A and B at `left` 0. I move A to 10, then I move B to
20. The file of B is deleted for good: the app takes B out of the rows
with `into_every_step`. I call `undo_as_one(1)`, then `redo()`.

## Expected

B is gone from the value and from every step. The step that moved B
has nothing left to change, and is gone too: `state_uid` is that of
the state before it. The step that moved A undoes and redoes as
before.

| After | Rows | Undo | Redo |
|---|---|---:|---:|
| Move A | A = 10, B = 0 | 1 | 0 |
| Move B | A = 10, B = 20 | 2 | 0 |
| Take B out of every step | A = 10 | 1 | 0 |
| Call `undo_as_one(1)` | A = 0 | 0 | 1 |
| Call `redo()` | A = 10 | 1 | 0 |

The same holds for a row put into every step, and for rows put in
another order: every step undoes and redoes.

## Why

No undo may bring back a row whose file is no more. Each step keeps
the value whole, as it was, and the function is given each of them:
what it does to the rows it does to all of them alike, so an undo puts
back a value that was made, never one worked out.

`vue_history` keeps a step as a diff that knows a row by its place: there
the same call leaves steps that no longer fit, and `undo()` throws an
`AssertionError`.
