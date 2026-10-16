const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
function setup({ radioEnabled = false } = {}) {
    const elements = new Map();
    const element = () => ({ textContent: '', hidden: false, disabled: false, value: 0, innerHTML: '', style: { setProperty() {} }, setAttribute() {}, classList: { toggle() {} } });
    const document = { addEventListener() {}, body: { dataset: {} }, getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); }, querySelectorAll() { return []; }, querySelector() { return null; } };
    const audio = { src: '', paused: true, currentTime: 0, duration: 100, pause() { this.paused = true; }, async play() { this.paused = false; }, getAttribute() { return this.src; }, removeAttribute() { this.src = ''; }, load() {} };
    const context = vm.createContext({ document, navigator: {}, location: { hostname: 'ncc.ar', origin: 'https://ncc.ar', href: 'https://ncc.ar/', hash: '' }, window: {}, URL, AbortController, console, setTimeout: () => 1, clearTimeout() {}, fetch: async () => { throw new Error('offline'); } });
    const source = fs.readFileSync('js/gdrive-player.js', 'utf8');
    const configuredSource = radioEnabled ? source.replace("id: 'radio', enabled: false", "id: 'radio', enabled: true") : source;
    vm.runInContext(configuredSource + '\nglobalThis.app = { playerState, normalizeR2Playlist, radioQueue, playTrack, playTrackAndExpand, previewTrackInExpandedPlayer, nextTrack, startRadio, startPlayback, selectTrack, loadCatalogue, route, safeMediaUrl, syncPlaybackUI }; resetWaveform = () => {}; loadWaveform = () => {}; renderCatalogue = () => {}; loadPlaylistDurations = () => {};', context);
    context.fakeAudio = audio; vm.runInContext('audio = fakeAudio;', context);
    const state = context.app.playerState;
    state.playlists.forEach(p => { p.tracks = [0, 1].map(i => ({ name: `${p.title} ${i}`, artist: 'NCC', url: `https://audio.example/${p.id}/${i}.flac`, duration: 100, playlistId: p.id, playlistTitle: p.title, cover: 'cover.jpg', format: 'FLAC' })); });
    return { context, app: context.app, state, audio, elements };
}
test('radio loops only its own tracks in both directions', async () => {
    const { app, state } = setup({ radioEnabled: true });
    await app.playTrack('radio', 0);
    app.nextTrack(-1);
    assert.equal(state.activePlaylistId, 'radio'); assert.equal(state.currentTrackIndex, 1);
    app.nextTrack();
    assert.equal(state.activePlaylistId, 'radio'); assert.equal(state.currentTrackIndex, 0);
    assert.equal(state.radio, true);
    assert.deepEqual(Array.from(app.radioQueue(), q => q.playlistId), ['radio', 'radio']);
});
test('starting radio switches away from DJ sets; selecting TECHNO exits radio', async () => {
    const { app, state } = setup({ radioEnabled: true });
    await app.playTrack('techno-freaks', 1);
    app.startRadio();
    assert.equal(state.activePlaylistId, 'radio'); assert.equal(state.radio, true);
    await app.playTrack('techno-freaks', 0);
    app.nextTrack();
    assert.equal(state.activePlaylistId, 'techno-freaks'); assert.equal(state.radio, false);
});
test('empty radio stays disabled even when DJ collections contain sets', () => {
    const { app, state, elements } = setup({ radioEnabled: true });
    state.playlists.find(p => p.id === 'radio').tracks = [];
    app.syncPlaybackUI(); app.startRadio();
    assert.equal(elements.get('radio-button').disabled, true);
    assert.equal(state.radio, false);
    assert.equal(state.activePlaylistId, 'techno-freaks');
});
test('radio route isolates catalogue and hides DJ filters, sets defaults to TECHNO', () => {
    const { app, context, state, elements } = setup({ radioEnabled: true });
    context.location.hash = '#radio'; app.route();
    assert.equal(state.filter, 'radio'); assert.equal(elements.get('collection-filters').hidden, true);
    context.location.hash = '#sets'; app.route();
    assert.equal(state.filter, 'techno-freaks'); assert.equal(elements.get('collection-filters').hidden, false);
});
test('opening the CARDÚ collection keeps SETS above the banner and CARDÚ in the player', async () => {
    const { app, context, state, elements } = setup();
    context.location.hash = '#techno-freaks'; app.route();
    assert.equal(elements.get('page-title').textContent, 'SETS');
    assert.equal(state.filter, 'techno-freaks');
    await app.playTrack('techno-freaks', 0);
    assert.equal(elements.get('track-artist').textContent, 'CARDÚ');
});
test('a rejected play request leaves a stopped player with a retry message', async () => {
    const { app, audio, state, elements } = setup();
    audio.play = async () => { throw Object.assign(new Error('blocked'), { name: 'NotAllowedError' }); };
    await app.playTrack('techno-freaks', 0);
    assert.equal(state.isPlaying, false);
    assert.match(elements.get('player-message').textContent, /Tocá reproducir/);
    assert.equal(elements.get('play-button').disabled, false);
});
test('an old rejected request cannot overwrite the newly selected track', async () => {
    const { app, audio, state, elements } = setup(); let reject;
    audio.play = () => new Promise((_, r) => { reject = r; });
    const pending = app.playTrack('techno-freaks', 0);
    app.selectTrack('techno-freaks', 1);
    reject(new Error('old failure')); await pending;
    assert.equal(state.activePlaylistId, 'techno-freaks'); assert.equal(elements.get('player-message').textContent, '');
});
test('catalogue rejects unsafe media URLs and preserves real names', () => {
    const { app, state } = setup();
    const tracks = app.normalizeR2Playlist({ tracks: [{ name: '<b>My set</b>', url: 'https://audio.example/set.flac' }, { name: 'Unsafe', url: 'javascript:alert(1)' }] }, state.playlists[0]);
    assert.equal(tracks.length, 1); assert.equal(tracks[0].name, '<b>My set</b>'); assert.equal(tracks[0].format, 'FLAC');
});
test('offline catalogue keeps radio disabled without a false playback state', async () => {
    const { app, state, elements } = setup();
    state.playlists.forEach(p => { p.tracks = []; });
    await app.loadCatalogue();
    assert.equal(state.isPlaying, false); assert.equal(elements.get('radio-button').disabled, true);
    assert.equal(state.playlists.every(p => p.error), true);
});
test('navigation and collection filters do not replace the playing set', async () => {
    const { app, state, context, audio } = setup();
    await app.playTrack('techno-freaks', 1, true); audio.currentTime = 52;
    context.location.hash = '#chill-out'; app.route();
    assert.equal(state.filter, 'techno-freaks'); assert.equal(state.activePlaylistId, 'techno-freaks');
    assert.equal(state.radio, false); assert.equal(audio.currentTime, 52);
});

