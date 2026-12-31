# vue-history

The undo and redo of a value that Vue watches, as one function:
`vue_history(object, prop)`. What it is and how to start: [README.md](README.md).
What every part of it does: [docs/api.md](docs/api.md).

## What has to hold

- **One code for Vue 2.7 and Vue 3.** `src/` takes from `vue` only what both
  export, and never asks which one it runs on. Every test runs on both.
- **Nothing of any app.** No app's name, address, field or word stands in the
  code, the tests or the docs. What one app alone needs goes in as an option.
- **A step is what the user did.** When a change joins the step before it is
  written in [docs/api.md](docs/api.md), "What one step is", and each line of it
  has its test.
- **Undo never guesses.** A value that is not as the last step left it throws
  an `AssertionError`, and nothing changes. Apps report that error by its name.
- **The API is what apps call.** A property or a method renamed or taken out is
  a major version. `docs/api.md` and the code change together.

## How it is built

- `src/vue_history.js`: the history. The steps are diffs of
  [jsondiffpatch](https://github.com/benjamine/jsondiffpatch), kept as JSON.
- `src/helpers/`: one function a file, its test beside it. `patch.js` and
  `unpatch.js` are our own: of the two of jsondiffpatch, the first loses an
  object whose field `_t` changed, the second puts a change on the wrong row
  when rows moved in the same diff.
- `src/build/vue_global.cjs`: Vue as a page has it, for the script tag's build.
- `index.html` and `demos/`: the page to try it on. It runs `src/` as it is,
  with no build, and shows the very files it runs.
- `tests/`: the files of the build, and the page in a browser.
- `research/contract/`: the history written anew to its smallest contract, 9
  functions and 4 values, with whole states in place of diffs. A trial: the
  package does not ship it. Its README says what it costs, and which checks of
  `src/` say otherwise of it.

## Commands

- `bin/configure`: the one command to run after `git pull`
- **`bin/clean` permanently discards all uncommitted edits, new files and
  ignored files.** Use it only in a disposable clone. Never run it in the
  checkout you work in. Preview the files with `git status --short --ignored`.
- `bin/run`: the page at http://127.0.0.1:8000
- `bin/build`: `build/`, never committed
- `bin/test`: the build and every test, on both versions of Vue
- `npm run lint`: the rulebook's linter
- `bin/release major|minor|patch`: the tests, the version, `dist/`, the commit,
  the tag and the push. The tag starts the workflow that publishes

<!-- rules: begin https://github.com/vbarbarosh/rules cfa3b5472af1db4e7d933a1d62bd73a2908b8820 2026-12-30 -->

## Rulebook

The code follows [vbarbarosh/rules](https://github.com/vbarbarosh/rules).
[RULES.md](RULES.md) is its index, imported at `cfa3b54` on 2026/12/30. Read the
rules that touch your change before you make it. Re-import it, never edit it.

Read these guides before the first edit.

- [Consequences first](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/consequences_first.md):
  picture what the change leads to
- [One example, all cases](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/one_example_all_cases.md):
  find every case like the one that was named
- [Every state before done](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/every_state_before_done.md):
  try a screen long, empty and absurd
- [Every point of view](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/every_point_of_view.md):
  tell the story of the user, the code and the attacker. Show how to reproduce
  each problem, what changes and which test checks the result.
- [Data as a picture](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/data_as_a_picture.md):
  show the data of a reply as a picture
- [Fixing](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/fixing.md):
  make a failure happen on demand before fixing its cause
- [Review before commit](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/review_before_commit.md):
  read the diff against the rules of its files
- [Keep the changelog](https://github.com/vbarbarosh/rules/blob/cfa3b5472af1db4e7d933a1d62bd73a2908b8820/agents/keep_the_changelog.md)
  Record changes users will notice under `## Unreleased` in the same commit.
  Let `bin/release` add the version and date.

Rules that apply:

- the code, the demos and the tests: CORE, NAME, VAR, FN, FMT, FLOW, FILE,
  LINT-01 to LINT-07. ES modules (LINT-07); `.cjs` where a tool wants CommonJS
- the page and the demos: CSS-12, CSS-13, UI, UIM-01, UIM-13, UIM-15, VUE-03 to
  VUE-06, VUE-15 to VUE-19, VUE-25 to VUE-27
- the project: PROJ, REL, GIT
- all Markdown: DOC-15, DOC-16

Rules that do not apply:

- VAR-20, VAR-21, FILE-27, SQL: no PHP and no queries
- LOG: the package writes no log
- PROJ-05 to PROJ-08, PROJ-18, PROJ-19: a library has no runtime state, no
  configuration and no image
- CSS-01 to CSS-11, LINT-08 to LINT-12: no utility classes, no Sass, no `#-`
  local classes
- FN-14, the rest of UIM and of VUE: the page has no modals, forms or icons of
  its own
- DOC-01 to DOC-14: they are about the rulebook's own documents and audits

Run the linter over a change; it takes the rulebook at the same commit:

```sh
npm run lint
```

<!-- rules: end -->
