import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { database } from './helpers/database.mjs';
import { FixedLengthStream } from './helpers/fixed-length-stream.mjs';
globalThis.FixedLengthStream ??= FixedLengthStream;
const source = readFileSync('cloudflare-worker.js', 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const entries = [
    { key: 'techno-freaks/Session 01.flac', size: 123, uploaded: new Date('2026-01-01T00:00:00Z'), customMetadata: { title: 'Session 01' } },
    { key: 'techno-freaks/Session 02.flac', size: 123, uploaded: new Date('2026-02-01T00:00:00Z'), customMetadata: { title: 'Session 02' } },
    { key: 'radio/Radio 01.mp3', size: 123 },
    { key: 'chill-out/Music 01.flac', size: 123 }
];
function env(sourceEntries = entries) {
    const uploads = new Map();
    return {
        SITE_DB: database(), uploads,
        MY_BUCKET: {
            list: async ({ prefix }) => ({ objects: sourceEntries.filter(e => e.key.startsWith(prefix)), truncated: false }),
            put: async (key, body, options) => { uploads.set(key, { body: new Uint8Array(await new Response(body).arrayBuffer()), options }); }
        }
    };
}
function req(path, method = 'GET', body, headers = {}) { return new Request('https://ncc.ar/api' + path, { method, headers: { Origin: 'https://ncc.ar', 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }); }
async function tracks(environment) { return (await (await worker.fetch(req('/sets'), environment)).json()).tracks; }
const visitor = 'a1234567-abcd-1234-abcd-123456789abc';
test('catalogue isolates collections and assigns repeatable, unique slugs', async () => {
    const environment = env(), first = await tracks(environment), second = await tracks(environment);
    assert.equal(first.length, 4); assert.deepEqual(first.map(t => t.slug), second.map(t => t.slug));
    assert.equal(new Set(first.map(t => t.slug)).size, 4);
    assert.deepEqual(first.filter(t => t.key.startsWith('techno-freaks/')).map(t => t.slug), ['session-01', 'session-02']);
    assert.deepEqual(first.filter(t => t.key.startsWith('techno-freaks/')).map(t => t.name), ['Session 01', 'Session 02']);
    const radio = await worker.fetch(new Request('https://worker.example/playlist?prefix=radio/'), environment);
    assert.deepEqual((await radio.json()).tracks.map(t => t.key), ['radio/Radio 01.mp3']);
});
test('public set links remove the redundant label and number only repeated slugs', async () => {
    const repeated = [
        { key: 'techno-freaks/NCC RECORDS Preview 002.flac', size: 123, uploaded: new Date('2026-01-01T00:00:00Z') },
        { key: 'techno-freaks/NCC RECORDS Preview 002!.flac', size: 123, uploaded: new Date('2026-02-01T00:00:00Z') }
    ];
    const result = await tracks(env(repeated));
    assert.deepEqual(result.map(track => track.slug), ['preview-002', 'preview-002-2']);
    assert.ok(result.every(track => /-[a-f0-9]{8}$/.test(track.legacySlug)));
});
test('public likes are idempotent, reversible and shared across visitors', async () => {
    const environment = env(), [track] = await tracks(environment);
    const like = body => worker.fetch(req(`/sets/${track.id}/likes`, 'PUT', body), environment);
    assert.equal((await (await like({ visitor, liked: true })).json()).count, 1);
    assert.equal((await (await like({ visitor, liked: true })).json()).count, 1);
    assert.equal((await (await like({ visitor: 'b1234567-abcd-1234-abcd-123456789abc', liked: true })).json()).count, 2);
    assert.equal((await tracks(environment))[0].likes, 2);
    assert.equal((await (await like({ visitor, liked: false })).json()).count, 1);
    assert.equal((await (await like({ visitor, liked: false })).json()).count, 1);
    const changes = environment.SITE_DB.db.prepare('SELECT event, SUM(count) AS n FROM analytics_daily GROUP BY event').all();
    assert.deepEqual(Object.fromEntries(changes.map(row => [row.event, row.n])), { like_add: 2, like_remove: 1 });
});
test('concurrent distinct likes are not lost', async () => {
    const environment = env(), [track] = await tracks(environment);
    const responses = await Promise.all(Array.from({ length: 12 }, (_, n) => worker.fetch(req(`/sets/${track.id}/likes`, 'PUT', { visitor: `${n.toString(16).padStart(8, '0')}-abcd-1234-abcd-123456789abc`, liked: true }), environment)));
    assert.ok(responses.every(r => r.ok)); assert.equal((await tracks(environment))[0].likes, 12);
});
test('set community supports anonymous comments and idempotent fire reactions', async () => {
    const environment = env(), [track] = await tracks(environment);
    const community = () => worker.fetch(req(`/sets/${track.id}/community`), environment);
    assert.deepEqual(await (await community()).json(), { fireCount: 0, comments: [] });
    const anonymous = await worker.fetch(req(`/sets/${track.id}/comments`, 'POST', { visitor, author: '', body: 'Raw energy.' }), environment);
    assert.equal(anonymous.status, 201);
    const first = (await anonymous.json()).comment;
    assert.equal(first.author, 'AnonymousFreak'); assert.equal(first.body, 'Raw energy.');
    const named = await worker.fetch(req(`/sets/${track.id}/comments`, 'POST', { visitor, author: 'Night Rider', body: 'Again 🔥', positionSeconds: 83.46 }), environment);
    assert.equal(named.status, 201);
    const snapshot = await (await community()).json();
    assert.equal(snapshot.comments.length, 2); assert.equal(snapshot.comments[0].author, 'Night Rider');
    assert.equal(snapshot.comments[0].positionSeconds, 83.5);
    const fire = body => worker.fetch(req(`/sets/${track.id}/fire`, 'PUT', body), environment);
    assert.equal((await (await fire({ visitor, reacted: true })).json()).count, 1);
    assert.equal((await (await fire({ visitor, reacted: true })).json()).count, 1);
    assert.equal((await (await fire({ visitor, reacted: false })).json()).count, 0);
});
test('community rejects unsafe requests and rate limits anonymous comments', async () => {
    const environment = env(), [track] = await tracks(environment);
    const path = `/sets/${track.id}/comments`;
    assert.equal((await worker.fetch(req(path, 'POST', { visitor, body: 'Nope' }, { Origin: 'https://foreign.example' }), environment)).status, 403);
    assert.equal((await worker.fetch(req(path, 'POST', { visitor: '<script>', body: 'Nope' }), environment)).status, 400);
    assert.equal((await worker.fetch(req(path, 'POST', { visitor, author: 'A'.repeat(33), body: 'Nope' }), environment)).status, 400);
    assert.equal((await worker.fetch(req(path, 'POST', { visitor, body: 'A'.repeat(281) }), environment)).status, 400);
    assert.equal((await worker.fetch(req(path, 'POST', { visitor, body: 'Nope', positionSeconds: 90000 }), environment)).status, 400);
    for (let index = 0; index < 5; index++) assert.equal((await worker.fetch(req(path, 'POST', { visitor, body: `Comment ${index}` }), environment)).status, 201);
    assert.equal((await worker.fetch(req(path, 'POST', { visitor, body: 'One too many' }), environment)).status, 429);
});
test('unpublished sets are excluded from all public catalogues and cannot receive likes', async () => {
    const environment = env(), [track] = await tracks(environment);
    await environment.SITE_DB.prepare('INSERT INTO sets (id,audio_key,slug,title,published) VALUES (?,?,?,?,0)').bind(track.id, track.key, track.slug, track.name).run();
    assert.equal((await tracks(environment)).some(t => t.id === track.id), false);
    assert.equal((await worker.fetch(req(`/sets/${track.id}/likes`, 'PUT', { visitor, liked: true }), environment)).status, 404);
});
test('published tracklists remain in the archive after their audio is removed', async () => {
    const environment = env(), [track] = await tracks(environment);
    await environment.SITE_DB.prepare('INSERT INTO sets (id,audio_key,slug,title,date,tracklist,published) VALUES (?,?,?,?,?,?,1)')
        .bind(track.id, track.key, track.slug, track.name, '2026-09-20', JSON.stringify(['Artist — Archived Track'])).run();
    entries.splice(entries.findIndex(entry => entry.key === track.key), 1);
    try {
        const archived = (await tracks(environment)).find(item => item.id === track.id);
        assert.equal(archived.available, false);
        assert.equal(archived.url, '');
        assert.deepEqual(archived.tracklist, ['Artist — Archived Track']);
    } finally {
        entries.push({ key: 'techno-freaks/Session 01.flac', size: 123, uploaded: new Date('2026-01-01T00:00:00Z'), customMetadata: { title: 'Session 01' } });
    }
});
test('editing and export fail closed without verified administrator identity', async () => {
    const environment = env(), [track] = await tracks(environment);
    for (const path of ['/admin/sets', '/admin/export', '/admin/session', '/admin/analytics?days=30']) assert.equal((await worker.fetch(req(path), environment)).status, 401);
    assert.equal((await worker.fetch(req(`/admin/sets/${track.id}`, 'PUT', { title: 'Bad' }, { 'Cf-Access-Jwt-Assertion': 'forged' }), environment)).status, 401);
    assert.equal((await tracks(environment))[0].name, track.name);
});
test('foreign origins, malformed bodies and unknown sets cannot change likes', async () => {
    const environment = env(), [track] = await tracks(environment);
    assert.equal((await worker.fetch(req(`/sets/${track.id}/likes`, 'PUT', { visitor, liked: true }, { Origin: 'https://foreign.example' }), environment)).status, 403);
    assert.equal((await worker.fetch(req(`/sets/${track.id}/likes`, 'PUT', { visitor: '<script>', liked: true }), environment)).status, 400);
    assert.equal((await tracks(environment))[0].likes, 0);
});
test('signed admin saves validate JWT, preserve every old slug and reject stale updates', async () => {
    const environment = { ...env(), ACCESS_TEAM_DOMAIN: 'ncc-test.cloudflareaccess.com', ACCESS_AUD: 'test-aud', ADMIN_EMAIL: 'admin@example.com' };
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign','verify']);
    const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey); jwk.kid = 'test-key';
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async url => { assert.equal(url, 'https://ncc-test.cloudflareaccess.com/cdn-cgi/access/certs'); return Response.json({ keys: [jwk] }); };
    try {
        const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
        const tokenFor = async claims => {
            const message = encode({ alg: 'RS256', kid: 'test-key' }) + '.' + encode(claims);
            return message + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(message))).toString('base64url');
        };
        const claims = { iss: 'https://ncc-test.cloudflareaccess.com', aud: ['test-aud'], email: environment.ADMIN_EMAIL, exp: Math.floor(Date.now()/1000)+600 };
        const token = await tokenFor(claims), headers = { 'Cf-Access-Jwt-Assertion': token };
        const [track] = await tracks(environment);
        const upload = (kind, type, body, length = body.length) => worker.fetch(new Request(`https://ncc.ar/api/admin/sets/${track.id}/media/${kind}`, {
            method: 'PUT', headers: { Origin: 'https://ncc.ar', 'Content-Type': type, 'Content-Length': String(length), ...headers },
            body: Array.isArray(body) ? new Uint8Array(body) : body, duplex: 'half'
        }), environment);
        const poster = await upload('poster', 'image/png', [137,80,78,71,13,10,26,10]);
        const videoHeader = [0,0,0,20,102,116,121,112,105,115,111,109];
        const videoSize = 60_000_000;
        let remaining = videoSize - videoHeader.length;
        const videoBody = new ReadableStream({
            start(controller) {
                controller.enqueue(new Uint8Array(videoHeader.slice(0, 7)));
                controller.enqueue(new Uint8Array(videoHeader.slice(7)));
            },
            pull(controller) {
                if (remaining === 0) { controller.close(); return; }
                const chunk = new Uint8Array(Math.min(256 * 1024, remaining));
                remaining -= chunk.length;
                controller.enqueue(chunk);
            }
        });
        const video = await upload('video', 'video/mp4', videoBody, videoSize);
        assert.equal(poster.status, 200); assert.equal(video.status, 200);
        const posterData = await poster.json(), videoData = await video.json();
        assert.equal(posterData.key, `__site/set-media/${track.id}/poster.png`);
        assert.equal(videoData.key, `__site/set-media/${track.id}/animation.mp4`);
        assert.equal(environment.uploads.size, 2);
        const storedVideo = environment.uploads.get(videoData.key).body;
        assert.equal(storedVideo.length, videoSize);
        assert.deepEqual([...storedVideo.slice(0, videoHeader.length)], videoHeader);
        const oversized = await upload('video', 'video/mp4', videoHeader, 90_000_001);
        assert.equal(oversized.status, 400);
        assert.match((await oversized.json()).error, /90 MB/);
        assert.equal((await upload('video', 'video/mp4', videoHeader, videoHeader.length + 1)).status, 503);
        assert.equal(environment.uploads.get(videoData.key).body, storedVideo);
        assert.equal((await upload('poster', 'image/jpeg', [137,80,78,71,13,10,26,10])).status, 400);
        assert.equal((await upload('video', 'video/mp4', Array(12).fill(0))).status, 400);
        const input = { title: 'Renamed', slug: track.slug, date: '2026-09-19', tags: ['techno', 'live'], sortOrder: null, tracklist: ['Artist — Track'], notes: 'Opening set\n\nBooking · info@ncc.ar', animationPosterKey:posterData.key, animationVideoKey:videoData.key, published: true, version: 0 };
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', input, headers), environment)).status, 200);
        const saved = (await tracks(environment)).find(item => item.id === track.id); assert.equal(saved.name, 'Renamed'); assert.equal(saved.slug, track.slug); assert.equal(saved.version, 1); assert.deepEqual(saved.tags, ['techno', 'live']);
        const stored = (await environment.SITE_DB.prepare('SELECT slug FROM sets WHERE id = ?').bind(track.id).all()).results[0]; assert.equal(stored.slug, track.slug);
        assert.deepEqual((await environment.SITE_DB.prepare('SELECT slug FROM set_slug_aliases WHERE set_id = ? ORDER BY slug').bind(track.id).all()).results.map(row => row.slug), [track.legacySlug]);
        assert.deepEqual(saved.tracklist, input.tracklist);
        assert.equal(saved.notes, input.notes);
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...input, version: 1, notes: 'x'.repeat(4001) }, headers), environment)).status, 400);
        assert.equal(saved.animationPosterKey, posterData.key); assert.equal(new URL(saved.animationPosterUrl).pathname.endsWith('/poster.png'), true); assert.match(saved.animationPosterUrl, /\?v=1$/);
        assert.equal(saved.animationVideoKey, videoData.key); assert.equal(new URL(saved.animationVideoUrl).pathname.endsWith('/animation.mp4'), true); assert.match(saved.animationVideoUrl, /\?v=1$/);
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', input, headers), environment)).status, 409);
        const renamed = { ...input, notes: undefined, slug: 'warehouse-night', version: 1 };
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', renamed, headers), environment)).status, 200);
        assert.equal((await tracks(environment)).find(item => item.id === track.id).slug, 'warehouse-night');
        assert.equal((await tracks(environment)).find(item => item.id === track.id).notes, input.notes);
        for (const oldSlug of [track.slug, track.legacySlug]) {
            const redirected = await worker.fetch(new Request('https://ncc.ar/set/' + oldSlug), environment);
            assert.equal(redirected.status, 301); assert.equal(redirected.headers.get('Location'), 'https://ncc.ar/set/warehouse-night');
        }
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...renamed, version:2, slug:'warehouse-night-2' }, headers), environment)).status, 200);
        const previousCustom = await worker.fetch(new Request('https://ncc.ar/set/warehouse-night'), environment);
        assert.equal(previousCustom.status, 301); assert.equal(previousCustom.headers.get('Location'), 'https://ncc.ar/set/warehouse-night-2');
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...renamed, version:3, slug:'Bad slug' }, headers), environment)).status, 400);
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...renamed, version:3, date:'2026-02-31' }, headers), environment)).status, 400);
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...renamed, version:3, tags:['x'.repeat(33)] }, headers), environment)).status, 400);
        const otherTrack = (await tracks(environment)).find(item => item.id !== track.id);
        const conflicting = { title: otherTrack.name, slug:'warehouse-night-2', date:otherTrack.date, tags:otherTrack.tags, sortOrder:otherTrack.sortOrder, tracklist:otherTrack.tracklist, animationPosterKey:'', animationVideoKey:'', published:true, version:otherTrack.version };
        assert.equal((await worker.fetch(req('/admin/sets/'+otherTrack.id, 'PUT', conflicting, headers), environment)).status, 409);
        assert.equal((await worker.fetch(req('/admin/sets/'+track.id, 'PUT', { ...renamed, slug:'warehouse-night-2', version:3, animationPosterKey:'', animationVideoKey:'' }, headers), environment)).status, 200);
        const defaults = (await tracks(environment)).find(item => item.id === track.id);
        assert.equal(defaults.animationPosterKey, ''); assert.equal(defaults.animationPosterUrl, ''); assert.equal(defaults.animationVideoKey, ''); assert.equal(defaults.animationVideoUrl, '');
        const techno = (await tracks(environment)).filter(item => item.key.startsWith('techno-freaks/'));
        assert.equal((await worker.fetch(req('/admin/order', 'PUT', { ids: techno.map(item => item.id).reverse() }, headers), environment)).status, 200);
        assert.deepEqual((await tracks(environment)).filter(item => item.key.startsWith('techno-freaks/')).map(item => item.id), techno.map(item => item.id).reverse());
        const orderedUnsaved = techno.find(item => item.id !== track.id);
        const orderedAliases = (await environment.SITE_DB.prepare('SELECT slug FROM set_slug_aliases WHERE set_id = ?').bind(orderedUnsaved.id).all()).results.map(row => row.slug);
        assert.ok(orderedAliases.includes(orderedUnsaved.legacySlug));
        const commentResponse = await worker.fetch(req(`/sets/${track.id}/comments`, 'POST', { visitor, author:'Night Rider', body:'Moderate this', positionSeconds:12 }), environment);
        assert.equal(commentResponse.status, 201);
        const comment = (await commentResponse.json()).comment;
        const adminComments = await (await worker.fetch(req('/admin/comments', 'GET', null, headers), environment)).json();
        assert.equal(adminComments.comments[0].id, comment.id); assert.equal(adminComments.comments[0].hidden, false);
        assert.equal((await worker.fetch(req('/admin/comments/'+comment.id, 'PUT', { hidden:true }, headers), environment)).status, 200);
        assert.equal((await (await worker.fetch(req(`/sets/${track.id}/community`), environment)).json()).comments.length, 0);
        assert.equal((await worker.fetch(req('/admin/comments/'+comment.id, 'PUT', { hidden:false }, headers), environment)).status, 200);
        assert.equal((await (await worker.fetch(req(`/sets/${track.id}/community`), environment)).json()).comments.length, 1);
        assert.equal((await worker.fetch(req('/admin/comments/'+comment.id, 'DELETE', null, headers), environment)).status, 200);
        assert.equal((await (await worker.fetch(req(`/sets/${track.id}/community`), environment)).json()).comments.length, 0);
        for (const metric of [
            { event:'play_start', setId:track.id, detail:'' }, { event:'play_start', setId:track.id, detail:'' },
            { event:'play_complete', setId:track.id, detail:'' }, { event:'share', setId:track.id, detail:'instagram' }
        ]) assert.equal((await worker.fetch(req('/analytics', 'POST', metric), environment)).status, 200);
        assert.equal((await worker.fetch(req('/analytics', 'POST', { event:'unknown', setId:track.id, detail:'' }), environment)).status, 400);
        const analytics = await (await worker.fetch(req('/admin/analytics?days=30', 'GET', null, headers), environment)).json();
        assert.equal(analytics.totals.find(item => item.event === 'play_start').count, 2);
        const publicSets = await (await worker.fetch(req('/sets'), environment)).json();
        assert.equal(publicSets.tracks.find(item => item.id === track.id).playCount, 2);
        assert.ok(publicSets.tracks.every(item => Number.isSafeInteger(item.playCount)));
        const adminSets = await (await worker.fetch(req('/admin/sets', 'GET', null, headers), environment)).json();
        assert.equal(adminSets.tracks.find(item => item.id === track.id).playCount, 2);
        assert.ok(adminSets.tracks.every(item => Number.isSafeInteger(item.playCount)));

        assert.equal(analytics.totals.find(item => item.event === 'play_complete').count, 1);
        assert.deepEqual(analytics.shares, [{ detail:'instagram', count:1 }]);
        await checkDashboard(environment, headers, track);
        await checkManifestoDashboard(environment, headers);
        const originalContent = await (await worker.fetch(req('/content'), environment)).json();
        assert.equal(originalContent.version, 0);
        const content = structuredClone(originalContent.content); content.about.body = 'Una biografía editada'; content.tour.body = '20.10.2026 · Buenos Aires';
        content.manifesto = { title_en: 'Manifesto', author_en: '', body_en: 'English text', title_es: 'Manifiesto', author_es: '', body_es: 'Texto español' };
        const update = { content, version: 0 };
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', update), environment)).status, 401);
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', update, { ...headers, Origin: 'https://foreign.example' }), environment)).status, 403);
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', update, headers), environment)).status, 200);
        assert.deepEqual(await (await worker.fetch(req('/content'), environment)).json(), { content, version: 1 });
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', update, headers), environment)).status, 409);
        const invalidManifesto = structuredClone(content); invalidManifesto.manifesto.body_es = ['not text'];
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', { content: invalidManifesto, version: 1 }, headers), environment)).status, 400);
        const invalid = structuredClone(content); invalid.about.bookingEmail = 'javascript:alert(1)';
        assert.equal((await worker.fetch(req('/admin/content', 'PUT', { content: invalid, version: 1 }, headers), environment)).status, 400);
        assert.deepEqual((await (await worker.fetch(req('/admin/export', 'GET', null, headers), environment)).json()).site.content, content);
        for (const override of [{ exp: 1 }, { email: 'other@example.com' }, { aud:['other'] }]) {
            assert.equal((await worker.fetch(req('/admin/sets', 'GET', null, { 'Cf-Access-Jwt-Assertion': await tokenFor({...claims,...override}) }), environment)).status, 401);
        }
    } finally { globalThis.fetch = originalFetch; }
});

