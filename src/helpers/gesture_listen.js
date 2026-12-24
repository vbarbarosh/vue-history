// One gesture for every history on the page. A press of the pointer starts a
// new one, and so does the focus leaving an element. A press lasts until its
// release, a drag however slow
const gesture = {index: 0, is_pointer_down: false};

let is_listening = false;

function gesture_listen()
{
    if (!is_listening && (typeof window !== 'undefined')) {
        is_listening = true;
        window.addEventListener('pointerdown', pointerdown_window, true);
        window.addEventListener('pointermove', pointermove_window, true);
        window.addEventListener('pointerup', pointerup_window, true);
        window.addEventListener('pointercancel', pointerup_window, true);
        window.addEventListener('focusout', focusout_window, true);
    }
    return gesture;
}

function pointerdown_window()
{
    gesture.index++;
    gesture.is_pointer_down = true;
}

// The browser's own menu, of a right click or of a select, takes the release of
// the press that opened it: the next move, with no button held, tells that the
// press is over
function pointermove_window(event)
{
    if (event.buttons === 0) {
        gesture.is_pointer_down = false;
    }
}

function pointerup_window()
{
    gesture.is_pointer_down = false;
}

// A field commits what was typed in it as its focus leaves, and when a script
// moves the focus the history sees that change only after the script: the new
// gesture starts after it, so the typed value stays a step of its own
function focusout_window()
{
    queueMicrotask(gesture_begin);
}

function gesture_begin()
{
    gesture.index++;
}

export default gesture_listen;
