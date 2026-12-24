import vue_history from '@vbarbarosh/vue-history';

// A drag is one step, however long and slow: the history waits for the whole of
// it, and takes what changed when the box is let go. With `squash` the next drag
// of the same box joins that step
const demo_board = {
    template: `
        <div class="demo">
            <div class="demo-board">
                <div v-for="box in boxes"
                     v-on:pointerdown="pointerdown_box(box, $event)"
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
            history: null,
        };
    },
    methods: {
        render_transform: function (box) {
            return `translate(${box.left}px, ${box.top}px)`;
        },
        pointerdown_box: function (box, event) {
            this.history.as_one_step_async(() => box_drag(box, event));
        },
    },
    created: function () {
        this.history = vue_history(this, 'boxes', this.options);
    },
};

// Moves the box along with the pointer. Done once the box is let go, or the
// browser breaks the drag off
function box_drag(box, event_down)
{
    const element = event_down.currentTarget;
    const {left, top} = box;
    element.setPointerCapture(event_down.pointerId);
    element.addEventListener('pointermove', pointermove);
    return new Promise(function (resolve) {
        element.addEventListener('lostpointercapture', function () {
            element.removeEventListener('pointermove', pointermove);
            resolve();
        }, {once: true});
    });

    // By the place of the pointer, not by `movementX`: that counts the pixels of
    // the screen, and on a zoomed page the box would run ahead
    function pointermove(event) {
        if (event.pointerId === event_down.pointerId) {
            box.left = left + Math.round(event.pageX - event_down.pageX);
            box.top = top + Math.round(event.pageY - event_down.pageY);
        }
    }
}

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
