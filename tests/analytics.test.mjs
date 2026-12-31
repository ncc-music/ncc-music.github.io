import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const moduleSource = readFileSync('js/analytics.js');
const { reportModel, rankSets, setsCSV, groupSources, createDashboard } =
    await import('data:text/javascript;base64,' + moduleSource.toString('base64'));

const tracks = [{id:'a',name:'Set 01'}, {id:'b',name:'Set 02'}];
function sample(days = 7) {
    return {
        days, visits:{ today:'2026-01-03', unique:1, new:1, return:2, unknown:0, total:150 },
        daily:[{ day:'2026-01-03', event:'play_start', count:4 }],
        sets:[{ setId:'a', event:'play_start', count:4 },{ setId:'b', event:'favorite_add', count:2 }],
        totals:[{event:'visit',count:3},{event:'play_start',count:4},{event:'favorite_add',count:2}],
        likes:[{ setId:'a', count:3 },{ setId:'c', count:2 }],
        sources:[
            {event:'play_start', setId:'a', dimension:'browser', value:'Safari', count:3},
            {event:'play_start', setId:'b', dimension:'browser', value:'Safari', count:1},
            {event:'favorite_add', setId:'b', dimension:'mode', value:'App instalada', count:2}
        ], shares:[{detail:'copy',count:2}]
    };
}
test('dashboard joins historic likes, builds UTC dates across years, sorts and filters by set', () => {
    const report = reportModel(sample(), tracks);
    assert.equal(report.days.length, 7);
    assert.equal(report.days[0].day, '2025-12-28');
    assert.equal(report.days.at(-1).play_start, 4);
    assert.equal(report.totals.likes, 5);
    assert.equal(rankSets(report.sets, 'favorite_add', true)[0].name, 'Set 02');
    assert.equal(rankSets(report.sets, 'likes', true)[1].likes, 2);
    assert.equal(groupSources(report.sources, 'play_start', '').get('browser').get('Safari'), 4);
    assert.equal(groupSources(report.sources, 'play_start', 'a').get('browser').get('Safari'), 3);
    assert.equal(groupSources(report.sources, 'favorite_add', 'b').get('mode').get('App instalada'), 2);
    assert.throws(() => reportModel({days:30, totals:[]}, tracks), /actualizado/);
});
test('CSV keeps quoted names in a single cell and neutralizes formulas', () => {
    const csv = setsCSV([{name:' =SUM(1;2) "abc"',play_start:12}]);
    assert.ok(csv.includes('"\u0027 =SUM(1;2) ""abc""";"12";"0"'));
    assert.ok(csv.includes('Favoritos +'));
});

test('playing events after buffering and pause do not inflate plays, while replay counts', async () => {
    const source = readFileSync('js/sets.js','utf8');
    const events = [];
    let current = tracks[0];
    const context = vm.createContext({
        playerState:{ requestId:1 }, currentTrack: () => current, usesHostedProxy:false, clientMode: () => 'web',
        api:'/api', excludeTraffic: () => false, fetch: async (url, options) => { events.push(JSON.parse(options.body)); }
    });
    vm.runInContext('let analyticsPlayingTrack = null, analyticsPlaybackId = null;\n' +
        source.slice(source.indexOf('function recordAnalytics('), source.indexOf('function action(label,')), context);
    context.trackPlayback(); context.trackPlayback(); context.trackPlayback();
    current = tracks[1]; context.playerState.requestId++;
    context.trackEnd(); context.trackPlayback(); context.trackPlayback();
    current = tracks[0]; context.playerState.requestId++;
    context.trackPlayback(); context.trackEnd();
    await new Promise(setImmediate);
    assert.deepEqual(events.map(e => [e.event,e.setId]), [
        ['play_start','a'],['play_complete','a'],['play_start','b'],['play_start','a'],['play_complete','a']
    ]);
    assert.ok(events.every(e => e.mode === 'web'));
});

