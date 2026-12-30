function assert_step_fits(is_fitting)
{
    if (is_fitting) {
        return;
    }
    const error = new Error('The value is not as the last step left it: a change of it was not taken into its history');
    error.name = 'AssertionError';
    throw error;
}

export default assert_step_fits;
