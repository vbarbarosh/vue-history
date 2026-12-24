# vue_history(object, prop, options)

Watches `object[prop]`, the value, and gives a history of it. `object` is a
component's `this`, or any object the value is read from and written to; `prop`
may be a computed property with `get` and `set`.

The value is plain JSON data. The rows of a list are told apart by their `uid`,
else by their `id`, else by their place.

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

With `squash: true` two changes, one after the other, are one step whenever they change
the same fields, however long the pause between them: a box dragged three times is one
step, and one undo puts it back where the first drag began. A checkbox ticked and
unticked leaves no step then. The first change after an undo or a redo is a step of its
own all the same. With `squash_timeout_ms` as well, a change that comes later than that
is a step of its own; the pause before a drag given to `as_one_step_async` ends as the
drag begins, however long it lasts.

A change made in the very tick of an `undo`, a `redo` or an `undo_as_one` is taken
first. So an undo right after a change takes that change back, and right after a
change there is nothing to redo.

## A drag

A drag is one process, from the press to the release. Give it whole to
`as_one_step_async`, as a function that returns its promise: the history waits for it,
and all that changes meanwhile, by the pointer or by the app, is one step. With
[dd](https://vbarbarosh.github.io/dd/):

```js
methods: {
    mousedown_box: function (box, event) {
        this.history.as_one_step_async(() => box_drag(box, event));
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

So goes all that takes its time and is one act for the user: rows that load one after
another, a dialog whose fields change the value while it is open.

## Options

| Option | |
|---|---|
| `flush` | `pre`, the default: a change is taken as soon as Vue tells of it. `post`: a tick later, once the app's own watchers are done, and what they changed in answer is a part of the same step. A batch, a `capture`, an `amend_for` and a `clear` are taken at once, and the answers to them join a tick later |
| `squash` | `true`: two changes, one after the other, are one step when they change the same fields. `false`, the default: only within one gesture. Read at each change, so an app may switch it in the object it gave |
| `squash_timeout_ms` | The pause, in milliseconds, after which a change no longer joins the step before it. `1000` by default; with `squash: true` there is no limit until one is given. Read at each change too |
| `before_squash(diff_prev, diff_next)` | Called before a change is tried on the last step, with the [diffs](https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md) of both. They merge when they hold the same fields, so an app can make them alike, for a field that moves along in one of them only: [demos/board.js](../demos/board.js) does so for a drag straight sideways |

## Properties

Each of them is reactive.

| Property | |
|---|---|
| `undo_length`, `redo_length` | How many steps there are to undo and to redo |
| `is_undo_enabled`, `is_undo_disabled` | Whether `undo` would do anything |
| `is_redo_enabled`, `is_redo_disabled` | Whether `redo` would do anything |
| `is_enabled`, `is_disabled` | Whether changes are taken: not while an `as_one_step_async` runs |
| `has_changes_for_save` | Whether the value, as last taken, differs from `saved_json`. What changes while an `as_one_step_async` runs counts once it is over |
| `saved_json` | The value as its last save holds it, in JSON. Set it on a save |
| `diffs_undo`, `diffs_redo` | The steps, each a diff in JSON, the next one to undo or to redo last |

## Methods

| Method | |
|---|---|
| `undo()`, `redo()` | Takes the last step back, or brings it back |
| `clear()` | Empties the history. The value as it is now becomes the start and the saved one: for right after a load |
| `as_one_step(fn)`, `as_one_step_async(fn)` | Runs `fn` and takes what it changed as one change. `as_one_step_async` waits for the promise that `fn` returns, however long. They nest |
| `as_step_alone_async(fn)` | The same, and no change before or after joins the step: for changes that are not the user's. What the user changes while `fn` runs is in it |
| `amend_for(fn)` | What `fn` changes joins the last step: a fact found about what was just added, as the length of a file. The steps to redo stay, up to the first that no longer fits: one that goes into a list where `fn` added, removed or moved rows, or into an object that `fn` took away |
| `silent(fn)` | What `fn(rows)` changes is in no step, and undo never takes it back: [a fact from outside](#a-fact-from-outside), as the address of an uploaded file. Only for a value that is a list |
| `undo_as_one(steps)` | Takes the last `steps` back as one: a single `redo` brings them all back |
| `value_at(steps)` | A copy of the value as it was `steps` undos ago; `null` when there are fewer. Nothing is undone |
| `mark()` | `{undo_length, last_diff}`: two marks are equal when nothing changed between them |
| `capture()`, `capture_force()` | Takes a change now, with no wait for Vue. `capture_force` does so even while an `as_one_step_async` runs, and calls no `before_capture` |
| `$on('before_capture', fn)`, `$off('before_capture', fn)` | `fn` is called before a change is taken, and at each change while the history is held off. What it changes is a part of that change. It is called again until it leaves the value alone, 10 times at most |
| `$destroy()` | Watches the value no more. A history lives on when the component that made it is gone; one made for a value that outlives the component is destroyed with it |

`undo` and `redo` put a new copy in `object[prop]`. When what the last step
changed is not as the step left it, `undo` throws an `AssertionError` and changes
nothing.

### For authors of libraries

`disable()` holds the history off, and `enable()` takes what changed meanwhile as one
change. The calls nest. They are what `as_one_step_async` is made of, for the rare case
that has no function to wait for. Do not use them in an app: an `enable()` that an error
or an early return skips leaves the history off for good, where `as_one_step_async` ends
by itself.

## What answers a change

What a `before_capture` listener changes is never a step of its own. It is a part of
the change it answers; after an `amend_for`, a `silent`, an undo or a redo it is a part
of the last step, and the steps to redo stay.

A listener, and with `post` a watcher, runs after an undo and a redo as well. It has
to leave a value alone that is right already: one that sets `size` back to 1 whenever
`kind` changes would do so after an undo too. When a listener does it, the size that
was there is lost; when a watcher does, that is a new step.

## A fact from outside

A file is uploaded while the user works on. Its address is no step of theirs: `silent`
sets it in the value, and in every step that holds the row. A step with nothing left to
change is gone.

```js
// The file of the row `uid` is at `src` now
this.history.silent(function (rows) {
    for (const row of rows) {
        if (row.uid === uid) {
            row.src = src;
        }
    }
});
```

`fn` is called many times: with the value, and with the rows each step touched, as they
were before it and after it, most often one alone in a list. So `fn`

* finds its row by its fields, never by its place, and a list may lack it;
* gives the same row the same each time: a time or a new `uid` is made before the call;
* changes what follows from the fact as well: left to a watcher, that would be a step;
* adds, removes and moves no row: the steps would no longer fit, and undo would refuse them.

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
