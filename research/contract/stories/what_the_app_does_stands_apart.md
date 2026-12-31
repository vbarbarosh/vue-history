# What the app does stands apart

I start with a row whose title is empty. I type "a", then "b": the
title is "ab". The app corrects it to "Ab" by itself, inside
`as_separate_step`. I type "c" right away: the title is "Abc". I call
`undo_as_one(1)` twice.

## Expected

The letters I type in one go are one step. The correction is a step of
its own though it changes the same field in the same moment, and the
letter after it starts a new step.

| After | Title | Undo |
|---|---|---:|
| Type "a" | a | 1 |
| Type "b" | ab | 1 |
| The app corrects | Ab | 2 |
| Type "c" | Abc | 3 |
| Call `undo_as_one(1)` | Ab | 2 |
| Call `undo_as_one(1)` | ab | 1 |

With the correction made as an ordinary change, all of it is one step,
and one undo takes back my letters with it. `as_separate_step` gives
back what its function returns.

## Why

A change that is not the user's has to go back alone: an undo that
takes my typing away with the correction loses what I did.
