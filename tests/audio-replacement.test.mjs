import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { database } from './helpers/database.mjs';
import { previewAudio } from '../scripts/preview-audio.mjs';

const source = readFileSync('cloudflare-worker.js', 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const client = readFileSync('js/sets.js', 'utf8');
const origin = 'https://admin.ncc.ar';
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign','verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
jwk.kid = 'test';
const domain = 'audio-test.cloudflareaccess.com';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const message = encode({ alg: 'RS256', kid: jwk.kid }) + '.' + encode({ iss: 'https://' + domain, aud: ['test'], email: 'test@example.com', exp: Math.floor(Date.now()/1000)+600 });
const token = message + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(message))).toString('base64url');

async function setup(t) {
    t.mock.method(globalThis, 'fetch', async url => {
        assert.equal(url, 'https://' + domain + '/cdn-cgi/access/certs');
        return Response.json({ keys: [jwk] });
    });
    const entries = ['Mix', 'Mix!'].map((name, i) => ({
        key: 'techno-freaks/' + name + '.flac', uploaded: new Date(1700000000000 + i * 1000),
        customMetadata: { title: name, artist: 'CARDÚ', extra: 'preserved' }, size: 512
    }));
    const media = new Map();
    const bucket = { ...previewAudio(entries, media), list: async ({ prefix }) => ({ objects: entries.filter(e => e.key.startsWith(prefix)) }) };
    const env = { SITE_DB: database(), MY_BUCKET: bucket, ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: 'test', ADMIN_EMAIL: 'test@example.com', ALLOWED_ORIGINS: origin };
    function call(path, method = 'GET', body, headers = {}) {
        const binary = body instanceof Uint8Array;
        return worker.fetch(new Request(origin + '/api' + path, { method, headers: {
            Origin: origin, 'Cf-Access-Jwt-Assertion': token,
            'Content-Type': binary ? 'application/octet-stream' : 'application/json',
            ...(binary ? { 'Content-Length': String(body.length) } : {}), ...headers
        }, body: binary ? body : JSON.stringify(body) }), env);
    }
    const tracks = async () => (await (await call('/admin/sets')).json()).tracks;
    const [first] = await tracks();
    const path = '/admin/sets/' + first.id + '/audio';
    return { call, tracks, path, first, db: env.SITE_DB.db, entries, media, bucket };
}
const params = { format: 'flac', previous: '', duration: 4600, size: 512, peaks: Array(100).fill(.8) };
const part = Buffer.alloc(params.size);
part.write('fLaC');

