# Who sees a failure while a demo loads its source?

1. Open a demo and expand its file while the request is in flight.
2. Follow the call from `created` to `refresh` in [page.js](../demos/page.js).

**Before.** The hook returned immediately. If reading the file failed,
Vue received no promise to handle. The new linter reported
`rules/async-awaited` at the call to `this.refresh()`.

**Now.** The hook awaits the request. Vue can handle a rejected hook.
The demo itself can mount while the request is in flight.

**Check.** Run `npm run lint` and `npm run test:page`. The source check
opens the disclosure in each Vue version. The lint check catches a missing
`await`, even when the file loads successfully.
