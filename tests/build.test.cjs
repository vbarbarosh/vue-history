const Vue = require('vue');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const vue_history = require('../build/vue-history.cjs').default;

// What bin/build makes, each file as it is loaded: `require` gets the .cjs,
// a script tag the other two, and both take the Vue that is there
describe('build', function () {

    it('gives require a history that works', async function () {
        await assert_history_works(vue_history);
    });
    it('gives a page a history that works', async function () {
        await assert_history_works(script_load('vue-history.js'));
    });
    it('gives a page a minified history that works', async function () {
        await assert_history_works(script_load('vue-history.min.js'));
    });

});

// The global `vue_history` of a page that has Vue on it
function script_load(file)
{
    const window = new EventTarget();
    window.Vue = Vue;
    const context = vm.createContext({window});
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../build', file), 'utf8'), context);
    return context.vue_history;
}

async function assert_history_works(vue_history)
{
    const object = Vue.reactive({doc: {title: 'one'}});
    const history = vue_history(object, 'doc');
    object.doc.title = 'two';
    await Vue.nextTick();
    history.undo();
    assert.deepStrictEqual([object.doc.title, history.redo_length], ['one', 1]);
}