test('shared pages include the wide CARDÚ card and escaped set metadata without JavaScript', async () => {
    const environment = env(), [track] = await tracks(environment);
    await environment.SITE_DB.prepare('INSERT INTO sets (id,audio_key,slug,title) VALUES (?,?,?,?)').bind(track.id, track.key, track.legacySlug, 'Set <special> "NCC"').run();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(readFileSync('index.html', 'utf8'));
    try {
        const response = await worker.fetch(new Request('https://ncc.ar/set/' + track.slug), environment);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.match(html, /property="og:image" content="https:\/\/ncc.ar\/assets\/social\/cardu.jpg"/);
        assert.match(html, /name="twitter:image" content="https:\/\/ncc.ar\/assets\/social\/cardu.jpg"/);
        assert.match(html, /Set &lt;special&gt; &quot;NCC&quot;/);
        assert.match(html, /"@type":"MusicPlaylist"/);
        assert.match(html, /property="og:image:width" content="1200"/);
        assert.match(html, /property="og:image:height" content="630"/);
        assert.match(html, /name="twitter:card" content="summary_large_image"/);
        for (const key of ['og:title', 'og:url', 'og:image', 'og:description', 'twitter:card', 'twitter:image']) {
            assert.equal(html.split('="' + key + '"').length, 2);
        }
        assert.match(html, /"byArtist":\{"@type":"Person","name":"Nicolás Cardú"/);
        assert.ok(html.includes('rel="canonical" href="https://ncc.ar/set/' + track.slug + '"'));
        const legacy = await worker.fetch(new Request('https://ncc.ar/set/' + track.legacySlug), environment);
        assert.equal(legacy.status, 301);
        assert.equal(legacy.headers.get('Location'), 'https://ncc.ar/set/' + track.slug);
        const missing = await worker.fetch(new Request('https://ncc.ar/set/missing'), environment);
        assert.equal(missing.status, 404);
        const missingHTML = await missing.text(); assert.match(missingHTML, /name="robots" content="noindex"/); assert.doesNotMatch(missingHTML, /content="index, follow/);
        const head = await worker.fetch(new Request('https://ncc.ar/set/' + track.slug, { method: 'HEAD' }), environment);
        assert.equal(head.status, 200); assert.equal(await head.text(), '');
    } finally { globalThis.fetch = originalFetch; }
});

test('dynamic sitemap lists every published short set URL', async () => {
    const environment = env();
    const current = await tracks(environment);
    const response = await worker.fetch(new Request('https://ncc.ar/api/sitemap.xml'), environment);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Type'), /application\/xml/);
    const xml = await response.text();
    for (const track of current) assert.ok(xml.includes(`<loc>https://ncc.ar/set/${track.slug}</loc>`));
    assert.doesNotMatch(xml, /ncc-records-/);
});

async function checkDashboard(environment, headers, track) {
    const db = environment.SITE_DB.db;
    const client = { 'User-Agent': 'Mozilla/5.0 (Linux; Android) Chrome/124.0 Mobile Safari/537.36' };
    const send = (event, fields = {}) => worker.fetch(req('/analytics', 'POST',
        { event, setId: track.id, detail: '', mode: 'app', ...fields }, client), environment);
    for (const event of ['favorite_add', 'favorite_remove', 'favorite_add', 'play_start']) {
        assert.equal((await send(event)).status, 200);
    }
    assert.equal((await send('like_add')).status, 400);
    assert.equal((await send('visit')).status, 400);
    assert.equal((await send('favorite_add', {mode:'<script>'})).status, 400);
    assert.equal((await send('favorite_add', {detail:'unknown'})).status, 400);
    assert.equal((await send('favorite_add', {setId:'0'.repeat(20)})).status, 404);
    const like = req(`/sets/${track.id}/likes`, 'PUT', {visitor, liked:true, mode:'web'}, client);
    assert.equal((await worker.fetch(like, environment)).status, 200);
    db.prepare("INSERT INTO analytics_daily VALUES (date('now','-5 days'),'play_start',?,'',10)").run(track.id);
    environment.MY_BUCKET.get = async () => ({ json:async () => ({count: 530}) });
    const visit = () => worker.fetch(new Request('https://worker.example/visits?mode=web', {
        method: 'POST', headers: {Origin:'https://ncc.ar', 'CF-Connecting-IP':'192.0.2.93', ...client}
    }), environment);
    assert.ok((await visit()).ok);
    db.exec('UPDATE visit_networks SET last_seen=last_seen-2100');
    assert.ok((await visit()).ok);
    assert.ok((await visit()).ok);
    const get = async days => {
        const response = await worker.fetch(req('/admin/analytics?days='+days, 'GET', null, headers), environment);
        assert.ok(response.ok);
        assert.equal(response.headers.get('Cache-Control'),'no-store');
        const text = await response.text();
        assert.doesNotMatch(text, /visitor|token|secret|192\.0\.2\.93|Mozilla/);
        assert.ok(!text.includes(db.prepare('SELECT token FROM visit_networks').get().token));
        return JSON.parse(text);
    };
    const report = await get(1);
    assert.equal(report.visits.new, 1);
    assert.equal(report.visits.return, 1);
    assert.equal(report.visits.unique, 1);
    assert.equal(report.visits.total, 532);
    assert.ok(report.daily.every(row => row.day === report.visits.today));
    assert.equal(report.totals.find(i => i.event === 'page_view').count, 3);
    assert.ok(report.sets.every(row => row.setId === track.id));
    assert.equal(report.sets.find(i => i.event === 'play_start').count, 3);
    assert.equal(report.sets.find(i => i.event === 'favorite_add').count, 2);
    assert.equal(report.sets.find(i => i.event === 'favorite_remove').count, 1);
    assert.equal(report.sets.find(i => i.event === 'like_add').count, 1);
    assert.deepEqual(report.likes, [{setId:track.id, count:1}]);
    const source = (event, dimension, value) => report.sources.find(row =>
        row.event === event && row.setId === track.id && row.dimension === dimension && row.value === value)?.count;
    assert.equal(source('favorite_add', 'mode', 'App instalada'), 2);
    assert.equal(source('favorite_add', 'device', 'Celular'), 2);
    assert.equal(source('favorite_add', 'browser', 'Chrome / Chromium'), 2);
    assert.equal(source('like_add', 'mode', 'Navegador'), 1);
    assert.equal((await get(7)).totals.find(i => i.event === 'play_start').count, 13);
    assert.equal((await get(90)).days, 90);
    assert.equal(report.audience.listeners, 0); // Prior plays lacked an edge address.
    assert.equal(report.audience.daily.find(i => i.event === 'new').count, 1);
    assert.equal(report.audience.daily.find(i => i.event === 'unique').count, 1);
    const play = async (ip, id = track.id) => {
        const response = await worker.fetch(req('/analytics','POST', { event:'play_start', setId:id, detail:'', mode:'web' },
            { 'CF-Connecting-IP':ip }), environment);
        assert.equal(response.status, 200);
    };
    const other = (await tracks(environment)).find(item => item.id !== track.id);
    await play('192.0.2.93');
    const stored = db.prepare('SELECT * FROM listener_networks').get();
    assert.deepEqual(Object.keys(stored), ['day','token']);
    assert.notEqual(stored.token, db.prepare('SELECT token FROM visit_networks').get().token);
    db.exec("UPDATE listener_networks SET day=date('now','-1 day'); INSERT INTO listener_networks VALUES(date('now','-90 days'),'expired')");
    await play('192.0.2.93', other.id);
    await play('192.0.2.93');
    await play('2001:db8::1');
    await play('2001:0DB8::01');
    await play('invalid');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM listener_networks').get().n, 3);
    const week = await get(7);
    assert.equal(week.audience.listeners, 2);
    assert.equal(week.visits.total, 532);
    assert.equal(JSON.stringify(week).includes(stored.token), false);
    assert.deepEqual(week.audience.daily.filter(i => i.event === 'listeners').map(i => i.count).sort(), [1,2]);
    assert.equal((await get(1)).audience.listeners, 2);
}

test('Manifesto has one reversible like per browser across languages, separate from all sets', async () => {
    const environment = env();
    const path = '/manifesto/likes';
    const send = (liked, extra = {}, headers = {}) => worker.fetch(req(path, 'PUT', { visitor, liked, mode:'web', ...extra }, headers), environment);
    const count = async () => (await (await worker.fetch(req(path), environment)).json()).count;
    assert.equal(await count(), 0);
    assert.equal((await send(true, {}, { Origin:'https://foreign.example' })).status, 403);
    assert.equal((await send(true, { visitor:'invalid' })).status, 400);
    assert.equal((await send('yes')).status, 400);
    assert.equal(await count(), 0);
    await Promise.all([send(true, {language:'en'}), send(true, {language:'es'})]);
    assert.equal(await count(), 1);
    assert.equal((await send(true, {visitor:'b1234567-abcd-1234-abcd-123456789abc'})).status, 200);
    assert.equal(await count(), 2);
    assert.ok((await tracks(environment)).every(item => item.likes === 0));
    await send(false); await send(false);
    assert.equal(await count(), 1);
    const changes = environment.SITE_DB.db.prepare('SELECT event, SUM(count) AS n FROM analytics_daily GROUP BY event').all();
    assert.deepEqual(Object.fromEntries(changes.map(row => [row.event, row.n])), { manifesto_like_add:2, manifesto_like_remove:1 });
});

async function checkManifestoDashboard(environment, headers) {
    const send = (event, fields = {}) => worker.fetch(req('/analytics', 'POST',
        { event, detail:'', mode:'web', language:'en', source:'google', ...fields }, { 'User-Agent':'Mobile Safari/604.1' }), environment);
    for (const [event, fields] of [
        ['manifesto_view'], ['manifesto_view', {language:'es',mode:'app'}],
        ['manifesto_language', {language:'es'}], ['manifesto_end'], ['manifesto_share', {detail:'whatsapp'}]
    ]) assert.equal((await send(event, fields)).status, 200);
    for (const [event, fields] of [
        ['manifesto_view',{setId:'0'.repeat(20)}], ['manifesto_language',{language:'fr'}],
        ['manifesto_share',{detail:'non-platform'}], ['manifesto_like_add'], ['manifesto_view',{mode:'arbitrary'}]
    ]) assert.equal((await send(event, fields)).status, 400);
    assert.ok((await worker.fetch(req('/manifesto/likes','PUT',{visitor,liked:true,mode:'web'}),environment)).ok);
    const report = await (await worker.fetch(req('/admin/analytics?days=7','GET',null,headers),environment)).json();
    assert.deepEqual(report.manifesto,{
        likes:1, views:{en:1,es:1}, switches:{en:0,es:1}, shares:[{detail:'whatsapp',count:1}]
    });
    assert.equal(report.likes.length, 1);
    assert.equal(report.likes[0].count, 1);
    assert.deepEqual(report.shares, [{detail:'instagram',count:1}]);
    assert.ok(report.sets.every(row => row.setId && !row.event.startsWith('manifesto_')));
    assert.equal(report.totals.find(i => i.event === 'manifesto_view').count, 2);
    assert.equal(report.totals.find(i => i.event === 'manifesto_end').count, 1);
    assert.equal(report.totals.find(i => i.event === 'manifesto_like_add').count, 1);
    assert.equal(report.totals.find(i => i.event === 'like_add').count, 1);
    assert.equal(report.sources.find(i => i.event==='manifesto_view' && i.dimension==='browser' && i.value==='Safari').count, 2);
    assert.equal(report.sources.find(i => i.event==='manifesto_view' && i.dimension==='source' && i.value==='google').count, 2);
    assert.equal(report.sources.find(i => i.event==='manifesto_like_add' && i.dimension==='mode').value, 'Navegador');
}

test('shared set uses its own poster, skips legacy notes and escapes replacement tokens', async t => {
    const environment = env(), [track] = await tracks(environment);
    await environment.SITE_DB.prepare('INSERT INTO sets (id,audio_key,slug,title,tracklist,animation_poster_key) VALUES (?,?,?,?,?,?)')
        .bind(track.id, track.key, track.legacySlug, 'Mix $& <NCC>', JSON.stringify(['Track one', '[NCC:notes:v1] contact']), '__site/set-media/' + track.id + '/poster.png').run();
    t.mock.method(globalThis, 'fetch', async () => new Response(readFileSync('index.html', 'utf8')));
    const response = await worker.fetch(new Request('https://ncc.ar/set/' + track.slug + '/?source=test'), environment);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes('property="og:url" content="https://ncc.ar/set/' + track.slug + '"'));
    assert.ok(html.includes('property="og:title" content="CARDÚ — Mix $&amp; &lt;NCC&gt;"'));
    assert.match(html, /property="og:image" content="https:[^"]+poster\.png\?v=/);
    assert.match(html, /property="og:image:type" content="image\/png"/);
    assert.doesNotMatch(html, /property="og:image:width"|\[NCC:notes:v1\]/);
    assert.match(html, /1 tema · FLAC/);
    assert.match(html, /"numTracks":1/);
});
