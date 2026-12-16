const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync('js/tracklist-search.js', 'utf8'), context);
const { normalize, search } = context.window.NCCTracklistSearch;
const tracks = [
    { name: 'Sesión Ácida', date: '2026-09-20', published: true, playlistId: 'techno-freaks', tracklist: ['01. Sasha — Xpander', '02. Digweed — Heaven Scent (Remix)'] },
    { name: 'Older Set', date: '2025-01-01', published: true, playlistId: 'techno-freaks', tracklist: ['Sasha — Belfunk'] },
    { name: 'Draft', date: '2027-01-01', published: false, playlistId: 'techno-freaks', tracklist: ['Sasha — Hidden'] }
];

test('tracklist search ignores case and accents and keeps words within one entry', () => {
    assert.equal(normalize('  SESIÓN   Ácida '), 'sesion acida');
    assert.equal(search(tracks, 'sasha xpander').matchCount, 1);
    assert.equal(search(tracks, 'sasha heaven').sets.length, 0);
});

test('tracklist search groups every appearance by set and supports set metadata', () => {
    const appearances = search(tracks, 'sasha');
    assert.equal(appearances.sets.length, 2);
    assert.equal(appearances.matchCount, 2);
    const bySet = search(tracks, 'sesion acida');
    assert.equal(bySet.sets.length, 1);
    assert.equal(bySet.sets[0].matches.length, 2);
});

test('archive groups by calendar month and keeps the original track numbers when filtered', () => {
    const src = fs.readFileSync('js/sets.js', 'utf8');
    const fragment = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
    const el = (tag, className, textContent) => ({
        tag, className, textContent, children: [], dataset: {}, classList: { add() {} },
        setAttribute() {}, addEventListener() {},
        append(...items) { this.children.push(...items); },
        replaceChildren() { this.children = []; }
    });
    const root = el('div');
    const archive = [
        ...tracks,
        { ...tracks[1], date: '2026-09-01', name: 'First' },
        { ...tracks[1], date: '', name: 'Undated', available: false }
    ];
    const view = vm.createContext({
        window: context.window, $: () => root, allKnownTracks: () => archive,
        admin: false, el, action: () => el('button'), syncSocial() {},
        document: { createTextNode: text => text }, tracklistQuery: ''
    });
    vm.runInContext([
        fragment('function appendHighlighted(', 'function buildCard('),
        fragment('const archiveMonth =', 'function renderNowPlayer('),
        'renderTracklists();'
    ].join('\n'), view);
    const months = () => root.children[0].children.filter(x => x.tag === 'h3').map(x => x.textContent);
    const records = () => root.children[0].children.filter(x => x.tag === 'details');
    assert.deepEqual(months(), ['septiembre 2026', 'enero 2025', 'Sin fecha']);
    assert.equal(records().length, 4);
    assert.equal(records()[0].children[0].children[0].dateTime, '2026-09-20');
    assert.equal(records().at(-1).children[0].children[0].textContent, '1 track');
    assert.equal(records()[0].open, false);
    view.tracklistQuery = 'heaven';
    view.renderTracklists();
    assert.deepEqual(months(), ['septiembre 2026']);
    assert.equal(records().length, 1);
    assert.equal(records()[0].open, true);
    assert.equal(records()[0].children[1].children[0].children[0].value, 2);
    assert.equal(root.children.at(-1).className, 'tracklist-search');
});
