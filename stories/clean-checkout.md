# A request for help must leave the checkout alone

I have an edited file, a new file and an ignored build. I want to know
what the cleanup command does.

1. Run `git status --short --ignored`.
2. Run `bin/clean --help`. It prints the usage and exits with status 1.
3. Check the status again. All three files must still be there.

**With no argument the command deletes all uncommitted work**, including
staged changes, ignored files and nested repositories. Use a disposable
clone. A missing checkout root, a redirected working tree or a failed
reset must stop the command before it removes untracked files.

[The tests](../tests/clean.test.cjs) use a copy and a stand-in for Git.
Run them with `npm test`. They check the command order and reject a typo,
an empty argument and a checkout pointing elsewhere.
