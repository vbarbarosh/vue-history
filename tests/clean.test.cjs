const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Only a copy of the script, in a temporary directory, with a stand-in for git.
describe('bin/clean', function () {
    let folder;

    beforeEach(function () {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'clean tests '));
        fs.mkdirSync(path.join(folder, 'bin'));
        fs.mkdirSync(path.join(folder, '.git'));
        fs.copyFileSync(path.join(__dirname, '../bin/clean'), path.join(folder, 'bin/clean'));
        fs.writeFileSync(path.join(folder, 'bin/git'), [
            '#!/bin/sh',
            'echo "$@" >> called',
            'case "$1" in',
            'rev-parse) echo "${ROOT:-$PWD}" ;;',
            'reset) echo "Restoring files"; exit "${RESET_STATUS:-0}" ;;',
            'esac',
        ].join('\n'), {mode: 0o755});
    });
    afterEach(function () {
        fs.rmSync(folder, {recursive: true, force: true});
    });

    it('refuses any argument, even --help', function () {
        for (const arg of ['--help', '-n', 'subfolder', '']) {
            const result = run([arg]);
            assert.strictEqual(result.status, 1);
            assert.match(result.stderr, /usage: clean/);
            assert.strictEqual(fs.existsSync(path.join(folder, 'called')), false);
        }
    });
    it('refuses a copy in a subfolder of a checkout', function () {
        fs.rmdirSync(path.join(folder, '.git'));
        assert.strictEqual(run().status, 1);
        assert.strictEqual(fs.existsSync(path.join(folder, 'called')), false);
    });
    it('refuses a different working tree', function () {
        assert.strictEqual(run([], {ROOT: path.dirname(folder)}).status, 1);
        assert.strictEqual(calls(), 'rev-parse --show-toplevel\n');
    });
    it('refuses a git override', function () {
        for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) {
            assert.strictEqual(run([], {[name]: folder}).status, 1);
            assert.strictEqual(fs.existsSync(path.join(folder, 'called')), false);
        }
    });
    it('keeps new files when the reset fails', function () {
        assert.strictEqual(run([], {RESET_STATUS: '3'}).status, 3);
        assert.strictEqual(calls(), 'rev-parse --show-toplevel\nreset --hard HEAD\n');
    });
    it('takes back edits before removing new and ignored files', function () {
        const result = run();
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(calls(), 'rev-parse --show-toplevel\nreset --hard HEAD\nclean -ffdx\n');
        assert.match(result.stdout, /^\[\d+:\d\d git\] Restoring files\n\[\d+:\d\d\]\n$/);
    });

    function run(args = [], extra = {}) {
        const env = {PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`, ...extra};
        return child_process.spawnSync(path.join(folder, 'bin/clean'), args, {cwd: folder, env, encoding: 'utf8'});
    }

    function calls() {
        return fs.readFileSync(path.join(folder, 'called'), 'utf8');
    }
});
