// Calls `fn`, and `done` once it has ended, however it ends: when it returns a
// promise, once that has settled. What it returns goes on to the caller, who
// hears of a promise after `done`
function call_finally(fn, done)
{
    let result;
    let is_promise = false;

    try {
        result = fn();
        is_promise = (typeof result?.then === 'function');
    }
    finally {
        if (!is_promise) {
            done();
        }
    }
    return is_promise ? Promise.resolve(result).finally(done) : result;
}

export default call_finally;
