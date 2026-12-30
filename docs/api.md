# vue_history(object, prop, options)

Watches `object[prop]`, the value, and gives a history of it. `object` is a
component's `this`, or any object the value is read from and written to; `prop`
may be a computed property with `get` and `set`.

The value is plain JSON data. The rows of a list are told apart by their `uid`,
else by their `id`, else by their place. A key can be any number or string,
including `0`, `''` and `'$$index:0'`. A row with a key and a row without one
are different rows even when they occupy the same position.

```js
import vue_history from '@vbarbarosh/vue-history';

export default {
    data: function () {
        return {rows: [], history: null};
    },
    created: function () {
        this.history = vue_history(this, 'rows');
    },
};
```

```html
<button v-on:click="history.undo" v-bind:disabled="history.is_undo_disabled">Undo ({{ history.undo_length }})</button>
<button v-on:click="history.redo" v-bind:disabled="history.is_redo_disabled">Redo ({{ history.redo_length }})</button>
```

Change `rows` as before, from any code: each change becomes a step by itself.

## What one step is

A change made at once, in one tick, is one step. A change joins the step before
it when both hold:

* they belong to one gesture of the user's: a press of the pointer, however long,
  or, with no press, changes less than a second apart (`squash_timeout_ms`). The
  focus leaving a field ends the gesture;
* they touch the same fields.

So a word typed is one step; two clicks on a checkbox, or a word in one field and
a word in the next, are two. Fields changed and changed back in one gesture leave
no step. Rows added, removed or moved never join. Any change empties the redo
stack.

