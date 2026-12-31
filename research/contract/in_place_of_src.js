import {registerHooks} from 'module';

// The history by the contract in place of vue_history for the whole run: the
// tests of `src/` and of `tests/api/` take `src/vue_history.js` from here
const url = new URL('./vue_history_from_core.js', import.meta.url).href;

registerHooks({
    resolve: function (specifier, context, next) {
        const resolved = next(specifier, context);
        return resolved.url.endsWith('/src/vue_history.js') ? {...resolved, url} : resolved;
    },
});
