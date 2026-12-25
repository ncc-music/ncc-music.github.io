const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');

test('direct links select the requested published set without autoplay', () => {
    const source = readFileSync('js/gdrive-player.js', 'utf8');
    const context = vm.createContext({ document: { addEventListener() {} }, URL, window: {},
        location: { hostname: 'ncc.ar', pathname: '/set/wick-friends/' } });
    vm.runInContext(source + `
        selectTrack = (id, index) => id + '/' + index;
        playerState.playlists = [
            {id:'first', tracks:[{slug:'raw'}, {slug:'draft', published:false}]},
            {id:'sets', tracks:[{slug:'other'}, {slug:'wick-friends'}]}
        ];
        globalThis.select = () => selectInitialTrack(playerState.playlists[0]);
    `, context);
    assert.equal(context.select(), 'sets/1');
    for (const path of ['/', '/set/draft', '/set/missing']) {
        context.location.pathname = path;
        assert.equal(context.select(), 'first/0');
    }
});
