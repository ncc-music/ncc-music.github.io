import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { database } from './helpers/database.mjs';
const source = fs.readFileSync(new URL('../cloudflare-worker.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
function bucket() {
    return {
        value: null, revision: 0, writes: 0,
        async get(key) {
            assert.equal(key, '__site/visits.json');
            const value = this.value, revision = this.revision;
            return value === null ? null : { etag: String(revision), json: async () => ({ count: value }) };
        },
        async put(key, value, options) {
            assert.equal(key, '__site/visits.json');
            const condition = options.onlyIf;
            if (condition instanceof Headers ? this.value !== null : condition.etagMatches !== String(this.revision)) return null;
            this.value = JSON.parse(value).count; this.revision++; this.writes++;
            return { etag: String(this.revision) };
        }
    };
}
const request = (method = 'POST', origin = 'https://ncc.ar') => new Request('https://worker.example/visits', { method, headers: { Origin: origin } });
test('global counter persists increments and GET does not increment', async () => {
    const storage = bucket(), env = { MY_BUCKET: storage };
    assert.equal((await (await worker.fetch(request('GET'), env)).json()).count, 0);
    for (let count = 1; count <= 3; count++) {
        const response = await worker.fetch(request(), env);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        assert.equal((await response.json()).count, count);
    }
    assert.equal((await (await worker.fetch(request('GET'), env)).json()).count, 3);
    assert.equal(storage.writes, 3);
});
test('concurrent visits are counted without lost increments', async () => {
    const storage = bucket();
    const responses = await Promise.all(Array.from({ length: 6 }, () => worker.fetch(request(), { MY_BUCKET: storage })));
    assert.ok(responses.every(response => response.status === 200));
    assert.equal(storage.value, 6);
});
test('foreign origins and local previews cannot increment the public counter', async () => {
    const storage = bucket();
    for (const origin of ['https://foreign.example', 'http://127.0.0.1:8000', 'null']) {
        assert.equal((await worker.fetch(request('POST', origin), { MY_BUCKET: storage })).status, 403);
    }
    assert.equal(storage.writes, 0);
    assert.equal((await worker.fetch(request('DELETE'), { MY_BUCKET: storage })).status, 405);
});
test('storage failure or invalid data never resets the count or invents a total', async () => {
    assert.equal((await worker.fetch(request(), {})).status, 503);
    const storage = bucket(); storage.value = 'invalid';
    const response = await worker.fetch(request(), { MY_BUCKET: storage });
    assert.equal(response.status, 503);
    assert.equal(storage.writes, 0);
    assert.equal('count' in await response.json(), false);
});
test('frontend counts one page load and uses honest unavailable state', async () => {
    for (const ok of [true, false]) {
        const registrations = [], calls = [], counter = {}, wrapper = { setAttribute() {} };
        const context = vm.createContext({
            document: { getElementById: id => id === 'visit-count' ? counter : wrapper, addEventListener: (...args) => registrations.push(args) },
            location: { hostname: '127.0.0.1' }, AbortController, setTimeout: () => 1, clearTimeout() {},
            fetch: async (...args) => { calls.push(args); return { ok, json: async () => ({ count: 27 }) }; }
        });
        vm.runInContext(fs.readFileSync(new URL('../js/visits.js', import.meta.url), 'utf8'), context);
        assert.equal(registrations.length, 1);
        assert.equal(registrations[0][0], 'DOMContentLoaded');
        assert.equal(registrations[0][2].once, true);
        await registrations[0][1]();
        assert.equal(calls.length, 1);
        assert.equal(calls[0][0], '/visits');
        assert.equal(calls[0][1].method, 'POST');
        assert.equal(counter.textContent, ok ? '000027' : '—');
    }
});

function visit(ip, params = '') {
    const req = new Request('https://worker.example/visits?mode=web&source=instagram' + params, {
        method: 'POST',
        headers: {
            Origin: 'https://ncc.ar', 'User-Agent': 'Mozilla/5.0 (iPhone) Mobile/0000 Safari/604.1',
            'X-Forwarded-For': '198.51.100.99', ...(ip ? { 'CF-Connecting-IP': ip } : {})
        }
    });
    req.cf = { country: 'AR' };
    return req;
}

test('D1 imports the previous total once and groups concurrent requests into IP sessions', async () => {
    const storage = bucket(), env = { MY_BUCKET: storage, SITE_DB: database() }, db = env.SITE_DB.db;
    db.exec('DROP TABLE visit_counter; DROP TABLE visit_networks; DROP TABLE listener_tracking; DROP TABLE listener_networks;');
    storage.value = 73;
    const hit = async (...args) => {
        const response = await worker.fetch(visit(...args), env);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        const body = await response.json();
        assert.deepEqual(Object.keys(body), ['count']);
        return body.count;
    };
    const results = await Promise.all(Array.from({ length: 8 }, () => hit('2001:db8::1')));
    assert.deepEqual([...new Set(results)], [74]);
    assert.equal(await hit('2001:0DB8:0000::01', '&nav=reload'), 74);
    storage.value = 7;
    assert.equal(await hit('192.0.2.2'), 75);
    const query = sql => db.prepare(sql).get();
    assert.equal(query('SELECT COUNT(DISTINCT token) AS n FROM visit_networks').n, 2);
    assert.equal(query("SELECT SUM(count) AS n FROM analytics_daily WHERE event='page_view'").n, 10);
    assert.equal(query("SELECT count FROM analytics_daily WHERE event='reload'").count, 1);
    assert.equal(query("SELECT count FROM analytics_daily WHERE event='visit' AND detail='new'").count, 2);
    const context = JSON.parse(query("SELECT detail FROM analytics_daily WHERE event='page_view'").detail);
    assert.deepEqual(context, { browser:'Safari', mode:'Navegador', device:'Celular', country:'AR', source:'instagram' });
    const data = JSON.stringify(db.prepare('SELECT * FROM visit_networks').all()) + JSON.stringify(context);
    assert.doesNotMatch(data, /2001:db8|192\.0\.2|198\.51\.100|Mozilla/);
    assert.equal(storage.writes, 0);
    assert.deepEqual(await (await worker.fetch(request('GET'), env)).json(), { count:75 });
    assert.equal((await worker.fetch(request('POST','https://foreign.example'), env)).status, 403);
    assert.equal(query('SELECT total FROM visit_counter').total, 75);
});

test('activity extends the window, returns after inactivity count again, and expired tokens are pruned', async () => {
    const env = { MY_BUCKET: bucket(), SITE_DB: database() }, db = env.SITE_DB.db;
    const hit = async () => (await (await worker.fetch(visit('192.0.2.1'), env)).json()).count;
    assert.equal(await hit(), 1);
    db.exec("UPDATE visit_networks SET day=date('now','-1 day'),last_seen=unixepoch('now')-1700");
    assert.equal(await hit(), 1);
    assert.equal(await hit(), 1);
    db.exec("UPDATE visit_networks SET last_seen=unixepoch('now')-1800");
    assert.equal(await hit(), 2);
    assert.equal(db.prepare("SELECT count FROM analytics_daily WHERE event='visit' AND detail='return'").get().count, 1);
    db.exec("DELETE FROM visit_networks WHERE day=date('now'); UPDATE visit_networks SET day=date('now','-90 days')");
    assert.equal(await hit(), 3);
    assert.equal(db.prepare("SELECT count FROM analytics_daily WHERE event='visit' AND detail='new'").get().count, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM visit_networks').get().n, 1);
});

test('missing edge IP is not conflated with another IP and a broken seed never resets the total', async () => {
    const storage = bucket(), env = { MY_BUCKET: storage, SITE_DB: database() }, db = env.SITE_DB.db;
    storage.value = 'bad';
    assert.equal((await worker.fetch(visit('192.0.2.9'), env)).status, 503);
    assert.equal(db.prepare('SELECT * FROM visit_counter').get(), undefined);
    storage.value = 1;
    for (const ip of [null, 'garbage']) assert.ok((await worker.fetch(visit(ip), env)).ok);
    assert.equal(db.prepare("SELECT count FROM analytics_daily WHERE event='visit' AND detail='unknown'").get().count, 2);
    assert.equal(db.prepare('SELECT * FROM visit_networks').get(), undefined);
    assert.equal(db.prepare('SELECT total FROM visit_counter').get().total, 3);
});

test('browser sends only navigation categories, never the referring URL', async () => {
    let endpoint;
    const context = vm.createContext({
        document: { getElementById: () => ({ setAttribute() {} }), addEventListener() {}, referrer: 'https://l.instagram.com/path?private=1' },
        location: { hostname:'ncc.ar' }, clientMode: () => 'app', performance: { getEntriesByType: () => [{type:'reload'}] },
        AbortController, setTimeout, clearTimeout, URL,
        fetch: async path => { endpoint = path; return Response.json({ count: 10 }); }
    });
    vm.runInContext(fs.readFileSync('js/visits.js', 'utf8'), context);
    await context.loadVisitCount();
    assert.equal(new URL(endpoint).search, '?mode=app&source=instagram&nav=reload');
});

test('a single session check protects the first visit and play, including after admin sign-out', async () => {
    const sets = fs.readFileSync('js/sets.js', 'utf8');
    const visits = fs.readFileSync('js/visits.js', 'utf8');
    async function load(active, cookie = '') {
        const calls = [];
        let checks = 0;
        const context = vm.createContext({
            document: { cookie, getElementById: () => ({ setAttribute() {} }), addEventListener() {} },
            location:{hostname:'ncc.ar'}, api:'/api', usesHostedProxy:false, clientMode: () => 'web',
            AbortController, setTimeout, clearTimeout, performance, URL,
            request: async () => { checks++; if (!active) throw new Error('401'); return { admin:true }; },
            fetch: async (path, options) => { calls.push([new URL(path,'https://ncc.ar').pathname, options.method]); return Response.json({ count: 10 }); }
        });
        vm.runInContext('let admin = false;\n' + sets.slice(sets.indexOf('const excludeKey'),sets.indexOf('function favoriteChanged')) +
            '\nglobalThis.NCCSets = {excludeTraffic};\n' + visits, context);
        await Promise.all([context.loadVisitCount(), context.sendAnalytics({event:'play_start'})]);
        return {calls, checks, cookie:context.document.cookie.split(';')[0]};
    }
    const admin = await load(true);
    assert.equal(admin.checks, 1);
    assert.deepEqual(admin.calls, [['/visits','GET']]);
    assert.deepEqual((await load(false,admin.cookie)).calls, admin.calls);
    const guest = await load(false);
    assert.equal(guest.checks, 1);
    assert.deepEqual(guest.calls.sort(), [['/api/analytics','POST'],['/visits','POST']]);
});