test('replacement changes only audio, duration and waveform, retaining drafts, aliases and community', async t => {
    const { call, tracks, first, db, entries, media, path } = await setup(t);
    db.prepare(`INSERT INTO sets(id,audio_key,title,slug,date,notes,tracklist,tags,sort_order,published,animation_poster_key,animation_video_key,peaks)
        VALUES (?,?, 'Custom','custom','2026-11-12','Test','["Intro"]','["live"]',1,0,'poster.png','video.mp4','[0.1]')`).run(first.id, first.key);
    db.prepare("INSERT INTO set_slug_aliases VALUES ('legacy',?)").run(first.id);
    db.prepare("INSERT INTO likes VALUES (?,'visitor')").run(first.id);
    db.prepare("INSERT INTO comments (id,set_id,visitor_id,body,position_seconds) VALUES ('c1',?,'visitor','Track',185)").run(first.id);
    db.prepare("INSERT INTO analytics_daily(day,event,set_id,count) VALUES ('2026-12-19','play_start',?,89)").run(first.id);
    const before = await tracks(), original = before.find(item => item.id === first.id);
    const metadata = db.prepare('SELECT * FROM sets').get();
    let previous = '';
    for (const duration of [3600, 3700]) {
        const { revision } = await (await call(path, 'POST', { ...params, duration, previous })).json();
        assert.ok(revision);
        const session = path + '/' + revision;
        assert.equal((await call(session + '/1', 'PUT', part)).status, 200);
        assert.equal((await tracks()).find(item => item.id === first.id).audioRevision, previous);
        assert.equal((await call(session, 'POST')).status, 200);
        const after = await tracks(), item = after.find(item => item.id === first.id);
        assert.deepEqual(after.map(t => t.id), before.map(t => t.id));
        assert.deepEqual(item, { ...original, audioRevision: revision, duration, peaks: params.peaks,
            url: original.url + '?v=' + revision, waveformUrl: original.waveformUrl + '?v=' + revision });
        assert.deepEqual(db.prepare('SELECT * FROM sets').get(), metadata);
        assert.equal(db.prepare('SELECT set_id FROM set_slug_aliases').get().set_id, first.id);
        assert.equal((await (await call('/sets')).json()).tracks.some(item => item.id === first.id), false);
        assert.equal(db.prepare("SELECT count FROM analytics_daily WHERE set_id = ? AND event = 'play_start'").get(first.id).count, 89);
        assert.equal(db.prepare('SELECT position_seconds FROM comments WHERE set_id = ?').get(first.id).position_seconds, 185);
        assert.equal(entries[0].customMetadata.extra, 'preserved');
        assert.deepEqual(readFileSync(media.get(first.key).path), part);
        assert.equal((await call(session, 'POST')).status, 409);
        assert.equal((await call(path, 'POST', params)).status, 409);
        previous = revision;
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM set_audio_revisions').get().count, 1);
});

test('invalid, unauthorized, truncated, failed and cancelled uploads leave the previous audio intact', async t => {
    const { call, path, tracks, bucket, media } = await setup(t);
    const before = await tracks();
    assert.equal((await call(path, 'POST', params, { 'Cf-Access-Jwt-Assertion': '' })).status, 401);
    assert.equal((await call(path, 'POST', params, { Origin: 'https://other.example' })).status, 403);
    for (const wrong of [{ format:'mp3' }, { size:0 }, { peaks:null }, { duration:-1 }]) {
        assert.equal((await call(path, 'POST', { ...params, ...wrong })).status, 400);
    }
    const session = path + '/' + (await (await call(path, 'POST', params)).json()).revision;
    assert.equal((await call(session + '/1', 'PUT', Buffer.alloc(part.length))).status, 400);
    assert.equal((await call(session + '/1', 'PUT', part.subarray(0, 128))).status, 400);
    assert.equal((await call(session + '/2', 'PUT', part)).status, 400);
    assert.equal((await call(session, 'POST')).status, 409);
    assert.equal((await call(session + '/1', 'PUT', part)).status, 200);
    const resume = bucket.resumeMultipartUpload;
    bucket.resumeMultipartUpload = (...args) => ({ ...resume(...args), complete: async () => { throw new Error('storage offline'); } });
    assert.equal((await call(session, 'POST')).status, 503);
    assert.equal((await call(session, 'DELETE')).status, 200);
    assert.equal((await call(session, 'POST')).status, 409);
    assert.deepEqual(await tracks(), before);
    assert.equal(media.size, 0);
});

test('client retries a failed block, replaces an unedited set once and rejects a racing upload', async t => {
    const { call, path, tracks, media, first, db } = await setup(t);
    const before = await tracks();
    const other = path + '/' + (await (await call(path, 'POST', params)).json()).revision;
    await call(other + '/1', 'PUT', part);
    const file = new File([part, Buffer.alloc(8 * 1024 * 1024, 7)], 'corrected.FLAC');
    const blocks = [];
    const context = vm.createContext({
        api: '/api', Blob, URL, AbortSignal, setTimeout: fn => fn(),
        readAudioDuration: async () => params.duration, analyzeFLAC: async () => params.peaks,
        fetch: async (url, { method, body }) => {
            if (method === 'PUT') {
                blocks.push(body.size);
                if (blocks.length === 1) return Response.json({}, { status: 503 });
                assert.deepEqual(await tracks(), before);
            }
            return call(url.slice(4), method, body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body && JSON.parse(body));
        }
    });
    vm.runInContext(client.slice(client.indexOf('async function sendAudio('), client.indexOf('function setupAudioReplacement(')), context);
    const updated = await context.uploadAudio({ ...first, format: 'FLAC' }, file, new AbortController().signal, () => {});
    assert.deepEqual(blocks, [8388608,8388608,512]);
    assert.deepEqual(readFileSync(media.get(first.key).path), Buffer.from(await file.arrayBuffer()));
    assert.equal((await call(other, 'POST')).status, 409);
    const after = await tracks();
    assert.deepEqual(after.map(t => t.slug), before.map(t => t.slug));
    assert.equal(after[0].audioRevision, updated.audioRevision);
    assert.equal(after[0].size, file.size);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sets').get().count, 0);
});

test('local WAV analysis reads PCM in blocks, reports progress and rejects truncated data', async () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync('js/waveform-stream.js', 'utf8'), context);
    const pcm = Buffer.alloc(44 + 3 * 300000);
    pcm.write('RIFF'); pcm.write('WAVEfmt ', 8);
    pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(24, 34);
    pcm.write('data', 36); pcm.writeUInt32LE(pcm.length - 44, 40);
    pcm.writeIntLE(-4000000, 44, 3); pcm.writeIntLE(2000000, pcm.length - 3, 3);
    const signal = new AbortController().signal, progress = [];
    const peaks = await context.analyzeWAV(new Blob([pcm]), signal, value => progress.push(value));
    assert.equal(peaks.length, 1400);
    assert.equal(peaks[0], 1); assert.equal(peaks.at(-1), .5);
    assert.equal(progress.length, 2); assert.equal(progress.at(-1), 100);
    await assert.rejects(context.analyzeWAV(new Blob([pcm.subarray(0, 60)]), signal, () => {}), /incompleto/);
});