test('favorite events reflect successful local writes only, including removals', () => {
    const events = [];
    let blocked = false;
    const context = vm.createContext({
        document:{addEventListener(){}}, location:{hostname:'ncc.ar'},
        localStorage:{getItem(){},setItem(){if(blocked)throw new Error();}},
        NCCSets:{favoriteChanged(track,saved){events.push([track.id, saved]);}}
    });
    vm.runInContext(readFileSync('js/gdrive-player.js','utf8') + '\nshowMessage=()=>{};',context);
    const item = {...tracks[0],key:'music/test.flac'};
    context.toggleSetPreference(item, 'likes');
    context.toggleSetPreference(item, 'favorites');
    blocked = true;
    assert.equal(context.toggleSetPreference(item, 'favorites'),false);
    blocked = false;
    context.toggleSetPreference(item, 'favorites');
    assert.deepEqual(events, [['a',true],['a',false]]);
});

// Lightweight DOM for the admin module, without dependencies or a running browser.
class Element {
    constructor(tag) {
        this.tag = tag;
        this.children = [];
        this.style = {};
        this.events = {};
        this.classList = {add(){}, remove(){}};
    }
    setAttribute(k, v) { this[k] = v; }
    addEventListener(k, fn) { this.events[k] = fn; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    get lastElementChild() { return this.children.at(-1); }
    add(option) { this.append(option); }
    showModal() { this.open = true; }
    find(name) {
        if (this.tag === name || this.className?.split(' ').includes(name)) return this;
        for (const child of this.children) {
            const hit = child.find?.(name);
            if (hit) return hit;
        }
    }
}
test('period changes ignore stale responses and ranking and source controls rerender', async t => {
    t.after(() => { delete globalThis.document; delete globalThis.Option; });
    globalThis.document = {createElement: tag => new Element(tag)};
    globalThis.Option = class { constructor(label,value) { this.textContent = label; this.value = value; } };
    const dialog = new Element('dialog'), pending = new Map();
    const dashboard = createDashboard(dialog, path => new Promise(resolve => pending.set(path, resolve)));
    const first = dashboard.open(tracks);
    const second = dialog.find('metrics-periods').children[2].events.click();
    const report = sample(30);
    report.manifesto = { likes:5, views:{en:2,es:3}, switches:{en:1,es:0}, shares:[{detail:'telegram',count:1}] };
    report.totals.push({event:'manifesto_view',count:5},{event:'manifesto_share',count:1},{event:'manifesto_like_add',count:2});
    report.daily.push({day:'2026-01-03',event:'manifesto_view',count:5});
    report.sources.push({event:'manifesto_view',setId:'',dimension:'mode',value:'Navegador',count:5});
    pending.get('/admin/analytics?days=30')(report);
    await second;
    pending.get('/admin/analytics?days=7')(sample());
    await first;
    assert.equal(dialog.find('metrics-bars')?.children.length, 30);
    dialog.find('analytics-summary').children[3].events.click();
    assert.equal(dialog.find('metrics-chart').find('h3').textContent, 'Favoritos añadidos por día');
    dialog.find('thead').children[0].children[6].find('button').events.click();
    assert.equal(dialog.find('tbody').find('th').children[1], 'Set 02');
    const [type, selector] = dialog.find('metrics-filters').children;
    type.value = 'favorite_add';
    selector.value = 'b';
    selector.events.change();
    assert.equal(dialog.find('metrics-group').find('b').textContent, '2');
    selector.value = 'a';
    selector.events.change();
    assert.match(dialog.find('metrics-groups').find('metrics-empty').textContent, /Sin registros/);
    const tabs = dialog.find('metrics-sections').children;
    tabs[1].events.click();
    assert.equal(dialog.find('metrics-chart').find('h3').textContent, 'Aperturas por día');
    assert.equal(dialog.find('metrics-bars').children.length, 30);
    assert.equal(dialog.find('analytics-summary').children[2].find('small').textContent, '5 vigentes · 0 retiros');
    assert.equal(dialog.find('metrics-language-list').find('b').textContent, '2');
    assert.equal(dialog.find('metrics-destinations').find('span').textContent, 'Telegram');
    assert.equal(dialog.find('metrics-group').find('b').textContent, '5');
    assert.equal(dialog.find('metrics-filters').children[1].hidden, true);
    assert.equal(dialog.find('metrics-ranking'), undefined);
    tabs[0].events.click();
    assert.equal(dialog.find('metrics-destinations').find('span').textContent, 'Copiar enlace');
    assert.ok(dialog.find('metrics-ranking'));
    dialog.events.close();
    assert.equal(dialog.find('analytics-content').children.length, 0);
});

test('Manifesto counts entries, actual language changes and one visible ending per opening', async () => {
    const source = readFileSync('js/sets.js','utf8'), events = [], observers = [];
    const es = {hidden:true}, copies = [new Element('button'),new Element('button')];
    for (const button of copies) {
        const label = new Element('span');
        button.querySelector = () => label;
    }
    const context = vm.createContext({
        api:'/api', excludeTraffic: () => false, usesHostedProxy:false, socialLikes: new Set(), pendingLikes:new Set(), clientMode: () => 'web',
        document: { querySelectorAll: selector => selector === '[data-like-manifesto]' ? copies : [], querySelector: () => ({}) },
        $: id => id === 'manifesto-es' ? es : null, visitSource: () => 'google',
        fetch: async (url, options) => events.push(JSON.parse(options.body)),
        request: async (url, options) => {
            assert.equal(url,'/manifesto/likes');
            if (!options) return {count:4};
            const {liked} = JSON.parse(options.body);
            return {count:liked ? 5 : 4, liked};
        },
        localStorage:{getItem: () => 'visitor',setItem(){}},
        IntersectionObserver:class { constructor(fn){ observers.push(fn); } observe(){} disconnect(){} }
    });
    vm.runInContext(source.slice(source.indexOf('function recordAnalytics('),source.indexOf('function communityVisitor(')) +
        '\nglobalThis.like = () => toggleLike(manifesto)', context);
    context.updateManifesto(true,true);
    context.updateManifesto(true);
    context.updateManifesto(true);
    es.hidden = false;
    context.updateManifesto(true);
    context.updateManifesto(true);
    observers[0]([{isIntersecting:false}]);
    observers[0]([{isIntersecting:true}]);
    observers[0]([{isIntersecting:true}]);
    context.recordManifesto('share','copy');
    await context.like();
    for (const button of copies) {
        assert.equal(button['aria-pressed'],'true');
        assert.equal(button.querySelector().textContent,5);
    }
    await context.like();
    assert.ok(copies.every(button => button['aria-pressed']==='false' && button.querySelector().textContent===4));
    context.updateManifesto(false);
    context.updateManifesto(true);
    observers[0]([{isIntersecting:true}]);
    await new Promise(setImmediate);
    assert.deepEqual(events.map(item => [item.event,item.language]), [
        ['manifesto_view','en'], ['manifesto_language','es'], ['manifesto_end','es'],
        ['manifesto_share','es'], ['manifesto_view','es']
    ]);
    assert.equal(events[0].source,'google');
    assert.equal(events.at(-1).source,'internal');
    assert.equal(events[3].detail,'copy');
    assert.ok(events.every(item => !item.setId));
});

test('daily IP charts distinguish first visits, known networks and listener coverage', async t => {
    const data = sample();
    data.visits = { ...data.visits, unique:3, new:2, started:'2025-12-30' };
    data.audience = { listeners:1, listeningSince:'2026-01-02', daily:[
        { day:'2026-01-02', event:'unique', count:2 }, { day:'2026-01-02', event:'new', count:2 },
        { day:'2026-01-03', event:'unique', count:3 },
        ...['2026-01-02','2026-01-03'].map(day => ({day, event:'listeners', count:1}))
    ] };
    const model = reportModel(data, tracks);
    assert.equal(model.totals.known, 1);
    assert.equal(model.totals.listeners, 1);
    assert.equal(model.days.at(-1).known, 3);
    assert.equal(model.days[0].new, null);
    assert.equal(model.days.at(-3).listeners, null);
    t.after(() => { delete globalThis.document; delete globalThis.Option; });
    globalThis.document = { createElement: tag => new Element(tag) };
    globalThis.Option = class {};
    const dialog = new Element('dialog');
    await createDashboard(dialog, async path => {
        assert.equal(path, '/admin/analytics?days=7');
        return data;
    }).open(tracks);
    assert.equal(dialog.find('metrics-chart').find('h3').textContent, 'Redes nuevas por día');
    const cards = dialog.find('analytics-summary').children;
    assert.deepEqual(cards.slice(0,4).map(card => card.find('strong').textContent), ['3','2','1','1']);
    cards[3].events.click();
    assert.match(dialog.find('metrics-bars').children[0].title, /Sin datos/);
    await dialog.find('metrics-periods').children[1].events.click();
    assert.equal(dialog.find('metrics-chart').find('h3').textContent, 'Oyentes únicos por día');
});
