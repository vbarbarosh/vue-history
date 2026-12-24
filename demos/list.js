import vue_history from '@vbarbarosh/vue-history';

let last_uid = 0;

// Every click is a step. Load three takes its time, a row after a row, and is
// one step too: the history is held off until it ends
const demo_list = {
    template: `
        <div class="demo">
            <p class="demo-row">
                <button v-on:click="history.undo" v-bind:disabled="history.is_undo_disabled" type="button">Undo ({{ history.undo_length }})</button>
                <button v-on:click="history.redo" v-bind:disabled="history.is_redo_disabled" type="button">Redo ({{ history.redo_length }})</button>
                <button v-on:click="click_add" type="button">Add</button>
                <button v-on:click="click_load_three" v-bind:disabled="history.is_disabled" type="button">Load three</button>
            </p>
            <p v-for="(row, i) in rows" v-bind:key="row.uid" class="demo-row">
                <input v-model="row.is_done" type="checkbox" title="Done" />
                <input v-model="row.title" type="text" title="Title" />
                <button v-on:click="click_up(i)" v-bind:disabled="(i === 0)" type="button">Up</button>
                <button v-on:click="click_remove(i)" type="button">Remove</button>
            </p>
        </div>
    `,
    data: function () {
        return {
            rows: [make_row('Bread'), make_row('Butter')],
            history: null,
        };
    },
    methods: {
        click_up: function (i) {
            const [row] = this.rows.splice(i, 1);
            this.rows.splice(i - 1, 0, row);
        },
        click_remove: function (i) {
            this.rows.splice(i, 1);
        },
        click_add: function () {
            this.rows.push(make_row('New'));
        },
        click_load_three: async function () {
            const _this = this;
            await this.history.as_one_step_async(async function () {
                for (const title of ['Tea', 'Milk', 'Honey']) {
                    await delay(300);
                    _this.rows.push(make_row(title));
                }
            });
        },
    },
    created: function () {
        this.history = vue_history(this, 'rows');
    },
};

function make_row(title)
{
    return {uid: `row${++last_uid}`, title, is_done: false};
}

function delay(ms)
{
    return new Promise(v => setTimeout(v, ms));
}

export default demo_list;