test('playlist play starts the selected set and opens the expanded player', async () => {
    const { app, state, context, audio } = setup();
    const track = state.playlists.find(p => p.id === 'techno-freaks').tracks[1];
    let expanded;
    context.window.NCCSets = { expand: (trigger, selected) => { expanded = { trigger, selected }; } };
    const trigger = { id: 'row-play' };
    await app.playTrackAndExpand('techno-freaks', 1, track, trigger);
    assert.equal(state.currentTrackIndex, 1);
    assert.equal(audio.paused, false);
    assert.equal(expanded.trigger, trigger);
    assert.equal(expanded.selected.url, track.url);
});

test('selecting another set while one plays previews it without opening a detail page or replacing playback', async () => {
    const { app, state, context, audio } = setup();
    await app.playTrack('techno-freaks', 0);
    state.isPlaying = true;
    const playlist = state.playlists.find(p => p.id === 'techno-freaks');
    const playing = playlist.tracks[0];
    const preview = playlist.tracks[1];
    const calls = { expanded: null, opened: 0, collapsed: 0 };
    context.window.NCCSets = {
        expand: (trigger, track) => { calls.expanded = { trigger, track }; },
        open: () => { calls.opened++; },
        collapse: () => { calls.collapsed++; }
    };
    const trigger = { id: 'track-title' };
    app.previewTrackInExpandedPlayer('techno-freaks', 1, preview, trigger);
    assert.equal(state.currentTrackIndex, 0);
    assert.equal(audio.paused, false);
    assert.equal(playlist.tracks[state.currentTrackIndex], playing);
    assert.equal(calls.expanded.trigger, trigger);
    assert.equal(calls.expanded.track, preview);
    assert.equal(calls.opened, 0);
    assert.equal(calls.collapsed, 0);
});

test('NCC logo motion follows playback, buffering and pause without changing its image', () => {
    const { app, state, context } = setup();
    const logo = context.document.getElementById('now-cover');
    logo.src = 'assets/player-cover.png';
    app.selectTrack('techno-freaks', 0);
    assert.equal(logo.src, 'assets/player-cover.png');
    state.isPlaying = true;
    state.isBuffering = false;
    app.syncPlaybackUI();
    assert.equal(context.document.body.dataset.playing, 'true');
    state.isBuffering = true;
    app.syncPlaybackUI();
    assert.equal(context.document.body.dataset.playing, 'false');
    state.isBuffering = false;
    state.isPlaying = false;
    app.syncPlaybackUI();
    assert.equal(context.document.body.dataset.playing, 'false');
});