If `into_every_step` changes the number or order of rows, the next edit
starts a new step. [The old steps no longer fit](#into-every-step).

With `squash: true` two changes, one after the other, are one step whenever they change
the same fields, however long the pause between them: a box dragged three times is one
step, and one undo puts it back where the first drag began. A checkbox ticked and
unticked leaves no step then. The first change after an undo or a redo is a step of its
own all the same. With `squash_timeout_ms` as well, a change that comes later than that
is a step of its own; the pause before a drag given to `as_one_step` ends as the drag
begins, however long it lasts.

A change made in the very tick of an `undo`, a `redo` or an `undo_as_one` is taken
first. So an undo right after a change takes that change back, and right after a
change there is nothing to redo.

## Where a change goes

A change is a step by itself. When it has to go elsewhere, make it in one of these: the
name says where it goes.

| | What `fn` changes | For example |
|---|---|---|
| `as_one_step(fn)` | is one step, all of it | a drag, rows that load one after another |
| `as_separate_step(fn)` | is one step, and no change before it or after it joins it | what the app does by itself, not the user |
| `into_last_step(fn)` | goes into the last step, and is undone with it | the length of a sound, measured after it was added |
| `into_every_step(fn)` | goes into every step and into the value: no undo takes it back | the address of a file, uploaded while the user worked on |

`as_one_step` and `as_separate_step` give back what `fn` returns. When that is a promise,
the step is open until it settles, and all that changes meanwhile, by the user or by the
app, is in it. Such calls nest: the step closes with the last of them. The other two wait
for no promise.

### A drag is one step

A drag is one process, from the press to the release. Give it whole to `as_one_step`, as a
function that returns its promise. With [dd](https://vbarbarosh.github.io/dd/):

```js
methods: {
    mousedown_box: function (box, event) {
        this.history.as_one_step(() => box_drag(box, event));
    },
},
```

```js
// Done once the box is let go
function box_drag(box, event)
{
    const {left, top} = box;
    return new Promise(function (resolve) {
        dd({
            event,
            update: function (ctx) {
                box.left = left + ctx.dx;
                box.top = top + ctx.dy;
            },
            end: resolve,
        });
    });
}
```

So goes all that takes its time and is one act for the user: a dialog whose fields change
the value while it is open is one step too.

### Into the last step

The steps to redo stay, up to the first that no longer fits: one that goes into a list
where `fn` added, removed or moved rows, or into an object that `fn` took away. With no
step there, the history starts from the change.

Start with A, B and an empty history. Remove B and undo. The counts show
how many steps you can undo or redo after each action.

| After | Rows | Undo | Redo |
|---|---|---:|---:|
| Undo | A, B | 0 | 1 |
| Reverse with `into_last_step` | B, A | 0 | 0 |
| Call `redo()` | B, A | 0 | 0 |

Reversing the rows adds no undo step and drops the pending removal because
A is now second. Calling `redo()` does nothing.

The same holds if the reversal also changes A, B to b, a. When two
changed rows share a key or both lack one, history cannot tell whether
they traded places. Even an edit in place then drops the first redo
step that adds, removes or moves rows in that list or edits a field
inside one, along with all later steps.

Give each row a stable, unique `uid` or `id` to keep those steps when
editing several rows in place. A step that only replaces values by
position, such as the coordinates of a point, can still be redone.

### Into every step

A file is uploaded while the user works on. Its address is no step of theirs: it goes into
every step that holds the row, and into the value.

```js
// The file of the row `uid` is at `src` now
this.history.into_every_step(function (rows) {
    for (const row of rows) {
        if (row.uid === uid) {
            row.src = src;
        }
    }
});
```

This is for a value that is a list. `fn` is called many times: with the value, and with the
rows each step touched, as they were before it and after it, most often one alone in a
list. So `fn`

* finds its row by its fields, never by its place, and a list may lack it;
* gives the same row the same each time: a time or a new `uid` is made before the call;
* changes what follows from it as well: left to a watcher, that would be a step;
* keeps the same rows in the same order. It may replace a row with an updated copy.

A step with nothing left to change is gone.

Use an ordinary step to add, remove or move rows. A saved step identifies a
row by its position. If `into_every_step` changes the order or number of
rows, `undo()` and `redo()` throw an `AssertionError` when they reach an old
step. The rows and both stacks stay unchanged. The same check applies to
`undo_as_one()` and `value_at()`.

For example, move A from 0 to 10. By mistake, use `into_every_step` to
insert B at 10 ahead of A. Undo refuses to move B even though its `left`
matches the value recorded for A.

| After | Rows in order | Undo | Redo |
|---|---|---:|---:|
| Move A | A = 10 | 1 | 0 |
| Insert B | B = 10, A = 10 | 1 | 0 |
| Call `undo()` | B = 10, A = 10 | 1 | 0 |

## Options

| Option | |
|---|---|
| `flush` | `pre`, the default: a change is taken as soon as Vue tells of it. `post`: a tick later, once the app's own watchers are done, and what they changed in answer is a part of the same step. What goes through a function of the history, as `as_one_step`, is taken at once, and the answers to it join a tick later |
| `squash` | `true`: two changes, one after the other, are one step when they change the same fields. `false`, the default: only within one gesture. Read at each change, so an app may switch it in the object it gave |
| `squash_timeout_ms` | The pause, in milliseconds, after which a change no longer joins the step before it. `1000` by default; with `squash: true` there is no limit until one is given. Read at each change too |
| `before_squash(diff_prev, diff_next)` | Called before a change is tried on the last step, with the [diffs](https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md) of both. They merge when they hold the same fields, so an app can make them alike, for a field that moves along in one of them only: [demos/board.js](../demos/board.js) does so for a drag straight sideways |

## The history

Each property is reactive.

| To undo and to redo | |
|---|---|
| `undo()`, `redo()` | Takes the last step back, or brings it back |
| `undo_length`, `redo_length` | How many steps there are to undo and to redo |
| `is_undo_disabled`, `is_redo_disabled` | For the buttons: there is no such step, or a step is open |
| `undo_as_one(steps)` | Takes the last `steps` back as one: a single `redo` brings them all back |
| `clear()` | Empties the history. The value as it is now becomes the start and the saved one: for right after a load |

| To save | |
|---|---|
| `has_changes_for_save` | Whether the value, as last taken, differs from `saved_json`. What changes while a step is open counts once it closes |
| `saved_json` | The value as its last save holds it, in JSON. Set it on a save |

| To look back | |
|---|---|
| `state_uid` | Tells whether anything changed since: two are equal only when the value is in the same state, as last taken. Each step brings a new one, an undo brings back the one before. What goes into every step leaves it |
| `value_at(steps)` | A copy of the value as it was `steps` undos ago; `null` when there are fewer. Nothing is undone |
| `diffs_undo`, `diffs_redo` | The steps, each a diff in JSON, the next one to undo or to redo last |

| The rest | |
|---|---|
| `on_change(fn)` | Calls `fn` at each change, for [what follows it](#what-follows-a-change). Returns the function that stops it |
| `is_step_open` | Whether a step is open: a drag goes on, rows are loading |
| `destroy()` | Watches the value no more. A history lives on when the component that made it is gone; one made for a value that outlives the component is destroyed with it |

`undo` and `redo` put a new copy in `object[prop]`. When what the last step
changed is not as the step left it, `undo` throws an `AssertionError` and changes
nothing.

### For authors of libraries

`step_begin()` opens a step, and `step_end()` closes it: all that changes between the two
is one step. The calls nest. They are what `as_one_step` is made of, for the rare case that
has no function to wait for. Do not use them in an app: a `step_end()` that an error or an
early return skips leaves the step open for good, where `as_one_step` ends by itself.

## What follows a change

A total follows the rows it adds up, a selection loses a row that is gone. Such a change is
no step of its own: make it in `on_change`.

```js
created: function () {
    this.history = vue_history(this, 'doc');
    this.history.on_change(this.refresh_total);
},
```

`fn` is called before a change becomes a step, at each change while a step is open, and at
each undo and redo. What it changes is a part of the change it follows. After an undo, a
redo, or what went into the last step or into every step, it is a part of the last step.
The steps to redo stay [up to the first that no longer fits](#into-the-last-step).
`fn` is called again until it leaves the value alone, 10 times at most.

`fn`, and with `post` a watcher too, has to leave a value alone that is right already: one
that sets `size` back to 1 whenever `kind` changes would do so after an undo too. When
`fn` does it, the size that was there is lost; when a watcher does, that is a new step.

## Rows that point at one another

A copy has no shared objects: two places that held one object hold two equal
ones after an undo. Link them again where the value is set; its content has to
stay the same:

```js
computed: {
    doc_history: {
        get: function () {
            return this.doc;
        },
        set: function (next) {
            this.doc = doc_link(next);
        },
    },
},
created: function () {
    this.history = vue_history(this, 'doc_history');
},
```
