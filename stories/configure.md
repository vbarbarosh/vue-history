# Which part of setup is still running?

I run `bin/configure` in a fresh checkout. The browser is already cached.

**Before.** The installer could finish silently. A missing browser and a
cache hit were hard to tell apart, and a prompt could stall the run.

**Now.** The time on each line runs from the start. The last line of the
Chromium part names the browser even on a cache hit. Neither part can
wait for a reply on standard input.

```text
[00:01 npm] added … packages
[00:01]
[00:02 chromium] …/chrome
[00:02]
```

**Check.** Run setup twice in a disposable checkout. A cached browser
still has a path on the second run. If installation fails, the command
must exit with an error before the Chromium part starts.
