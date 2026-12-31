# The history by its smallest contract

`vue_history_core(object, prop, options)`: the undo and redo of a value that
Vue watches, with 9 functions and 4 values, the fewest that cover every use.
It is a trial beside [src/vue_history.js](../../src/vue_history.js), written
anew from that contract. The package does not ship it.

```js
import vue_history_core from './vue_history_core.js';

const history = vue_history_core(this, 'rows');
```

## The contract

| A change comes in | What `fn` changes |
|---|---|
| `as_one_step(fn)` | is one step, all of it. `fn` may return a promise: the step is open until it settles |
| `as_separate_step(fn)` | is one step, and no change before it or after it joins it, inside a step that is open too |
| `into_last_step(fn)` | goes into the last step, and is undone with it |
| `into_every_step(fn)` | goes into every step and into the value: no undo takes it back. When `fn` throws, nothing has changed |

| The history at rest | |
|---|---|
| `undo_as_one(steps)` | Takes the last `steps` back as one: a single `redo` brings them all back. `undo()` is `undo_as_one(1)` |
| `redo()` | Brings the last step back |
| `value_at(steps)` | A copy of the value as it was `steps` undos ago; `null` when there are fewer. Nothing is undone |
| `clear()` | Empties the history: the value as it is now is where it starts |
| `destroy()` | Watches the value no more |
| `undo_length`, `redo_length` | How many steps there are to undo and to redo |
| `is_step_open` | Whether a step is open: a drag goes on, rows are loading |
| `state_uid` | Two are equal only when the value is in the same state |

What one step is, and the options `flush`, `squash`, `squash_timeout_ms` and
`before_squash`, are those of [docs/api.md](../../docs/api.md).

[stories/](stories/README.md) shows each of the 13 names at work.

## The other names

[vue_history_from_core.js](vue_history_from_core.js) is `vue_history` as apps
call it, over this history: the 13 names as they are, and 8 more written from
them, from Vue and from the value alone.

| Written from the contract | From |
|---|---|
| `undo()` | `undo_as_one(1)` |
| `is_undo_disabled`, `is_redo_disabled` | `is_step_open` and the two lengths |
| `saved_json`, `has_changes_for_save` | the value, read again when `state_uid` moves |
| `step_begin()`, `step_end()` | `as_one_step` and a promise: the step closes a tick later |
| `on_change(fn)` | a watcher made before the history, and `into_last_step` |

`diffs_undo` and `diffs_redo` are not there: this history holds no diff.

## How it is built

The history is a row of states, the value at the start and after each step,
whole. An undo puts back the state before. No value is worked out of a diff,
so none comes out wrong, and no step can fail to fit.

- [helpers/json_share.js](helpers/json_share.js): the states share all that
  is the same in them. A step that changes one field of one row holds that
  row anew, and the list of the rows.
- [helpers/json_rebase.js](helpers/json_rebase.js): when `into_last_step`
  changes the value, the steps to redo are done again over it. One goes when
  its rows cannot be told to stand where they stood: no row is guessed.
- Whether a change joins the step before it is told by the helpers of
  `src/`, `diff_squash` among them: a diff decides only how changes group
  into steps.

So `into_every_step` may add, remove and move rows: `fn` is given the value
as it was at each step, and every step still undoes.

[vue_history_core.test.js](vue_history_core.test.js) and
[vue_history_from_core.test.js](vue_history_from_core.test.js) hold what the
stories do not tell: a function of the app that throws, a step inside a step,
a history destroyed before its change was taken.

## What it costs

A list of rows, some 125 bytes of JSON each, and 1000 steps, each a change of
one field of one row. Vue 3, Node 26, on 2026/12/31, the median of five runs.

| | Rows | `vue_history` | This history |
|---|---:|---:|---:|
| Memory a step | 100 | 0.5 KB | 1.3 KB |
| | 1000 | 0.5 KB | 8.5 KB |
| A step taken | 100 | 0.20 ms | 0.10 ms |
| An undo | 100 | 0.57 ms | 0.24 ms |
| `value_at` of the first value | 100 | 4.5 ms | 0.4 ms |
| `into_every_step` | 100 | 15 ms | 129 ms |
| | 1000 | 15 ms | 1221 ms |

Each step holds the list of its rows anew, 8 bytes a row. `into_every_step`
calls `fn` once for every state, with a copy of the whole value.

## The checks of `src/` against it

```sh
npx mocha --import=./research/contract/in_place_of_src.js 'src/**/*.test.js' 'tests/api/**/*.test.js'
```

[in_place_of_src.js](in_place_of_src.js) gives the tests
`vue_history_from_core.js` in place of `src/vue_history.js`. With
`--import=./tests/vue2.js` before it, the run is on Vue 2.7.

At `efe05c1`, on both versions of Vue, 320 of the 341 checks say the same.
The 21 that differ are of three kinds, and no other:

- 11 expect an `AssertionError` from an old step after `into_every_step`
  added, removed or moved rows. Here the step is taken back.
- 9 look at the value in the very tick of a `step_end()`: written from
  `as_one_step`, it closes its step a tick later.
- 1 expects `on_change` to hear of a change inside an open step at once: it
  hears when Vue tells of it.

## The findings of the audit, tried on it

[notes/audit-2026-12-30.md](../../notes/audit-2026-12-30.md) has 19 findings
in the history, VH-01 to VH-19. At `efe05c1` three are fixed in `src/` and 16
are open. Each was tried on this history as its notes give it, on both
versions of Vue:

- 11 do not show: VH-01 to VH-04, VH-06, VH-07, VH-09, VH-16, VH-17, and
  VH-10 and VH-11, whose part is not here. After VH-03 the step is taken
  back, where `src/` refuses it.
- 7 showed in this history as first written, and are fixed, each with its
  check: a function of the app that throws (VH-05, VH-15), a separate step
  inside an open one (VH-13, VH-14), a listener that takes itself off
  (VH-12), a history destroyed before its change was taken (VH-18), a field
  that Vue 3 answers for itself (VH-08). Whole states change nothing in
  these.
- VH-19 shows as in `src/`: two presses of Space within a second are one
  gesture, and the second takes the first back. It is in `gesture_listen`,
  the helper both use.
