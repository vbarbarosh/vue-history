<p>
<a href="https://www.npmjs.com/package/@vbarbarosh/vue-history"><img src="https://img.shields.io/npm/v/@vbarbarosh/vue-history" alt="npm"></a>
<a href="LICENSE"><img src="https://img.shields.io/github/license/vbarbarosh/vue-history" alt="License"></a>
<br>
<a href="https://github.com/vbarbarosh/vue-history/actions"><img src="https://github.com/vbarbarosh/vue-history/actions/workflows/node.js.yml/badge.svg" alt="Node.js CI"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="img/cover-dark.png">
  <img alt="Undo and redo along the steps of a value" src="img/cover.png">
</picture>

# vue-history

Undo and redo for any data that Vue watches, on Vue 2.7 and Vue 3.

**[Website](https://vbarbarosh.github.io/vue-history/)**

## Quick start

```sh
npm i @vbarbarosh/vue-history
```

```js
import vue_history from '@vbarbarosh/vue-history';

// In `created` of a component: each change of `this.rows` is a step from now on
const history = vue_history(this, 'rows');
history.undo();
history.redo();
```

## Documentation

Full documentation: **[docs/api.md](docs/api.md)**

* [Demos](demos) — a field, a list and a drag, each a short file; the website runs them

## License

[MIT](LICENSE)
