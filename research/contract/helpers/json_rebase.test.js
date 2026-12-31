import assert from 'assert';
import json_rebase from './json_rebase.js';
import json_share from './json_share.js';

// `next` and `amended`, each made from `base` as a history makes them
function rebase(base, next, amended)
{
    const shared = json_share(base);
    return json_rebase(json_share(next, shared), shared, json_share(amended, shared));
}

function assert_rebased(base, next, amended, expected)
{
    assert.deepStrictEqual(rebase(base, next, amended), {value: expected});
}

function assert_no_fit(base, next, amended)
{
    assert.strictEqual(rebase(base, next, amended), null);
}

describe('json_rebase', function () {
    it('is the amended value when the change did nothing', function () {
        assert_rebased({a: 1}, {a: 1}, {a: 2}, {a: 2});
    });
    it('is the value itself when nothing was amended', function () {
        const base = json_share({a: 1});
        const next = json_share({a: 2}, base);
        assert.strictEqual(json_rebase(next, base, base).value, next);
    });
    it('takes a field of each', function () {
        assert_rebased({len: 0, title: 'a'}, {len: 0, title: 'b'}, {len: 5, title: 'a'}, {len: 5, title: 'b'});
    });
    it('takes a field that was amended in, and loses one that was amended away', function () {
        assert_rebased({a: 1}, {a: 2}, {a: 1, b: 5}, {a: 2, b: 5});
        assert_rebased({a: 1, b: 5}, {a: 2, b: 5}, {a: 1}, {a: 2});
    });
    it('sets again a field that both have set', function () {
        assert_rebased({title: 'a'}, {title: 'b'}, {title: 'c'}, {title: 'b'});
    });
    it('takes away again a part that was amended', function () {
        assert_rebased({box: {left: 0}, n: 1}, {n: 1}, {box: {left: 5}, n: 1}, {n: 1});
        assert_rebased({box: {left: 0}}, {box: 5}, {box: {left: 5}}, {box: 5});
    });
    it('does not fit when it goes into a part that is gone', function () {
        assert_no_fit({box: {left: 0}}, {box: {left: 5}}, {});
        assert_no_fit({box: {left: 0}}, {box: {left: 5}}, {box: [0]});
        assert_no_fit({box: {left: 0}}, {box: {left: 5}}, {box: null});
    });
    it('goes into a part deep down', function () {
        const base = {doc: {rows: [{uid: 'a', box: {left: 0, top: 0}}]}};
        const next = {doc: {rows: [{uid: 'a', box: {left: 5, top: 0}}]}};
        const amended = {doc: {rows: [{uid: 'a', box: {left: 0, top: 7}}]}};
        assert_rebased(base, next, amended, {doc: {rows: [{uid: 'a', box: {left: 5, top: 7}}]}});
    });
    it('shares with the value all that the amended one left alone', function () {
        const base = json_share({rows: [{uid: 'a', left: 0}, {uid: 'b', left: 0}], title: 'one'});
        const next = json_share({rows: [{uid: 'a', left: 5}, {uid: 'b', left: 0}], title: 'one'}, base);
        const amended = json_share({rows: [{uid: 'a', left: 0}, {uid: 'b', left: 0}], title: 'two'}, base);
        const rebased = json_rebase(next, base, amended).value;
        assert.strictEqual(rebased.rows, next.rows);
        assert.ok(Object.isFrozen(rebased));
    });
});

