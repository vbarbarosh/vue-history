# Stories

What an app does with the history by its smallest contract,
[vue_history_core.js](../vue_history_core.js): each of its 13 names is in one
story at least. Each story has a test of the same name. `bin/test` runs it on
Vue 2.7 and Vue 3.

Where a change goes:

- [x] [A drag is one step](a_drag_is_one_step.md) → [test](a_drag_is_one_step.test.js)
- [x] [What the app does stands apart](what_the_app_does_stands_apart.md) → [test](what_the_app_does_stands_apart.test.js)
- [x] [A length measured later goes into the last step](a_length_measured_later_goes_into_the_last_step.md) → [test](a_length_measured_later_goes_into_the_last_step.test.js)
- [x] [An address goes into every step](an_address_goes_into_every_step.md) → [test](an_address_goes_into_every_step.test.js)

To undo, to look back, to start again:

- [x] [One redo brings back steps undone as one](one_redo_brings_back_steps_undone_as_one.md) → [test](one_redo_brings_back_steps_undone_as_one.test.js)
- [x] [A look back undoes nothing](a_look_back_undoes_nothing.md) → [test](a_look_back_undoes_nothing.test.js)
- [x] [A save is remembered by its state](a_save_is_remembered_by_its_state.md) → [test](a_save_is_remembered_by_its_state.test.js)
- [x] [A load starts the history again](a_load_starts_the_history_again.md) → [test](a_load_starts_the_history_again.test.js)

What whole states give:

- [x] [A row taken out of every step never comes back](a_row_taken_out_of_every_step_never_comes_back.md) → [test](a_row_taken_out_of_every_step_never_comes_back.test.js)
- [x] [A field named as the code's own is data](a_field_named_as_the_code_s_own_is_data.md) → [test](a_field_named_as_the_code_s_own_is_data.test.js)
