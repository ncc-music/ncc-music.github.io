const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const src = fs.readFileSync('js/sets.js', 'utf8');
const section = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));

function setup(path) {
    const track = { key: 'mix.flac', slug: 'mix' };
    const entries = [{ url: new URL(path, 'https://ncc.ar'), state: null }];
    let index = 0;
    const history = {
        get state() { return entries[index].state; },
        pushState(state, _, path) {
            const url = path ? new URL(path, ctx.location) : ctx.location;
            entries.splice(++index, Infinity, { url, state });
            ctx.location = url;
        },
        replaceState(state) { entries[index].state = state; },
        back() { go(-1); }
    };
    const noop = () => {};
    const elem = { focus:noop, setAttribute:noop, pause:noop, style:{removeProperty:noop}, classList:{add:noop,remove:noop} };
    const ctx = vm.createContext({
        history, location:entries[0].url, tracklistQuery:'search', nowPlayerOpen:false, detailTrack:null,
        communityRequest:0, document:{ body:elem }, window:{scrollY:111, NCCDetailWaveform:{dispose:noop}},
        $:id => id === 'sets-section' ? {hidden:ctx.location.hash !== '#sets'} : elem,
        allTracks:()=>[track], renderNowPlayer:noop, recordAnalytics:noop, resetNowPlayerSwipe:noop,
        navigate:(path, state)=>history.pushState(state,'',path), route:()=>ctx.routes++, routes:0,
        el:(_, cls, text)=>({text,addEventListener:(_,handler)=>ctx.click=handler}),
        root:{append:link=>ctx.link=link}
    });
    vm.runInContext(section('function openSet(', 'function playSet(')
        + section("let playerOrigin = ''", 'const originalRoute = route')
        + 'function showReturnLink() {' + section('const fromTracklists = history.state?.fromTracklists;', 'root.append(back);')
        + 'root.append(back);}', ctx);
    function go(delta) {
        index += delta;
        ctx.location = entries[index].url;
        ctx.onPlayerHistoryChange();
    }
    return {ctx, track, history, go, backLink() { ctx.showReturnLink(); ctx.click({preventDefault:noop}); }};
}

test('browser Back closes the expanded player without rerouting Sets, including after Forward', () => {
    const {ctx,track,history,go} = setup('/#sets');
    ctx.openNowPlayer(null,track);
    history.back();
    assert.equal(ctx.nowPlayerOpen,false);
    assert.equal(ctx.location.hash,'#sets');
    go(1);
    assert.equal(ctx.nowPlayerOpen,true);
    ctx.closeNowPlayer();
    assert.equal(ctx.nowPlayerOpen,false);
    assert.equal(ctx.routes,0);
    assert.equal(history.state,null);
});

for (const hash of ['#sets','#tracklists']) {
    test('minimizing on a detail page preserves its return to ' + hash, () => {
        const {ctx,track,history,backLink} = setup('/' + hash);
        ctx.openSet(track);
        ctx.openNowPlayer(null,track);
        ctx.closeNowPlayer();
        assert.equal(ctx.location.pathname,'/set/mix');
        backLink();
        assert.equal(ctx.link.href,'/' + hash);
        assert.equal(ctx.location.hash,hash);
        if (hash === '#tracklists') assert.equal(history.state.tracklistScroll,111);
    });
}

test('a shared set without a referring page links back to Sets', () => {
    const {ctx,backLink} = setup('/set/mix');
    backLink();
    assert.equal(ctx.link.text,'← Sets');
    assert.equal(ctx.location.hash,'#sets');
});
