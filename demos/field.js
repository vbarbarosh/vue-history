import vue_history from '@vbarbarosh/vue-history';

// A word typed is one step, however many letters it has
const demo_field = {
    template: `
        <div class="demo">
            <p class="demo-row">
                <input v-model="doc.title" type="text" title="Title" />
            </p>
            <p class="demo-row">
                <label>
                    <input v-model="doc.is_draft" type="checkbox" />
                    Draft
                </label>
            </p>
            <p class="demo-row">
                <button v-on:click="history.undo" v-bind:disabled="history.is_undo_disabled" type="button">Undo ({{ history.undo_length }})</button>
                <button v-on:click="history.redo" v-bind:disabled="history.is_redo_disabled" type="button">Redo ({{ history.redo_length }})</button>
            </p>
        </div>
    `,
    data: function () {
        return {
            doc: {title: 'Hello', is_draft: true},
            history: null,
        };
    },
    created: function () {
        this.history = vue_history(this, 'doc');
    },
};

export default demo_field;
