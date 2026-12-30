import * as Vue from 'vue';
import demo_board from './board.js';
import demo_field from './field.js';
import demo_list from './list.js';

const demo_by_name = {board: demo_board, field: demo_field, list: demo_list};

for (const [name, demo] of Object.entries(demo_by_name)) {
    page_mount(make_page_demo(name, demo), document.getElementById(name));
}

document.getElementById('vue-version').textContent = `Vue ${Vue.version ?? Vue.default.version}`;

// The demo, the steps of its history beside it, and its file under them
function make_page_demo(name, demo)
{
    return {
        components: {demo},
        template: `
            <div>
                <div class="page-demo">
                    <demo ref="demo" />
                    <div class="page-steps">
                        <p v-if="(steps.length === 0)">No steps yet</p>
                        <code v-for="(step, i) in steps" v-bind:key="i" v-bind:class="{'is-undone': step.is_undone}" v-bind:title="step.diff">{{ step.diff }}</code>
                    </div>
                </div>
                <details>
                    <summary>demos/${name}.js</summary>
                    <pre>{{ source }}</pre>
                </details>
            </div>
        `,
        data: function () {
            return {
                history: null,
                source: '',
            };
        },
        computed: {
            // In the order they were made: those done, then those undone
            steps: function () {
                if (!this.history) {
                    return [];
                }
                const done = this.history.diffs_undo.map(v => ({diff: v, is_undone: false}));
                const undone = this.history.diffs_redo.map(v => ({diff: v, is_undone: true}));
                return done.concat(undone.reverse());
            },
        },
        methods: {
            refresh: async function () {
                const response = await fetch(new URL(`${name}.js`, import.meta.url));
                this.source = await response.text();
            },
        },
        created: async function () {
            await this.refresh();
        },
        mounted: function () {
            this.history = this.$refs.demo.history;
        },
    };
}

// Vue 2 takes the place of the element it is mounted on, Vue 3 goes into it
function page_mount(component, element)
{
    if (Vue.createApp) {
        Vue.createApp(component).mount(element);
        return;
    }
    const VueConstructor = Vue.default;
    new VueConstructor(component).$mount(element.appendChild(document.createElement('DIV')));
}
