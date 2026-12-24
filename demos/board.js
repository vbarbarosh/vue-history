import vue_history from '@vbarbarosh/vue-history';

// A drag is one step, however long and slow: the history is held off while it
// lasts, and takes what changed when the box is let go. With `squash` the next
// drag of the same box joins that step
const demo_board = {
    template: `
        <div class="demo">
            <div class="demo-board">
                <div v-for="box in boxes"
                     v-on:pointerdown="pointerdown_box(box, $event)"
                     v-on:pointermove="pointermove_box(box, $event)"
                     v-on:lostpointercapture="lostpointercapture_box"
                     v-bind:key="box.uid"
                     v-bind:style="{transform: render_transform(box)}"
                     class="demo-box">
                    {{ box.uid }}
                </div>
            </div>
            <p class="demo-row">
                <label>
                    <input v-model="options.squash" type="checkbox" />
                    Squash repeated drags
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
            boxes: [
                {uid: 'A', left: 20, top: 20},
                {uid: 'B', left: 120, top: 70},
                {uid: 'C', left: 220, top: 20},
            ],
            options: {squash: false, before_squash: diff_places_complete},
            grip_by_pointer_id: {},
            history: null,
        };
    },
    methods: {
        render_transform: function (box) {
            return `translate(${box.left}px, ${box.top}px)`;
        },
        pointerdown_box: function (box, event) {
            event.currentTarget.setPointerCapture(event.pointerId);
            this.grip_by_pointer_id[event.pointerId] = {x: event.pageX - box.left, y: event.pageY - box.top};
            this.history.disable();
        },
        // By the place of the pointer, not by `movementX`: that counts the pixels
        // of the screen, and on a zoomed page the box would run ahead
        pointermove_box: function (box, event) {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                const grip = this.grip_by_pointer_id[event.pointerId];
                box.left = Math.round(event.pageX - grip.x);
                box.top = Math.round(event.pageY - grip.y);
            }
        },
        lostpointercapture_box: function () {
            this.history.enable();
        },
    },
    created: function () {
        this.history = vue_history(this, 'boxes', this.options);
    },
};

// A drag straight sideways changes `left` alone, and would not join one that
// changed `top` too: each diff gets the field it lacks, unchanged
function diff_places_complete(diff_prev, diff_next)
{
    for (const i of Object.keys(diff_prev)) {
        const prev = diff_prev[i];
        const next = diff_next[i];
        if ((i === '_t') || !next) {
            continue;
        }
        for (const key of ['left', 'top']) {
            if (!prev[key] && next[key]) {
                prev[key] = [next[key][0], next[key][0]];
            }
            if (prev[key] && !next[key]) {
                next[key] = [prev[key][1], prev[key][1]];
            }
        }
    }
}

export default demo_board;