describe('json_rebase, lists', function () {
    const a = {uid: 'a', left: 0};
    const b = {uid: 'b', left: 0};
    const c = {uid: 'c', left: 0};

    it('changes one row over another row amended', function () {
        assert_rebased([a, b], [{uid: 'a', left: 5}, b], [a, {uid: 'b', left: 0, len: 9}], [{uid: 'a', left: 5}, {uid: 'b', left: 0, len: 9}]);
    });
    it('changes the row that was amended, field by field', function () {
        assert_rebased([a, b], [a, {uid: 'b', left: 5}], [a, {uid: 'b', left: 0, len: 9}], [a, {uid: 'b', left: 5, len: 9}]);
    });
    it('does so for rows with no key, known by their place', function () {
        assert_rebased([{left: 0}, {left: 0}], [{left: 0}, {left: 5}], [{left: 0}, {left: 0, len: 9}], [{left: 0}, {left: 5, len: 9}]);
        assert_rebased([10, 15], [15, 15], [10, 20], [15, 20]);
        assert_rebased([10, 15], [15, 15], [12, 15], [15, 15]);
    });
    it('adds a row beside the one amended', function () {
        const b_amended = {uid: 'b', left: 0, len: 9};
        assert_rebased([a, b], [a, b, c], [a, b_amended], [a, b_amended, c]);
        assert_rebased([a, b], [c, a, b], [a, b_amended], [c, a, b_amended]);
        assert_rebased([a, b], [a, c, b], [a, b_amended], [a, c, b_amended]);
    });
    it('takes away the row that was amended, and another one', function () {
        const b_amended = {uid: 'b', left: 0, len: 9};
        assert_rebased([a, b, c], [a, c], [a, b_amended, c], [a, c]);
        assert_rebased([a, b, c], [b, c], [a, b_amended, c], [b_amended, c]);
        assert_rebased([a, b, c], [a, b], [a, b_amended, c], [a, b_amended]);
    });
    it('moves the row that was amended', function () {
        const b_amended = {uid: 'b', left: 0, len: 9};
        assert_rebased([a, b, c], [c, b, a], [a, b_amended, c], [c, b_amended, a]);
        assert_rebased([a, b, c], [b, c, a], [a, b_amended, c], [b_amended, c, a]);
    });
    it('changes several rows with keys over the amended one, moved or not', function () {
        const b_amended = {uid: 'b', left: 0, len: 9};
        const moved = [{uid: 'a', left: 5}, {uid: 'b', left: 5}, c];
        assert_rebased([a, b, c], moved, [a, b_amended, c], [{uid: 'a', left: 5}, {uid: 'b', left: 5, len: 9}, c]);
        const moved_around = [{uid: 'b', left: 5}, {uid: 'a', left: 5}, c];
        assert_rebased([a, b, c], moved_around, [a, b_amended, c], [{uid: 'b', left: 5, len: 9}, {uid: 'a', left: 5}, c]);
    });
    it('takes several rows amended, each with a key of its own', function () {
        const amended = [{uid: 'a', left: 0, len: 1}, {uid: 'b', left: 0, len: 2}, c];
        assert_rebased([a, b, c], [a, b], amended, [amended[0], amended[1]]);
        assert_rebased([a, b, c], [a, b, {uid: 'c', left: 5}], amended, [amended[0], amended[1], {uid: 'c', left: 5}]);
    });
    it('does not fit where rows were amended in, away or around', function () {
        assert_no_fit([a, b], [a], [a, b, c]);
        assert_no_fit([a, b], [a, {uid: 'b', left: 5}], [a]);
        assert_no_fit([a, b], [a], [b, a]);
    });
    it('is the amended list all the same when the change went elsewhere', function () {
        assert_rebased({rows: [a, b], n: 1}, {rows: [a, b], n: 2}, {rows: [b, a], n: 1}, {rows: [b, a], n: 2});
    });
    it('does not fit where two rows with no key were amended: they may have traded places', function () {
        const base = [{name: 'A', left: 0}, {name: 'B', left: 0}];
        const amended = [{name: 'b', left: 0}, {name: 'a', left: 0}];
        assert_no_fit(base, [{name: 'A', left: 0}], amended);
        assert_no_fit(base, [{name: 'A', left: 5}, {name: 'B', left: 0}], amended);
    });
    it('does not fit where two amended rows share a key', function () {
        const base = [{uid: 'x', left: 0}, {uid: 'x', left: 1}];
        assert_no_fit(base, [{uid: 'x', left: 0}], [{uid: 'x', left: 5}, {uid: 'x', left: 6}]);
    });
    it('does not fit where rows with no key came or went beside a changed one, and one was amended', function () {
        const base = [{left: 0}, {left: 1}, {left: 2}];
        const amended = [{left: 0}, {left: 1, len: 9}, {left: 2}];
        assert_no_fit(base, [{left: 5}, {left: 7}], amended);
    });
    it('does not fit where the amended row was changed for another, and the change goes into it', function () {
        assert_no_fit([a, b], [a, {uid: 'b', left: 5}], [a, {uid: 'x', left: 0}]);
    });
    it('does not fit where the change takes away a row, and another row stands there now', function () {
        assert_no_fit([0], [], [{id: 0}]);
        assert_no_fit([null], [], [{left: 3}]);
        assert_no_fit([a, b, c], [a, c], [a, {uid: 'x', left: 0}, c]);
        assert_no_fit([a, b], [a, {uid: 'y', left: 5}], [a, {uid: 'x', left: 0}]);
    });
    it('keeps a date that was amended in', function () {
        const rebased = rebase({title: 'a'}, {title: 'b'}, {title: 'a', date: new Date(5)});
        assert.strictEqual(rebased.value.date.getTime(), 5);
        assert.strictEqual(rebased.value.title, 'b');
    });
    it('brings again the row that a change put in place of the amended one', function () {
        assert_rebased([a, b], [a, {uid: 'x', left: 5}], [a, {uid: 'b', left: 0, len: 9}], [a, {uid: 'x', left: 5}]);
    });
    it('does not fit where a row stands twice and one of the two was amended', function () {
        const base = json_share([a, b, c]);
        const twice = Object.freeze([base[1], base[1], base[2]]);
        const next = json_share([{uid: 'c', left: 0}, {uid: 'b', left: 0}, {uid: 'b', left: 0}], twice);
        const amended = json_share([{uid: 'b', left: 0}, {uid: 'b', left: 0, len: 9}, {uid: 'c', left: 0}], twice);
        assert.strictEqual(json_rebase(next, twice, amended), null);
    });
});