test('the dedicated editor action keeps pending fields separate and can cancel before committing', async () => {
    const nodes = new Map();
    function $(id) {
        if (!nodes.has(id)) nodes.set(id, { addEventListener(type, fn) { this[type] = fn; } });
        return nodes.get(id);
    }
    const track = { available: true, format: 'FLAC', id: 'set', name: 'Original' };
    const editor = $('edit-dialog');
    editor.querySelector = $;
    const context = vm.createContext({
        $, editorTrack: track, admin: true, AbortController, window: { NCCStudio: {} },
        loadCatalogue: async () => {}, uploadAudio: async (_, file, signal) => new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
        })
    });
    vm.runInContext(client.slice(client.indexOf('function setupAudioReplacement('), client.indexOf('function editSet(')), context);
    context.setupAudioReplacement(editor);
    $('edit-title').value = 'Unsubmitted edit';
    const input = $('replacement-file'), replace = $('replace-audio');
    let opened = false;
    input.click = () => { opened = true; };
    $('choose-audio').click();
    assert.equal(opened, true);
    input.files = [new File([part], 'bad.wav')]; input.change();
    assert.equal(replace.disabled, true);
    input.files = [new File([part], 'corrected.flac')]; input.change();
    assert.equal(replace.disabled, false);
    assert.equal($('save-set').disabled, true);
    const pending = replace.click();
    $('cancel-audio').click();
    await pending;
    assert.equal($('save-set').disabled, false);
    assert.equal(track.audioRevision, undefined);
    context.uploadAudio = async () => ({ audioRevision: 'new' });
    input.change(); await replace.click();
    assert.equal(track.audioRevision, 'new');
    assert.equal(track.name, 'Original');
    assert.equal($('edit-title').value, 'Unsubmitted edit');
    assert.equal($('save-set').disabled, false);
});

test('Admin dashboard combines category, track search and status, and recovers after a failed save', async () => {
    function el(tag,cls,textContent) {
        return {tag,cls,textContent,dataset:{},children:[],options:[],events:{},isConnected:true,
            append(...nodes){this.children.push(...nodes);},add(option){this.options.push(option);},
            addEventListener(name,fn){this.events[name]=fn;},setAttribute(name,val){this[name]=val;},focus(){}};
    }
    const adminTracks = [
        {id:1,name:'Mix',tracklist:['Ácido'],available:true,published:true,tags:['DEEP']},
        {id:2,name:'Set',tracklist:[],available:true,published:false,tags:['TECHNO']}
    ];
    const ctx = vm.createContext({el,Option:class {},adminTracks,admin:true,
        request:async()=>{throw new Error('Sin conexión');}});
    vm.runInContext(client.slice(client.indexOf('const setAlbums ='),client.indexOf('function editSet(')) +
        client.slice(client.indexOf('const adminFilters ='),client.indexOf('function renderAdminPanel(')),ctx);
    const root = el('section');
    ctx.adminCatalogue(root);
    const [totals,filters,,feedback,list] = root.children;
    const [search,state,clear] = filters.children;
    const [first,second] = list.children;
    totals.children[1].events.click();
    assert.equal(first.hidden,false);
    assert.equal(second.hidden,true);
    search.value='acido'; search.events.input();
    assert.equal(first.hidden,false);
    state.value='draft'; state.events.change();
    assert.equal(first.hidden,true);
    clear.events.click();
    assert.equal(second.hidden,false);
    const picker = first.children[2];
    picker.value='TECHNO'; await picker.events.change();
    assert.equal(picker.value,'DEEP');
    assert.equal(picker.disabled,false);
    assert.equal(feedback.textContent,'Sin conexión');
});

test('Admin category saves preserve the original set, resolve conflicts and refresh the public copy', async () => {
    const raw = { id:'id', version:4, name:'Mix', slug:'mix', date:'2026-12-23', published:false,
        tags:['TECHNO','live'], tracklist:['01. Track','[NCC:notes:v1] text'] };
    const track = { ...raw }, copy = { ...raw };
    let body;
    const context = vm.createContext({ adminTracks:[track], allTracks:()=>[copy], archiveTracks:[],
        request:async (path,options) => {
            if (!options) return {tracks:[raw]};
            assert.equal(path, '/admin/sets/id');
            assert.equal(options.method,'PUT');
            body = JSON.parse(options.body);
            return {saved:true,version:5};
        }
    });
    vm.runInContext(client.slice(client.indexOf('const categories ='), client.indexOf('function editSet(')) +
        client.slice(client.indexOf('function categoryUpdate('),client.indexOf('function adminCatalogue(')),context);
    await context.saveCategory(track,'DEEP');
    assert.deepEqual(body,{title:raw.name,date:raw.date,slug:raw.slug,published:false,version:4,tracklist:raw.tracklist,tags:['DEEP','live']});
    assert.equal(copy.version,5);
    assert.equal(copy.tags[0],'DEEP');
    assert.throws(()=>context.categoryUpdate(raw,track,'TECHNO'),/cambió/);
    assert.deepEqual([...context.categoryUpdate(raw,raw,'').tags],['live']);
    assert.throws(()=>context.categoryUpdate(raw,raw,'bad'),/inválida/);
});

test('Set categories respect manual choices, preserve tags and use a reversible fallback', () => {
    const context = vm.createContext({});
    vm.runInContext(client.slice(client.indexOf('const categories ='), client.indexOf('function editSet(')), context);
    const { categoryForSet, editorTags } = context;
    const track = { slug:'45percy', name:'RAW CUT / PERCY', tags:['live', 'club'] };
    assert.equal(categoryForSet(track), 'TECHNO');
    assert.equal(categoryForSet({ tags:['INDUSTRIAL','live'] }), 'TECHNO');
    assert.deepEqual([...context.subcategoriesForSet(track)], ['INDUSTRIAL']);
    assert.deepEqual([...context.subcategoriesForSet({tags:['TECHNO','industrial','groovy','RAW']})], ['RAW','GROOVY','INDUSTRIAL']);
    const tempoTags = editorTags('live, BPM:126-134', 'TECHNO', undefined, '128–136', ['GROOVY']);
    assert.equal(context.bpmForSet({tags:tempoTags}), '128–136');
    assert.deepEqual([...tempoTags], ['TECHNO','live','GROOVY','BPM:128-136']);
    assert.equal(context.bpmForSet({tags:editorTags('BPM:128', 'TECHNO', undefined, '', [])}), '');
    assert.throws(() => editorTags('', 'TECHNO', undefined, '139-115'), /BPM/);
    const decorated = editorTags('live', 'TECHNO', undefined, '128', ['GROOVY'], '#techno #groovy #dark', 'ORANGE');
    assert.deepEqual([...context.hashtagsForSet({tags:decorated})], ['#techno','#groovy','#dark']);
    assert.equal(context.intensityForSet({tags:decorated}), 'ORANGE');
    assert.throws(() => editorTags('', 'TECHNO', undefined, '', [], '#a #b #c #d', ''), /3 hashtags/);
    assert.deepEqual([...context.hashtagsForSet({tags:editorTags('', 'TECHNO', undefined, '', [], '', '')})], []);

    assert.equal(categoryForSet({ name:'WARM-UP PROMO MIX' }), 'DEEP');
    assert.equal(categoryForSet({ name:'Opening Set' }), 'DEEP');
    assert.equal(categoryForSet({ tags:['DARK'] }), 'TECHNO');
    assert.equal(categoryForSet({ tags:['TECHNO'], name:'Opening Set' }), 'TECHNO');
    assert.equal(categoryForSet({ slug:'raw-promo002' }), 'TECHNO');
    assert.equal(categoryForSet({ tags:['dark techno'] }), 'TECHNO');
    assert.equal(categoryForSet({ name:'New set' }), 'TECHNO');
    const tags = editorTags('live, #club, live', 'TECHNO');
    assert.deepEqual([...tags], ['TECHNO', 'live', 'club']);
    assert.equal(categoryForSet({ ...track, tags }), 'TECHNO');
    assert.deepEqual([...editorTags('live, club', '')], track.tags);
    assert.throws(() => editorTags('a,b,c,d,e,f,g,h,i,j,k,l', 'DEEP'), /12/);
});

test('Editar ficha opens at the top with compact controls and collapsed optional sections', () => {
    const nodes = new Map();
    const $ = id => {
        if (!nodes.has(id)) nodes.set(id, {dataset:{}});
        return nodes.get(id);
    };
    const editor = $('edit-dialog');
    editor.showModal = () => { editor.scrollTop = 500; };
    const el = () => ({ append() {} });
    const context = vm.createContext({ $, el, adminTracks: [] });
    $('edit-subcategories').replaceChildren = () => {};
    $('edit-subcategories').append = () => {};
    $('edit-category').options = [{}];
    vm.runInContext(client.slice(client.indexOf('const setAlbums ='), client.indexOf('async function saveSet(')), context);
    context.editSet({ key:'test.flac', name:'Test', tags:['DEEP', 'live'], tracklist:[] });
    assert.equal($('edit-category').value, 'DEEP');
    assert.equal($('edit-tags').value, 'live');
    const track = { key: 'techno-freaks/test.flac', tracklist: [], name: 'Test' };
    const folds = ['edit-tracklist-section', 'edit-media-section', 'edit-audio-section', 'edit-advanced-section'];
    for (const available of [true, false, undefined]) {
        for (const id of folds) $(id).open = true;
        context.editSet({ ...track, available });
        assert.equal($('edit-category').value, '');
        assert.equal(editor.scrollTop, 0);
        for (const id of folds) assert.equal($(id).open, false);
        assert.equal($('choose-audio').disabled, available === false);
        assert.equal($('replacement-file').accept, '.flac');
        assert.equal($('replace-audio').hidden, true);
    }
    assert.match(client, /replacement\.innerHTML = .<button[^>]*id="choose-audio"[^>]*>.*Reemplazar audio/);
    assert.match(client, /<details class="editor-fold" id="edit-audio-section">/);
    assert.match(client, /form\.querySelector\('#edit-audio-section'\)\.append\(replacement\)/);
});

test('local album grouping uses NCC metadata and accepts an explicit editorial album', () => {
    const context = vm.createContext({});
    vm.runInContext(client.slice(client.indexOf('const setAlbums ='), client.indexOf('function editSet(')), context);
    assert.equal(context.belongsToAlbum({ name:'Promo Mix 039' }, 'PROMO MIXES'), true);
    assert.equal(context.belongsToAlbum({ name:'Raw Cut / Percy' }, 'RAW CUTS'), true);
    assert.equal(context.belongsToAlbum({ name:'Rorganic / Mork' }, 'RAW CUTS'), true);
    assert.equal(context.belongsToAlbum({ name:'Raw Cut / Percy', tags:['Promo Mixes'] }, 'RAW CUTS'), false);
    assert.deepEqual([...context.editorTags('warehouse, Raw Cuts', 'TECHNO', 'PROMO MIXES')], ['TECHNO', 'PROMO MIXES', 'warehouse']);
});

test('FAVS fills three popular sets, prioritizes manual picks and caps the selection at five', () => {
    const context = vm.createContext({});
    vm.runInContext(client.slice(client.indexOf('const setAlbums ='), client.indexOf('function editSet(')), context);
    const tracks = Array.from({length:7}, (_, i) => ({key:String(i), likes:i, playCount:i, tags:[]}));
    assert.deepEqual([...context.featuredSetKeys(tracks)], ['6','5','4']);
    tracks[0].tags = ['NCC:FAVS'];
    assert.deepEqual([...context.featuredSetKeys(tracks)], ['0','6','5']);
    for (const track of tracks) track.tags = ['NCC:FAVS'];
    tracks[6].published = false;
    assert.deepEqual([...context.featuredSetKeys(tracks)], ['5','4','3','2','1']);
    assert.deepEqual([...context.editorTags('', 'TECHNO', undefined, undefined, undefined, undefined, undefined, true)], ['TECHNO','NCC:FAVS']);
    assert.deepEqual([...context.editorTags('NCC:FAVS', 'TECHNO', undefined, undefined, undefined, undefined, undefined, false)], ['TECHNO']);
});
