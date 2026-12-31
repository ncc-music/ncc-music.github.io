const AUDIO_EXTENSIONS = new Set(["flac", "wav", "mp3", "ogg", "m4a", "aac"]);
const R2_PUBLIC_URL = "https://pub-a23ce9da093b4cbf812140922221fc46.r2.dev";
const DEFAULT_ALLOWED_ORIGINS = [
    "https://www.ncc.ar",
    "https://ncc.ar",
    "https://ncc-music.github.io",
];

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (request.method === "OPTIONS") {
            return new Response(null, { headers: corsHeaders(request, env) });
        }

        if (url.pathname === '/sitemap.xml' || url.pathname === '/api/sitemap.xml') return handleSitemap(request, env);
        if (url.pathname.startsWith('/set/')) return handleSetPage(request, env);
        if (url.pathname.startsWith('/api/') || url.pathname === '/sets' || url.pathname.startsWith('/admin/') || /^\/sets\/[^/]+\/(?:likes|community|comments|fire)$/.test(url.pathname)) return handleSetService(request, env);
        if (url.pathname === "/visits") return handleVisits(request, env);

        if (request.method !== "GET") {
            return jsonResponse({ error: "Method not allowed" }, request, env, 405);
        }

        if (url.pathname.startsWith("/audio/")) {
            return streamAudio(url, request, env);
        }

        if (url.pathname !== "/" && url.pathname !== "/playlist") {
            return jsonResponse({ error: "Not found" }, request, env, 404);
        }

        const prefix = url.searchParams.get("prefix") ?? env.AUDIO_PREFIX ?? "";
        const publicBaseUrl = (env.R2_PUBLIC_URL || R2_PUBLIC_URL).replace(/\/$/, "");

        if (!publicBaseUrl) {
            return jsonResponse({ error: "Missing R2_PUBLIC_URL variable" }, request, env, 500);
        }

        const bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
        if (!bucket) {
            return jsonResponse({ error: "Missing R2 bucket binding" }, request, env, 500);
        }

        if (env.SITE_DB) {
            try {
                const tracks = (await catalogue(env, url.origin)).filter(track => track.key.startsWith(prefix));
                return jsonResponse({ tracks, count: tracks.length, prefix }, request, env, 200, { 'Cache-Control': 'no-store' });
            } catch { return jsonResponse({ error: 'Catalogue unavailable' }, request, env, 503); }
        }
        const objects = await listAllAudioObjects(bucket, prefix);
        const tracks = objects.map((object) => ({
            key: object.key,
            name: object.customMetadata?.title || titleFromKey(object.key),
            artist: object.customMetadata?.artist || "Nicolás Cardú",
            url: `${publicBaseUrl}/${encodePath(object.key)}`,
            waveformUrl: `${url.origin}/audio/${encodePath(object.key)}`,
            size: object.size,
            uploaded: object.uploaded?.toISOString(),
            contentType: object.httpMetadata?.contentType || contentTypeFromKey(object.key),
        }));

        return jsonResponse({
            tracks,
            count: tracks.length,
            prefix,
        }, request, env, 200, {
            "Cache-Control": "public, max-age=60",
        });
    },
};

async function streamAudio(url, request, env) {
    const bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
    if (!bucket) {
        return jsonResponse({ error: "Missing R2 bucket binding" }, request, env, 500);
    }

    let key;
    try { key = decodePath(url.pathname.slice("/audio/".length)); } catch { return jsonResponse({ error: 'Invalid path' }, request, env, 400); }
    if (!isAudioKey(key) || !COLLECTIONS.some(prefix => key.startsWith(prefix)) || key.split('/').includes('..')) return jsonResponse({ error: 'Not found' }, request, env, 404);
    const object = await bucket.get(key);

    if (!object) {
        return jsonResponse({ error: "Audio not found" }, request, env, 404);
    }

    return new Response(object.body, {
        headers: {
            ...Object.fromEntries(corsHeaders(request, env)),
            "Cache-Control": "public, max-age=31536000, immutable",
            "Content-Length": object.size.toString(),
            "Content-Type": object.httpMetadata?.contentType || contentTypeFromKey(key),
            "ETag": object.httpEtag,
        },
    });
}

async function listAllAudioObjects(bucket, prefix) {
    const objects = [];
    let cursor;

    do {
        const listed = await bucket.list({
            prefix,
            cursor,
            limit: 1000,
            include: ["httpMetadata", "customMetadata"],
        });

        objects.push(...listed.objects.filter((object) => isAudioKey(object.key)));
        cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);

    return objects.sort((a, b) => a.key.localeCompare(b.key, undefined, {
        numeric: true,
        sensitivity: "base",
    }));
}

function isAudioKey(key) {
    const extension = key.split(".").pop()?.toLowerCase();
    return AUDIO_EXTENSIONS.has(extension);
}

function titleFromKey(key) {
    const filename = key.split("/").pop() || key;
    return filename.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
}

function contentTypeFromKey(key) {
    const extension = key.split(".").pop()?.toLowerCase();

    switch (extension) {
        case "flac":
            return "audio/flac";
        case "wav":
            return "audio/wav";
        case "mp3":
            return "audio/mpeg";
        case "ogg":
            return "audio/ogg";
        case "m4a":
            return "audio/mp4";
        case "aac":
            return "audio/aac";
        default:
            return "application/octet-stream";
    }
}

function encodePath(path) {
    return path.split("/").map(encodeURIComponent).join("/");
}

function decodePath(path) {
    return path.split("/").map(decodeURIComponent).join("/");
}

function jsonResponse(body, request, env, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(body, null, 2), {
        status,
        headers: {
            ...Object.fromEntries(corsHeaders(request, env)),
            "Content-Type": "application/json; charset=utf-8",
            ...extraHeaders,
        },
    });
}

function corsHeaders(request, env) {
    const origin = request.headers.get("Origin");
    const configuredOrigins = [env.ALLOWED_ORIGINS, env.ALLOWED_ORIGIN]
        .filter(Boolean)
        .flatMap((allowedOrigin) => allowedOrigin.split(",").map((item) => item.trim()))
        .filter(Boolean);
    const allowedOrigins = [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...configuredOrigins])];
    const allowedOrigin = origin && (allowedOrigins.includes(origin) || isLocalOrigin(origin))
        ? origin
        : allowedOrigins[0];

    return new Headers({
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Range",
        "Access-Control-Expose-Headers": "Content-Length, Content-Type, ETag",
        "Vary": "Origin",
    });
}

function isLocalOrigin(origin) {
    return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
}

// Keep the public response limited to the counter. R2 is the starting value for D1.
async function handleVisits(request, env) {
    const headers = { "Cache-Control": "no-store" };
    if (!["GET", "POST"].includes(request.method)) {
        return jsonResponse({ error: "Method not allowed" }, request, env, 405, headers);
    }
    const allowed = [...DEFAULT_ALLOWED_ORIGINS, ...[env.ALLOWED_ORIGINS, env.ALLOWED_ORIGIN]
        .filter(Boolean).flatMap(value => value.split(",").map(item => item.trim()))];
    if (request.method === "POST" && !allowed.includes(request.headers.get("Origin"))) {
        return jsonResponse({ error: "Origin not allowed" }, request, env, 403, headers);
    }
    const bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
    if (!bucket) return jsonResponse({ error: "Counter unavailable" }, request, env, 503, headers);
    try {
        if (env.SITE_DB) {
            const count = await siteVisits(request, env, bucket);
            return jsonResponse({ count }, request, env, 200, headers);
        }
        const key = "__site/visits.json";
        for (let attempt = 0; attempt < 8; attempt++) {
            const current = await bucket.get(key);
            const count = current ? (await current.json()).count : 0;
            if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid stored counter");
            if (request.method === "GET") return jsonResponse({ count }, request, env, 200, headers);
            if (!Number.isSafeInteger(count + 1)) throw new Error("Counter limit");
            const saved = await bucket.put(key, JSON.stringify({ count: count + 1 }), {
                onlyIf: current ? { etagMatches: current.etag } : new Headers({ "If-None-Match": "*" }),
                httpMetadata: { contentType: "application/json" }
            });
            if (saved) return jsonResponse({ count: count + 1 }, request, env, 200, headers);
        }
        throw new Error("Counter busy");
    } catch {
        return jsonResponse({ error: "Counter unavailable" }, request, env, 503, headers);
    }
}

// BEGIN SET SERVICE
// Bundled into cloudflare-worker.js by scripts/bundle-worker.mjs.
const COLLECTIONS = ['techno-freaks/', 'chill-out/', 'radio/'];
const ORIGIN = 'https://ncc.ar';
const jwksCache = new Map();
const encoder = new TextEncoder();
const communitySchemaReady = new WeakSet();
const analyticsSchemaReady = new WeakSet();
const setOrganisationReady = new WeakSet();
async function stableId(key) {
    const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(key));
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
function slugify(title) {
    return title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'set';
}
const validPublicSlug = value => typeof value === 'string' && value.length >= 3 && value.length <= 80
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && !value.startsWith('ncc-records-');
function compactSlugBase(legacySlug, id) {
    const idSuffix = `-${id.slice(0, 8)}`;
    const withoutId = legacySlug.endsWith(idSuffix) ? legacySlug.slice(0, -idSuffix.length) : legacySlug;
    return withoutId.replace(/^ncc-records-/, '') || `set-${id.slice(0, 8)}`;
}
function assignPublicSlugs(tracks) {
    const used = new Set();
    const ordered = [...tracks].sort((a, b) => {
        const aTime = Date.parse(a.slugPriority || '') || Number.MAX_SAFE_INTEGER;
        const bTime = Date.parse(b.slugPriority || '') || Number.MAX_SAFE_INTEGER;
        return aTime - bTime || a.legacySlug.localeCompare(b.legacySlug, 'en', { numeric: true });
    });
    for (const track of ordered) {
        const base = compactSlugBase(track.legacySlug, track.id);
        let candidate = base;
        for (let suffix = 2; used.has(candidate); suffix++) candidate = `${base}-${suffix}`;
        used.add(candidate);
        track.slug = candidate;
        delete track.slugPriority;
    }
    return tracks;
}
function parseList(value) {
    try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; }
    catch { return []; }
}
async function ensureSetOrganisation(env) {
    if (!env.SITE_DB || setOrganisationReady.has(env.SITE_DB)) return;
    for (const [column, definition] of [['notes', "TEXT NOT NULL DEFAULT ''"], ['tags', "TEXT NOT NULL DEFAULT '[]'"], ['sort_order', 'INTEGER'], ['animation_poster_key', "TEXT NOT NULL DEFAULT ''"], ['animation_video_key', "TEXT NOT NULL DEFAULT ''"]]) {
        try { await env.SITE_DB.prepare(`SELECT ${column} FROM sets LIMIT 0`).all(); }
        catch {
            try { await env.SITE_DB.prepare(`ALTER TABLE sets ADD COLUMN ${column} ${definition}`).run(); }
            catch (error) { if (!/duplicate column/i.test(String(error?.message || error))) throw error; }
        }
    }
    await env.SITE_DB.prepare('CREATE TABLE IF NOT EXISTS set_slug_aliases (slug TEXT PRIMARY KEY, set_id TEXT NOT NULL)').run();
    await env.SITE_DB.prepare('CREATE INDEX IF NOT EXISTS set_slug_aliases_set_id ON set_slug_aliases (set_id)').run();
    await env.SITE_DB.prepare(`CREATE TABLE IF NOT EXISTS set_audio_revisions (
        revision TEXT PRIMARY KEY,
        set_id TEXT NOT NULL,
        audio_key TEXT NOT NULL,
        original_version TEXT NOT NULL,
        upload_id TEXT NOT NULL,
        size INTEGER NOT NULL,
        duration REAL NOT NULL,
        peaks TEXT,
        parts TEXT NOT NULL DEFAULT '{}',
        created TEXT NOT NULL DEFAULT (datetime('now')),
        finishing TEXT
    );`).run();
    setOrganisationReady.add(env.SITE_DB);
}
function compareCatalogueTracks(a, b) {
    const group = COLLECTIONS.findIndex(prefix => a.key.startsWith(prefix)) - COLLECTIONS.findIndex(prefix => b.key.startsWith(prefix));
    if (group) return group;
    const aOrdered = Number.isSafeInteger(a.sortOrder), bOrdered = Number.isSafeInteger(b.sortOrder);
    if (aOrdered && bOrdered && a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (aOrdered !== bOrdered) return aOrdered ? -1 : 1;
    const chronological = (a.date || a.uploaded || a.key).localeCompare(b.date || b.uploaded || b.key, undefined, { numeric: true, sensitivity: 'base' });
    return chronological || a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
}
async function catalogue(env, origin, includeDrafts = false) {
    const bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
    if (!bucket) throw new Error('Storage unavailable');
    await ensureSetOrganisation(env);
    const rows = env.SITE_DB ? (await env.SITE_DB.prepare('SELECT * FROM sets').all()).results : [];
    const counts = env.SITE_DB ? (await env.SITE_DB.prepare("SELECT set_id, COUNT(*) AS count FROM likes WHERE set_id <> 'manifesto' GROUP BY set_id").all()).results : [];
    const metadata = new Map(rows.map(row => [row.audio_key, row]));
    const likes = new Map(counts.map(row => [row.set_id, row.count]));
    const groups = await Promise.all(COLLECTIONS.map(prefix => listAllAudioObjects(bucket, prefix)));
    const base = (env.R2_PUBLIC_URL || R2_PUBLIC_URL).replace(/\/$/, '');
    const objects = groups.flat();
    const revisions = env.SITE_DB && objects.some(object => object.customMetadata?.nccaudiorevision)
        ? (await env.SITE_DB.prepare('SELECT revision, duration, peaks FROM set_audio_revisions WHERE finishing IS NOT NULL').all()).results : [];
    const audioData = new Map(revisions.map(row => [row.revision, row]));
    const activeKeys = new Set(objects.map(object => object.key));
    const activeTracks = await Promise.all(objects.map(async object => {
        const saved = metadata.get(object.key);
        const audioRevision = object.customMetadata?.nccaudiorevision || '';
        const audio = audioRevision ? audioData.get(audioRevision) : saved;
        const suffix = audioRevision ? '?v=' + encodeURIComponent(audioRevision) : '';
        const uploaded = object.customMetadata?.nccuploaded ?? object.uploaded?.toISOString?.() ?? '';
        const id = saved?.id || await stableId(object.key);
        const name = saved?.title || object.customMetadata?.title || titleFromKey(object.key);
        const legacySlug = saved?.slug || `${slugify(titleFromKey(object.key))}-${id.slice(0, 8)}`;
        return {
            id, key: object.key, name, artist: object.customMetadata?.artist || 'Nicolás Cardú',
            slug: '', legacySlug, slugPriority: uploaded || saved?.updated_at || '',
            date: saved?.date || '', notes: saved?.notes || '', tracklist: saved ? parseList(saved.tracklist) : [], tags: saved ? parseList(saved.tags) : [],
            sortOrder: Number.isSafeInteger(saved?.sort_order) ? saved.sort_order : null, uploaded,
            published: saved ? Boolean(saved.published) : true, version: saved?.version || 0,
            audioRevision, duration: audio?.duration, peaks: audio?.peaks ? JSON.parse(audio.peaks) : null,
            animationPosterKey: saved?.animation_poster_key || '', animationVideoKey: saved?.animation_video_key || '',
            animationPosterUrl: saved?.animation_poster_key ? `${base}/${encodePath(saved.animation_poster_key)}?v=${saved.version || 1}` : '',
            animationVideoUrl: saved?.animation_video_key ? `${base}/${encodePath(saved.animation_video_key)}?v=${saved.version || 1}` : '',
            likes: env.SITE_DB ? likes.get(id) || 0 : null,
            url: `${base}/${encodePath(object.key)}${suffix}`, waveformUrl: `${origin}/api/audio/${encodePath(object.key)}${suffix}`,
            size: object.size, contentType: object.httpMetadata?.contentType || contentTypeFromKey(object.key), available: true
        };
    }));
    // Keep published tracklists searchable after an audio object is retired from R2.
    const archivedTracks = rows.filter(row => !activeKeys.has(row.audio_key)).map(row => ({
        id: row.id, key: row.audio_key, name: row.title, artist: 'Nicolás Cardú', slug: '', legacySlug: row.slug, slugPriority: row.updated_at || '',
        date: row.date || '', notes: row.notes || '', tracklist: parseList(row.tracklist), tags: parseList(row.tags),
        sortOrder: Number.isSafeInteger(row.sort_order) ? row.sort_order : null, uploaded: '', published: Boolean(row.published),
        version: row.version || 0, peaks: row.peaks ? JSON.parse(row.peaks) : null,
        animationPosterKey: row.animation_poster_key || '', animationVideoKey: row.animation_video_key || '',
        animationPosterUrl: row.animation_poster_key ? `${base}/${encodePath(row.animation_poster_key)}?v=${row.version || 1}` : '',
        animationVideoUrl: row.animation_video_key ? `${base}/${encodePath(row.animation_video_key)}?v=${row.version || 1}` : '',
        likes: env.SITE_DB ? likes.get(row.id) || 0 : null, url: '', waveformUrl: '', size: 0,
        contentType: contentTypeFromKey(row.audio_key), available: false
    }));
    const tracks = assignPublicSlugs([...activeTracks, ...archivedTracks]).sort(compareCatalogueTracks);
    return tracks.filter(track => includeDrafts || track.published);
}
// Read the same measured play totals in both the public and private catalogues.
async function catalogueWithPlays(env, origin, includeDrafts = false) {
    const tracks = await catalogue(env, origin, includeDrafts);
    if (env.SITE_DB) {
        try {
            await ensureAnalyticsSchema(env);
            const { results } = await env.SITE_DB.prepare(
                "SELECT set_id, SUM(count) AS total FROM analytics_daily WHERE event='play_start' GROUP BY set_id"
            ).all();
            const totals = new Map(results.map(row => [row.set_id, Number(row.total)]));
            for (const track of tracks) track.playCount = totals.get(track.id) ?? 0;
        } catch { /* Keep playback available; missing counts are not zero. */ }
    }
    return tracks;
}
function writeOriginAllowed(request, env) {
    const allowed = [...DEFAULT_ALLOWED_ORIGINS, ...(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim())];
    return allowed.includes(request.headers.get('Origin'));
}
function bytesFromBase64URL(value) {
    const text = value.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(text.padEnd(Math.ceil(text.length / 4) * 4, '=')), c => c.charCodeAt(0));
}
async function verifyAdmin(request, env) {
    // Every request is verified, including requests made directly to workers.dev.
    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
    const domain = env.ACCESS_TEAM_DOMAIN.replace(/^https:\/\//, '').replace(/\/$/, '');
    if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain)) return false;
    const token = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!token || token.length > 16384) return false;
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return false;
        const header = JSON.parse(new TextDecoder().decode(bytesFromBase64URL(parts[0])));
        const claims = JSON.parse(new TextDecoder().decode(bytesFromBase64URL(parts[1])));
        const now = Date.now() / 1000;
        if (header.alg !== 'RS256' || claims.iss !== `https://${domain}` || !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUD)
            || !Number.isFinite(claims.exp) || claims.exp <= now || (claims.nbf && claims.nbf > now)
            || claims.email?.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return false;
        let cached = jwksCache.get(domain);
        if (!cached || cached.expires < Date.now() || !cached.keys.some(key => key.kid === header.kid)) {
            const response = await fetch(`https://${domain}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) return false;
            cached = { keys: (await response.json()).keys, expires: Date.now() + 300000 };
            jwksCache.set(domain, cached);
        }
        const jwk = cached.keys.find(key => key.kid === header.kid && key.kty === 'RSA');
        if (!jwk) return false;
        const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
        return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytesFromBase64URL(parts[2]), encoder.encode(parts.slice(0, 2).join('.')));
    } catch { return false; }
}
async function readSmallJSON(request) {
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new Error('JSON required');
    // Bound streamed bodies as well as bodies with Content-Length.
    const reader = request.body?.getReader();
    if (!reader) throw new Error('Body required');
    const chunks = []; let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 131072) { await reader.cancel(); throw new Error('Body too large'); }
        chunks.push(value);
    }
    const body = new Uint8Array(total); let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
    return JSON.parse(new TextDecoder().decode(body));
}
function validPeaks(peaks) {
    return peaks === undefined || peaks === null || Array.isArray(peaks) && peaks.length >= 50 && peaks.length <= 2000 && peaks.every(p => Number.isFinite(p) && p >= 0 && p <= 1);
}
function validSetInput(value) {
    return typeof value.title === 'string' && value.title.trim().length > 0 && value.title.length <= 240
        && validPublicSlug(value.slug)
        && typeof value.date === 'string' && (value.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(value.date) && new Date(value.date).toISOString().slice(0, 10) === value.date)
        && (value.notes === undefined || typeof value.notes === 'string' && value.notes.length <= 4000)
        && Array.isArray(value.tracklist) && value.tracklist.length <= 500 && value.tracklist.every(line => typeof line === 'string' && line.length <= 1000)
        && (value.tags === undefined || Array.isArray(value.tags) && value.tags.length <= 12 && value.tags.every(tag => typeof tag === 'string' && tag.trim().length > 0 && tag.trim().length <= 32))
        && (value.sortOrder === undefined || value.sortOrder === null || Number.isSafeInteger(value.sortOrder) && value.sortOrder >= 0 && value.sortOrder <= 100000)
        && typeof value.published === 'boolean' && Number.isSafeInteger(value.version) && value.version >= 0
        && (value.animationPosterKey === undefined || typeof value.animationPosterKey === 'string' && (value.animationPosterKey === '' || /^__site\/set-media\/[a-f0-9]{20}\/poster\.png$/.test(value.animationPosterKey)))
        && (value.animationVideoKey === undefined || typeof value.animationVideoKey === 'string' && (value.animationVideoKey === '' || /^__site\/set-media\/[a-f0-9]{20}\/animation\.mp4$/.test(value.animationVideoKey)))
        && validPeaks(value.peaks);
}
function validSetMedia(bytes, kind) {
    if (kind === 'poster') return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((value, index) => bytes[index] === value);
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
}
const MAX_SET_VIDEO_MB = 90;
async function openSetVideo(body) {
    const reader = body.getReader();
    const header = new Uint8Array(12);
    const chunks = [];
    let offset = 0;
    while (offset < header.length) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value.length) continue;
        const prefix = value.subarray(0, header.length - offset);
        header.set(prefix, offset);
        offset += prefix.length;
        chunks.push(value);
    }
    if (offset !== header.length || !validSetMedia(header, 'video')) {
        await reader.cancel();
        return null;
    }
    return new ReadableStream({
        async pull(controller) {
            if (chunks.length) {
                controller.enqueue(chunks.shift());
                return;
            }
            const { value, done } = await reader.read();
            if (done) controller.close();
            else controller.enqueue(value);
        },
        cancel: reason => reader.cancel(reason)
    });
}
const AUDIO_PART_SIZE = 8 * 1024 * 1024;
function validAudioHeader(bytes, key) {
    const tag = String.fromCharCode(...bytes.subarray(0, 12));
    const sync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    switch (key.split('.').pop().toLowerCase()) {
        case 'flac': return tag.startsWith('fLaC');
        case 'wav': return /^(RIFF|RF64|BW64)/.test(tag) && tag.slice(8) === 'WAVE';
        case 'ogg': return tag.startsWith('OggS');
        case 'm4a': return tag.slice(4, 8) === 'ftyp';
        case 'mp3': return tag.startsWith('ID3') || sync && (bytes[1] & 6) === 2;
        case 'aac': return tag.startsWith('ID3') || sync && (bytes[1] & 0xf6) === 0xf0;
        default: return false;
    }
}
async function replaceSetAudio(request, env, reply, match) {
    const [, id, revision, part] = match;
    if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
    const db = env.SITE_DB, bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
    if (!bucket) return reply({ error: 'Almacenamiento no disponible.' }, 503);
    await ensureSetOrganisation(env);
    const conflict = () => reply({ error: 'El audio cambió o la carga venció. Volvé a abrir la ficha.' }, 409);
    if (!revision && request.method === 'POST') {
        let input;
        try { input = await readSmallJSON(request); } catch { return reply({ error: 'Datos inválidos.' }, 400); }
        const track = (await catalogue(env, new URL(request.url).origin, true)).find(item => item.id === id);
        if (!track?.available) return reply({ error: 'Audio no encontrado.' }, 404);
        const ext = track.key.split('.').pop().toLowerCase();
        if (input?.format !== ext || !Number.isSafeInteger(input.size) || input.size < 44 || input.size > 10000 * AUDIO_PART_SIZE
            || !Number.isFinite(input.duration) || input.duration <= 0 || !validPeaks(input.peaks) || (ext === 'flac' && !input.peaks)) {
            return reply({ error: 'Revisá el formato y la duración del audio.' }, 400);
        }
        const original = await bucket.head(track.key);
        if (!original || (original.customMetadata?.nccaudiorevision || '') !== input.previous) return conflict();
        const token = crypto.randomUUID();
        const upload = await bucket.createMultipartUpload(track.key, {
            httpMetadata: { ...original.httpMetadata, contentType: contentTypeFromKey(track.key) },
            customMetadata: { ...original.customMetadata, nccuploaded: track.uploaded, nccaudiorevision: token }
        });
        try {
            await db.batch([
                db.prepare("DELETE FROM set_audio_revisions WHERE finishing IS NULL AND created < datetime('now', '-7 days')"),
                db.prepare('INSERT INTO set_audio_revisions (revision,set_id,audio_key,original_version,upload_id,size,duration,peaks) VALUES (?,?,?,?,?,?,?,?)')
                    .bind(token, id, track.key, original.version, upload.uploadId, input.size, input.duration, JSON.stringify(input.peaks ?? null))
            ]);
        } catch (error) { await upload.abort().catch(() => {}); throw error; }
        return reply({ revision: token, partSize: AUDIO_PART_SIZE });
    }
    if (!revision) return reply({ error: 'Método no permitido.' }, 405);
    const row = (await db.prepare('SELECT * FROM set_audio_revisions WHERE revision = ? AND set_id = ?').bind(revision, id).all()).results[0];
    if (!row || row.finishing) return conflict();
    const upload = bucket.resumeMultipartUpload(row.audio_key, row.upload_id);
    const count = Math.ceil(row.size / AUDIO_PART_SIZE);
    if (part && request.method === 'PUT') {
        const number = Number(part);
        const length = Math.min(AUDIO_PART_SIZE, row.size - (number - 1) * AUDIO_PART_SIZE);
        if (number < 1 || number > count || !request.body || Number(request.headers.get('Content-Length')) !== length) {
            return reply({ error: 'Tamaño de bloque incorrecto.' }, 400);
        }
        // Keep at most one bounded part in memory. R2 verifies its ETag again at completion.
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.length !== length || number === 1 && !validAudioHeader(bytes, row.audio_key)) {
            return reply({ error: 'El archivo está incompleto o no coincide con el formato original.' }, 400);
        }
        const { etag } = await upload.uploadPart(number, bytes);
        const saved = await db.prepare("UPDATE set_audio_revisions SET parts = json_set(parts, ?, ?) WHERE revision = ? AND finishing IS NULL")
            .bind(`$."${number}"`, etag, revision).run();
        return saved.meta.changes ? reply({ received: number }) : conflict();
    }
    if (!part && request.method === 'DELETE') {
        const deleted = await db.prepare('DELETE FROM set_audio_revisions WHERE revision = ? AND finishing IS NULL').bind(revision).run();
        if (!deleted.meta.changes) return conflict();
        await upload.abort();
        return reply({ cancelled: true });
    }
    if (part || request.method !== 'POST') return reply({ error: 'Método no permitido.' }, 405);
    const etags = JSON.parse(row.parts);
    const parts = Array.from({ length: count }, (_, i) => ({ partNumber: i + 1, etag: etags[i + 1] }));
    if (parts.some(item => !item.etag)) return reply({ error: 'Faltan bloques del audio.' }, 409);
    // Stage the waveform before the atomic R2 swap. Only the revision on the visible object is read.
    const claim = await db.prepare(`UPDATE set_audio_revisions SET finishing = datetime('now')
        WHERE revision = ? AND finishing IS NULL AND NOT EXISTS (
            SELECT 1 FROM set_audio_revisions WHERE set_id = ? AND original_version = ? AND finishing > datetime('now','-5 minutes')
        )`).bind(revision, id, row.original_version).run();
    if (!claim.meta.changes) return conflict();
    const original = await bucket.head(row.audio_key);
    if (original?.version !== row.original_version) {
        await upload.abort().catch(() => {});
        await db.prepare('DELETE FROM set_audio_revisions WHERE revision = ?').bind(revision).run();
        return conflict();
    }
    try {
        await upload.complete(parts);
    } catch (error) {
        // A lost completion response may still mean that the object is already live.
        if ((await bucket.head(row.audio_key))?.customMetadata?.nccaudiorevision !== revision) {
            await db.prepare('UPDATE set_audio_revisions SET finishing = NULL WHERE revision = ?').bind(revision).run();
            throw error;
        }
    }
    const previous = original.customMetadata?.nccaudiorevision;
    if (previous) await db.prepare('DELETE FROM set_audio_revisions WHERE revision = ? AND set_id = ?').bind(previous, id).run().catch(() => {});
    return reply({ replaced: true, revision });
}
const validVisitor = value => /^[a-f0-9-]{36}$/.test(value || '');
const cleanCommunityText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ? value.trim() : '';
async function ensureCommunitySchema(env) {
    if (communitySchemaReady.has(env.SITE_DB)) return;
    for (const [column, definition] of [['position_seconds', 'REAL'], ['hidden', 'INTEGER NOT NULL DEFAULT 0'], ['moderated_at', 'TEXT']]) {
        try { await env.SITE_DB.prepare(`SELECT ${column} FROM comments LIMIT 0`).all(); }
        catch {
            try { await env.SITE_DB.prepare(`ALTER TABLE comments ADD COLUMN ${column} ${definition}`).run(); }
            catch (error) { if (!/duplicate column/i.test(String(error?.message || error))) throw error; }
        }
    }
    communitySchemaReady.add(env.SITE_DB);
}
async function ensureAnalyticsSchema(env) {
    if (analyticsSchemaReady.has(env.SITE_DB)) return;
    await env.SITE_DB.prepare("CREATE TABLE IF NOT EXISTS analytics_daily (day TEXT NOT NULL, event TEXT NOT NULL, set_id TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day,event,set_id,detail))").run();
    await env.SITE_DB.prepare('CREATE INDEX IF NOT EXISTS analytics_daily_day ON analytics_daily (day DESC)').run();
    await env.SITE_DB.prepare("CREATE TABLE IF NOT EXISTS visit_counter (id INTEGER PRIMARY KEY CHECK (id = 1), total INTEGER NOT NULL, secret TEXT NOT NULL, started TEXT NOT NULL DEFAULT (date('now')))").run();
    await env.SITE_DB.prepare('CREATE TABLE IF NOT EXISTS visit_networks (day TEXT NOT NULL, token TEXT NOT NULL, last_seen INTEGER NOT NULL, PRIMARY KEY(day,token))').run();
    await env.SITE_DB.prepare('CREATE INDEX IF NOT EXISTS visit_networks_lookup ON visit_networks (token, last_seen DESC)').run();
    await env.SITE_DB.prepare("CREATE TABLE IF NOT EXISTS listener_tracking (id INTEGER PRIMARY KEY CHECK (id = 1), started TEXT NOT NULL DEFAULT (date('now')), secret TEXT NOT NULL)").run();
    await env.SITE_DB.prepare('INSERT OR IGNORE INTO listener_tracking (id,secret) VALUES (1,?)').bind(crypto.randomUUID() + crypto.randomUUID()).run();
    await env.SITE_DB.prepare('CREATE TABLE IF NOT EXISTS listener_networks (day TEXT NOT NULL, token TEXT NOT NULL, PRIMARY KEY(day,token))').run();
    analyticsSchemaReady.add(env.SITE_DB);
}

// All values in analytics_daily.detail are bounded categories. No raw headers or URLs.
function trafficDetail(request, mode, source, language) {
    const ua = request.headers.get('User-Agent') || '';
    const browser = /Instagram/i.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/i.test(ua) ? 'Facebook'
        : /Edg(?:e|A|iOS)?\//i.test(ua) ? 'Edge' : /OPR\/|OPiOS\//.test(ua) ? 'Opera'
        : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
        : /; wv\)/.test(ua) ? 'WebView' : /Chrome|CriOS|Chromium/.test(ua) ? 'Chrome / Chromium'
        : /Safari/.test(ua) ? 'Safari' : 'Otro';
    const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'Tablet'
        : /Mobile|iPhone|iPod|Android/i.test(ua) ? 'Celular' : ua ? 'Computadora' : 'Sin datos';
    const country = /^[A-Z]{2}$/.test(request.cf?.country || '') ? request.cf.country : 'XX';
    return JSON.stringify({
        mode: mode === 'app' ? 'App instalada' : mode === 'web' ? 'Navegador' : 'Sin datos',
        browser, device, country, language,
        source: ['direct','instagram','facebook','youtube','soundcloud','google','whatsapp','telegram','other','internal','manifesto'].includes(source) ? source : undefined
    });
}

const incrementDaily = `ON CONFLICT(day,event,set_id,detail) DO UPDATE SET count=count+1`;
function dailyCount(db, event, setId = '', detail = '') {
    return db.prepare(`INSERT INTO analytics_daily (day,event,set_id,detail,count) VALUES (date('now'),?,?,?,1) ${incrementDaily}`)
        .bind(event, setId, detail);
}
const pruneDaily = db => db.prepare("DELETE FROM analytics_daily WHERE day < date('now', '-400 days')");

async function legacyVisitTotal(bucket) {
    const legacy = await bucket.get('__site/visits.json');
    const total = legacy ? (await legacy.json()).count : 0;
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid counter');
    return total;
}

const visitKeys = new WeakMap(), listenerKeys = new WeakMap();
const importNetworkKey = secret => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
async function visitKey(db, bucket) {
    if (visitKeys.has(db)) return visitKeys.get(db);
    const readKey = async () => (await db.prepare('SELECT secret FROM visit_counter WHERE id=1').all()).results[0]?.secret;
    let secret = await readKey();
    if (!secret) {
        const total = await legacyVisitTotal(bucket);
        // Parallel cold starts must all use the key that won the insert.
        await db.prepare('INSERT OR IGNORE INTO visit_counter (id,total,secret) VALUES (1,?,?)')
            .bind(total, crypto.randomUUID() + crypto.randomUUID()).run();
        secret = await readKey();
    }
    if (!secret) throw new Error('Missing counter key');
    const key = await importNetworkKey(secret);
    visitKeys.set(db, key);
    return key;
}

// Independent key and day-only records. A listener cannot be joined to a visit or a set by token.
async function listenerToken(request, db) {
    if (!listenerKeys.has(db)) {
        const { results } = await db.prepare('SELECT secret FROM listener_tracking WHERE id=1').all();
        listenerKeys.set(db, await importNetworkKey(results[0].secret));
    }
    return networkToken(request, listenerKeys.get(db));
}

const pruneListeners = db => db.prepare("DELETE FROM listener_networks WHERE day < date('now','-89 days')");

async function networkToken(request, key) {
    // Trust only the edge-provided address. Never accept a client-supplied ID or X-Forwarded-For.
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip || !/^[0-9a-f:.]{2,45}$/i.test(ip)) return null;
    let canonical;
    try {
        if (!ip.includes(':') && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return null;
        canonical = new URL('http://' + (ip.includes(':') ? '[' + ip + ']' : ip)).hostname;
    } catch { return null; }
    const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(canonical));
    return Array.from(new Uint8Array(digest, 0, 16), b => b.toString(16).padStart(2, '0')).join('');
}

async function siteVisits(request, env, bucket) {
    const db = env.SITE_DB;
    await ensureAnalyticsSchema(env);
    const total = db.prepare('SELECT total FROM visit_counter WHERE id=1');
    if (request.method === 'GET') return (await total.all()).results[0]?.total ?? legacyVisitTotal(bucket);

    const token = await networkToken(request, await visitKey(db, bucket));
    const params = new URL(request.url).searchParams;
    const context = trafficDetail(request, params.get('mode'), params.get('source'));
    const batch = [
        db.prepare("DELETE FROM visit_networks WHERE day < date('now','-89 days')"),
        pruneListeners(db),
        pruneDaily(db),
        dailyCount(db, 'page_view', '', context)
    ];
    if (params.get('nav') === 'reload') batch.push(dailyCount(db, 'reload'));

    // D1 serializes the whole batch. Classify against the previous hit before moving
    // the inactivity window, including when the last hit was just before midnight.
    const previous = 'SELECT MAX(last_seen) AS seen FROM visit_networks WHERE token = ?';
    const now = Math.floor(Date.now() / 1000);
    const cutoff = now - 30 * 60;
    batch.push(
        db.prepare(`INSERT INTO analytics_daily (day,event,set_id,detail,count)
            SELECT date('now'),'visit','',CASE WHEN ? IS NULL THEN 'unknown' WHEN seen IS NULL THEN 'new' ELSE 'return' END,1
            FROM (${previous}) WHERE seen IS NULL OR seen <= ? ${incrementDaily}`).bind(token, token, cutoff),
        db.prepare(`UPDATE visit_counter SET total=total+1 WHERE id=1 AND NOT EXISTS
            (SELECT 1 FROM visit_networks WHERE token=? AND last_seen>?)`).bind(token, cutoff)
    );
    if (token) batch.push(db.prepare(`INSERT INTO visit_networks (day,token,last_seen) VALUES (date('now'),?,?)
        ON CONFLICT(day,token) DO UPDATE SET last_seen=MAX(last_seen,excluded.last_seen)`).bind(token, now));
    batch.push(total);
    const result = await db.batch(batch);
    return result.at(-1).results[0].total;
}

async function analyticsReport(env, url) {
    await ensureAnalyticsSchema(env);
    const db = env.SITE_DB;
    const days = Math.min(365, Math.max(1, Number.parseInt(url.searchParams.get('days') || '30', 10) || 30));
    const since = `-${days - 1} days`;
    const range = "day BETWEEN date('now', ?) AND date('now')";
    const [daily, sets, likes, details, networks, counter, audience] = await db.batch([
        db.prepare(`SELECT day,event,SUM(count) AS count FROM analytics_daily WHERE ${range} GROUP BY day,event ORDER BY day`).bind(since),
        db.prepare(`SELECT set_id AS setId,event,SUM(count) AS count FROM analytics_daily WHERE ${range} AND set_id <> '' GROUP BY set_id,event ORDER BY count DESC`).bind(since),
        db.prepare('SELECT set_id AS setId, COUNT(*) AS count FROM likes GROUP BY set_id'),
        db.prepare(`SELECT event,set_id AS setId,detail,SUM(count) AS count FROM analytics_daily WHERE ${range}
            AND event IN ('visit','page_view','play_start','like_add','favorite_add','share',
                          'manifesto_view','manifesto_like_add','manifesto_share','manifesto_language','section_view') GROUP BY event,set_id,detail ORDER BY count DESC`).bind(since),
        db.prepare(`SELECT COUNT(DISTINCT token) AS count FROM visit_networks WHERE ${range}`).bind(since),
        db.prepare(`SELECT date('now') AS today, total, visit_counter.started, listener_tracking.started AS listeningSince,
            (SELECT COUNT(DISTINCT token) FROM listener_networks WHERE ${range}) AS listeners
            FROM listener_tracking LEFT JOIN visit_counter ON visit_counter.id=1`).bind(since),
        db.prepare(`SELECT day, 'unique' AS event, COUNT(*) AS count FROM visit_networks WHERE ${range} GROUP BY day
            UNION ALL SELECT day, 'new', count FROM analytics_daily WHERE ${range} AND event='visit' AND detail='new' AND set_id=''
            UNION ALL SELECT day, 'listeners', COUNT(*) FROM listener_networks WHERE ${range} GROUP BY day`).bind(since,since,since)
    ]);
    const sums = new Map(), shares = new Map(), groups = new Map(), sections = [];
    const manifesto = {
        likes: likes.results.find(item => item.setId === 'manifesto')?.count || 0,
        views: { en: 0, es: 0 }, switches: { en: 0, es: 0 }, shares: []
    };
    const { listeningSince, listeners, ...counterData } = counter.results[0];
    const visits = { new: 0, return: 0, unknown: 0, unique: days <= 90 ? networks.results[0].count : null, ...counterData };
    for (const { event, count } of daily.results) sums.set(event, (sums.get(event) || 0) + count);
    for (const { event, setId, detail, count } of details.results) {
        if (event === 'visit') { visits[detail] = count; continue; }
        if (event === 'section_view') { sections.push({ section:detail, count }); continue; }
        if (event === 'share') { shares.set(detail, (shares.get(detail) || 0) + count); continue; }
        if (event === 'manifesto_share') { manifesto.shares.push({ detail, count }); continue; }
        if (event === 'manifesto_language') { manifesto.switches[detail] += count; continue; }
        const context = detail ? JSON.parse(detail) : {};
        if (event === 'manifesto_view') manifesto.views[context.language] += count;
        const hasSource = event === 'page_view' || event === 'manifesto_view';
        for (const dimension of ['mode','browser','device','country', ...(hasSource ? ['source'] : [])]) {
            const value = context[dimension] || 'Sin datos';
            const key = [event,setId,dimension,value].join(':');
            if (!groups.has(key)) groups.set(key, { event, setId, dimension, value, count: 0 });
            groups.get(key).count += count;
        }
    }
    return {
        days, visits, manifesto, daily: daily.results, sets: sets.results, interactions: { sections, listeningMinutes: sums.get('listen_minute') || 0 },
        audience: days <= 90 ? { listeningSince, listeners, daily: audience.results } : null,
        likes: likes.results.filter(item => item.setId !== 'manifesto'), sources: [...groups.values()],
        totals: Array.from(sums, ([event,count]) => ({ event,count })),
        shares: Array.from(shares, ([detail,count]) => ({ detail,count })).sort((a,b) => b.count-a.count)
    };
}
const DEFAULT_CONTENT = {
    sets: { title: 'CARDÚ', genres: '[Experimental / Industrial]', description: 'MUSIC 4 FREAKS.' },
    about: { title: 'Nicølás Cardú', body: 'Does it matter?\nEnjoy the music! x)\n\nSets en audio lossless, FLAC y WAV.', bookingEmail: 'zara@ncc.ar' },
    tour: { title: 'Próximas fechas', body: 'Las nuevas fechas se anunciarán acá.' }
};
async function siteContent(env) {
    if (!env.SITE_DB) return { content: DEFAULT_CONTENT, version: 0 };
    const rows = (await env.SITE_DB.prepare("SELECT content, version FROM site_content WHERE id = 'main'").all()).results;
    return rows.length ? { content: JSON.parse(rows[0].content), version: rows[0].version } : { content: DEFAULT_CONTENT, version: 0 };
}
function validContent(value) {
    if (!value || !Number.isSafeInteger(value.version) || value.version < 0) return false;
    const c = value.content;
    const string = (v, max, required = true) => typeof v === 'string' && v.length <= max && (!required || v.trim().length > 0);
    return c && string(c.sets?.title, 120) && string(c.sets?.genres, 200, false) && string(c.sets?.description, 500, false)
        && string(c.about?.title, 120) && string(c.about?.body, 10000, false)
        && string(c.about?.bookingEmail, 254, false) && (!c.about.bookingEmail || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.about.bookingEmail))
        && string(c.tour?.title, 120) && string(c.tour?.body, 10000, false)
        && (c.manifesto === undefined || ['en', 'es'].every(lang => string(c.manifesto?.['title_' + lang], 160) && string(c.manifesto?.['author_' + lang], 200, false) && string(c.manifesto?.['body_' + lang], 20000, false)));
}
async function handleSetService(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, '');
    const reply = (body, status = 200) => jsonResponse(body, request, env, status, { 'Cache-Control': 'no-store' });
    try {
        if (path.startsWith('/audio/') && request.method === 'GET') {
            const target = new URL(request.url); target.pathname = path;
            return streamAudio(target, request, env);
        }
        if (path.startsWith('/admin/')) {
            if (!await verifyAdmin(request, env)) return reply({ error: 'Iniciá sesión como administrador.' }, 401);
            if (!env.SITE_DB) return reply({ error: 'La edición todavía no está configurada.' }, 503);
            if (request.method === 'GET' && path === '/admin/login') return Response.redirect(`${ORIGIN}/#control`, 302);
            if (request.method === 'GET' && path === '/admin/session') return reply({ admin: true });
            if (request.method === 'GET' && path === '/admin/sets') return reply({ tracks: await catalogueWithPlays(env, url.origin, true) });
            if (request.method === 'GET' && path === '/admin/export') return reply({ sets: (await env.SITE_DB.prepare('SELECT * FROM sets').all()).results, site: await siteContent(env) });
            if (path === '/admin/comments' && request.method === 'GET') {
                await ensureCommunitySchema(env);
                const comments = (await env.SITE_DB.prepare('SELECT id, set_id AS setId, author, body, position_seconds AS positionSeconds, hidden, moderated_at AS moderatedAt, created_at AS createdAt FROM comments ORDER BY created_at DESC, id DESC LIMIT 500').all()).results;
                return reply({ comments: comments.map(comment => ({ ...comment, hidden: Boolean(comment.hidden) })) });
            }
            const moderationMatch = path.match(/^\/admin\/comments\/([a-f0-9-]{36})$/);
            if (moderationMatch && ['PUT', 'DELETE'].includes(request.method)) {
                if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
                await ensureCommunitySchema(env);
                if (request.method === 'DELETE') {
                    const result = await env.SITE_DB.prepare('DELETE FROM comments WHERE id = ?').bind(moderationMatch[1]).run();
                    return result.meta.changes === 1 ? reply({ deleted: true }) : reply({ error: 'Comentario no encontrado.' }, 404);
                }
                let input;
                try { input = await readSmallJSON(request); if (typeof input.hidden !== 'boolean') throw new Error(); }
                catch { return reply({ error: 'Estado de moderación inválido.' }, 400); }
                const result = await env.SITE_DB.prepare("UPDATE comments SET hidden = ?, moderated_at = datetime('now') WHERE id = ?")
                    .bind(Number(input.hidden), moderationMatch[1]).run();
                return result.meta.changes === 1 ? reply({ saved: true, hidden: input.hidden }) : reply({ error: 'Comentario no encontrado.' }, 404);
            }
            if (path === '/admin/analytics' && request.method === 'GET') {
                return reply(await analyticsReport(env, url));
            }
            if (path === '/admin/content') {
                if (request.method === 'GET') return reply(await siteContent(env));
                if (request.method !== 'PUT') return reply({ error: 'Método no permitido.' }, 405);
                if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
                let input;
                try { input = await readSmallJSON(request); if (!validContent(input)) throw new Error(); }
                catch { return reply({ error: 'Revisá los textos y el correo de contacto.' }, 400); }
                const result = input.version === 0
                    ? await env.SITE_DB.prepare("INSERT OR IGNORE INTO site_content (id,content) VALUES ('main',?)").bind(JSON.stringify(input.content)).run()
                    : await env.SITE_DB.prepare("UPDATE site_content SET content = ?, version = version + 1, updated_at = datetime('now') WHERE id = 'main' AND version = ?").bind(JSON.stringify(input.content), input.version).run();
                if (result.meta.changes !== 1) return reply({ error: 'El contenido cambió en otra ventana. Cerrá el editor y volvé a abrirlo.' }, 409);
                return reply({ saved: true, version: input.version + 1 });
            }
            if (path === '/admin/order') {
                if (request.method !== 'PUT') return reply({ error: 'Método no permitido.' }, 405);
                if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
                let input;
                try {
                    input = await readSmallJSON(request);
                    if (!Array.isArray(input.ids) || !input.ids.length || input.ids.length > 500 || new Set(input.ids).size !== input.ids.length || !input.ids.every(id => /^[a-f0-9]{20}$/.test(id))) throw new Error();
                } catch { return reply({ error: 'El orden enviado no es válido.' }, 400); }
                const available = await catalogue(env, url.origin, true);
                const byId = new Map(available.map(track => [track.id, track]));
                if (input.ids.some(id => !byId.has(id))) return reply({ error: 'Uno de los sets ya no está disponible.' }, 404);
                const statements = input.ids.map((id, order) => {
                    const track = byId.get(id);
                    return env.SITE_DB.prepare("INSERT INTO sets (id,audio_key,slug,title,date,tracklist,tags,sort_order,animation_poster_key,animation_video_key,published,peaks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET sort_order=excluded.sort_order, version=sets.version+1, updated_at=datetime('now')")
                        .bind(track.id, track.key, track.slug, track.name, track.date, JSON.stringify(track.tracklist), JSON.stringify(track.tags || []), order, track.animationPosterKey || '', track.animationVideoKey || '', Number(track.published), track.peaks ? JSON.stringify(track.peaks) : null);
                });
                const aliasStatements = input.ids.flatMap(id => {
                    const track = byId.get(id);
                    return track.legacySlug && track.legacySlug !== track.slug
                        ? [env.SITE_DB.prepare('INSERT OR IGNORE INTO set_slug_aliases (slug, set_id) VALUES (?, ?)').bind(track.legacySlug, id)]
                        : [];
                });
                await env.SITE_DB.batch([...statements, ...aliasStatements]);
                return reply({ saved: true });
            }
            const audioMatch = path.match(/^\/admin\/sets\/([a-f0-9]{20})\/audio(?:\/([a-f0-9-]{36})(?:\/([1-9]\d{0,4}))?)?$/);
            if (audioMatch) return await replaceSetAudio(request, env, reply, audioMatch);
            const mediaMatch = path.match(/^\/admin\/sets\/([a-f0-9]{20})\/media\/(poster|video)$/);
            if (mediaMatch && request.method === 'PUT') {
                if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
                const [, id, kind] = mediaMatch;
                const type = (request.headers.get('Content-Type') || '').split(';')[0].trim();
                const expectedType = kind === 'poster' ? 'image/png' : 'video/mp4';
                const limit = kind === 'poster' ? 5 * 1024 * 1024 : MAX_SET_VIDEO_MB * 1_000_000;
                const declaredSize = Number(request.headers.get('Content-Length')) || 0;
                if (type !== expectedType || declaredSize > limit) return reply({ error: kind === 'poster' ? 'Elegí una imagen PNG de hasta 5 MB.' : `Elegí un video MP4 de hasta ${MAX_SET_VIDEO_MB} MB.` }, 400);
                const track = (await catalogue(env, url.origin, true)).find(item => item.id === id);
                if (!track) return reply({ error: 'Set no encontrado.' }, 404);
                const bucket = env.MY_BUCKET || env.MUSIC_BUCKET;
                if (!bucket) return reply({ error: 'Storage unavailable' }, 503);
                const key = `__site/set-media/${id}/${kind === 'poster' ? 'poster.png' : 'animation.mp4'}`;
                const options = { httpMetadata: { contentType: expectedType, cacheControl: 'public, max-age=31536000' } };
                if (kind === 'poster') {
                    const bytes = new Uint8Array(await request.arrayBuffer());
                    if (bytes.length > limit || !validSetMedia(bytes, kind)) return reply({ error: 'El archivo no es un PNG válido.' }, 400);
                    await bucket.put(key, bytes, options);
                } else {
                    // R2 requires a stream with a known length and rejects incomplete uploads.
                    if (!request.body || !Number.isSafeInteger(declaredSize) || declaredSize < 12) return reply({ error: 'El archivo no es un MP4 válido.' }, 400);
                    const video = await openSetVideo(request.body);
                    if (!video) return reply({ error: 'El archivo no es un MP4 válido.' }, 400);
                    const { readable, writable } = new FixedLengthStream(declaredSize);
                    const controller = new AbortController();
                    try {
                        await Promise.all([video.pipeTo(writable, { signal: controller.signal }), bucket.put(key, readable, options)]);
                    } finally {
                        controller.abort();
                    }
                }
                const base = (env.R2_PUBLIC_URL || R2_PUBLIC_URL).replace(/\/$/, '');
                return reply({ key, url: `${base}/${encodePath(key)}` });
            }
            if (request.method !== 'PUT' || !/^\/admin\/sets\/[a-f0-9]{20}$/.test(path)) return reply({ error: 'Not found' }, 404);
            if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
            let input;
            try { input = await readSmallJSON(request); if (!validSetInput(input)) throw new Error(); }
            catch { return reply({ error: 'Revisá el nombre, la fecha y el tracklist.' }, 400); }
            const id = path.split('/').pop();
            const track = (await catalogue(env, url.origin, true)).find(item => item.id === id);
            if (!track) return reply({ error: 'Set no encontrado.' }, 404);
            const slugOwner = (await catalogue(env, url.origin, true)).find(item => item.id !== id && (item.slug === input.slug || item.legacySlug === input.slug));
            const aliasOwner = (await env.SITE_DB.prepare('SELECT set_id FROM set_slug_aliases WHERE slug = ?').bind(input.slug).all()).results[0];
            if (slugOwner || aliasOwner && aliasOwner.set_id !== id) return reply({ error: 'Ese enlace ya está usado por otro set.' }, 409);
            const notes = (input.notes ?? track.notes).trim();
            const peaks = input.peaks === undefined ? track.peaks : input.peaks;
            const tags = input.tags === undefined ? track.tags : [...new Set(input.tags.map(tag => tag.trim()))];
            const sortOrder = input.sortOrder === undefined ? track.sortOrder : input.sortOrder;
            const animationPosterKey = input.animationPosterKey === undefined ? track.animationPosterKey : input.animationPosterKey;
            const animationVideoKey = input.animationVideoKey === undefined ? track.animationVideoKey : input.animationVideoKey;
            if ((animationPosterKey && animationPosterKey !== `__site/set-media/${id}/poster.png`) || (animationVideoKey && animationVideoKey !== `__site/set-media/${id}/animation.mp4`)) return reply({ error: 'Los archivos visuales no corresponden a este set.' }, 400);
            let result;
            if (input.version === 0) {
                result = await env.SITE_DB.prepare('INSERT OR IGNORE INTO sets (id, audio_key, slug, title, date, tracklist, notes, tags, sort_order, animation_poster_key, animation_video_key, published, peaks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                    .bind(id, track.key, input.slug, input.title.trim(), input.date, JSON.stringify(input.tracklist), notes, JSON.stringify(tags), sortOrder, animationPosterKey, animationVideoKey, Number(input.published), peaks ? JSON.stringify(peaks) : null).run();
            } else {
                result = await env.SITE_DB.prepare("UPDATE sets SET slug = ?, title = ?, date = ?, tracklist = ?, notes = ?, tags = ?, sort_order = ?, animation_poster_key = ?, animation_video_key = ?, published = ?, peaks = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?")
                    .bind(input.slug, input.title.trim(), input.date, JSON.stringify(input.tracklist), notes, JSON.stringify(tags), sortOrder, animationPosterKey, animationVideoKey, Number(input.published), peaks ? JSON.stringify(peaks) : null, id, input.version).run();
            }
            if (result.meta.changes !== 1) return reply({ error: 'El set cambió en otra ventana. Volvé a abrirlo antes de guardar.' }, 409);
            const aliases = [...new Set([track.slug, track.legacySlug])].filter(slug => slug && slug !== input.slug);
            const aliasStatements = [env.SITE_DB.prepare('DELETE FROM set_slug_aliases WHERE slug = ? AND set_id = ?').bind(input.slug, id),
                ...aliases.map(slug => env.SITE_DB.prepare('INSERT OR IGNORE INTO set_slug_aliases (slug, set_id) VALUES (?, ?)').bind(slug, id))];
            await env.SITE_DB.batch(aliasStatements);
            return reply({ saved: true, version: input.version + 1, slug: input.slug });
        }
        if (path === '/content' && request.method === 'GET') return reply(await siteContent(env));
        if (path === '/sets' && request.method === 'GET') {
            return reply({ tracks: await catalogueWithPlays(env, url.origin) });
        }
        if (path === '/analytics' && request.method === 'GET') return reply({ aggregateInteractions: true });
        if (path === '/analytics' && request.method === 'POST') {
            if (!env.SITE_DB) return reply({ error: 'Analytics unavailable' }, 503);
            if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
            let input;
            try { input = await readSmallJSON(request); } catch { return reply({ error: 'Datos inválidos.' }, 400); }
            const events = new Set(['play_start', 'play_complete', 'expand', 'share', 'favorite_add', 'favorite_remove', 'listen_minute']);
            const shareDetails = new Set(['', 'copy', 'native', 'twitter', 'facebook', 'instagram', 'whatsapp', 'telegram', 'youtube']);
            // Only a fixed navigation category is stored; no path, query, ID or fingerprint.
            if (input?.event === 'section_view') {
                if (input.setId !== undefined || !['sets','set','tracklists','about','tour','manifesto','radio','booking','rider','links'].includes(input.detail)
                    || !['web','app'].includes(input.mode)) return reply({ error: 'Sección inválida.' }, 400);
                await ensureAnalyticsSchema(env);
                await env.SITE_DB.batch([dailyCount(env.SITE_DB, 'section_view', '', input.detail), pruneDaily(env.SITE_DB)]);
                return reply({ counted:true });
            }
            if (['manifesto_view', 'manifesto_language', 'manifesto_end', 'manifesto_share'].includes(input?.event)) {
                if (input.setId !== undefined || !['en','es'].includes(input.language) || !['web','app'].includes(input.mode)
                    || (input.event === 'manifesto_share' ? !input.detail || !shareDetails.has(input.detail) : input.detail !== '')) {
                    return reply({ error: 'Datos del manifiesto inválidos.' }, 400);
                }
                let detail = input.detail;
                if (input.event === 'manifesto_view') detail = trafficDetail(request, input.mode, input.source, input.language);
                if (input.event === 'manifesto_language') detail = input.language;
                await ensureAnalyticsSchema(env);
                await env.SITE_DB.batch([dailyCount(env.SITE_DB, input.event, '', detail), pruneDaily(env.SITE_DB)]);
                return reply({ counted: true });
            }
            if (!events.has(input?.event) || typeof input.setId !== 'string' || !/^[a-f0-9]{20}$/.test(input.setId)
                || (input.event === 'share' ? !shareDetails.has(input.detail) : input.detail !== '')
                || (input.mode !== undefined && !['web','app'].includes(input.mode))) return reply({ error: 'Datos inválidos.' }, 400);
            // Saved sets can be validated without listing R2 or loading waveform data.
            const saved = (await env.SITE_DB.prepare('SELECT published FROM sets WHERE id = ?').bind(input.setId).all()).results[0];
            const published = saved ? saved.published : (await catalogue(env, url.origin)).some(item => item.id === input.setId);
            if (!published) return reply({ error: 'Set no encontrado.' }, 404);
            await ensureAnalyticsSchema(env);
            const detail = ['play_start', 'favorite_add'].includes(input.event) ? trafficDetail(request, input.mode) : input.detail;
            const db = env.SITE_DB;
            const batch = [dailyCount(db, input.event, input.setId, detail), pruneDaily(db)];
            if (input.event === 'play_start') {
                const token = await listenerToken(request, db);
                batch.push(pruneListeners(db));
                if (token) batch.push(db.prepare("INSERT OR IGNORE INTO listener_networks (day,token) VALUES (date('now'),?)").bind(token));
            }
            await db.batch(batch);
            if (input.event === 'play_start') {
                try {
                    const { results } = await db.prepare("SELECT SUM(count) AS total FROM analytics_daily WHERE event='play_start' AND set_id=?").bind(input.setId).all();
                    return reply({ counted: true, playCount: Number(results[0]?.total || 0) });
                } catch { /* The play was already recorded. */ }
            }
            return reply({ counted: true });
        }
        const match = path.match(/^\/sets\/([a-f0-9]{20})\/likes$/);
        const isManifesto = path === '/manifesto/likes';
        if ((match || isManifesto) && ['GET', 'PUT'].includes(request.method)) {
            if (!env.SITE_DB) return reply({ error: 'Likes unavailable' }, 503);
            // The reserved key cannot collide with any 20-digit hexadecimal set ID.
            const id = isManifesto ? 'manifesto' : match[1];
            const db = env.SITE_DB;
            if (!isManifesto && !(await catalogue(env, url.origin)).some(item => item.id === id)) return reply({ error: 'Set not found' }, 404);
            const count = db.prepare('SELECT COUNT(*) AS count FROM likes WHERE set_id = ?').bind(id);
            if (request.method === 'GET') return reply((await count.all()).results[0]);
            if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
            let input;
            try { input = await readSmallJSON(request); } catch { return reply({ error: 'Invalid JSON' }, 400); }
            if (!validVisitor(input?.visitor) || typeof input.liked !== 'boolean') return reply({ error: 'Invalid like' }, 400);
            const visitor = await stableId(isManifesto ? 'manifesto:' + input.visitor : input.visitor);
            const event = (isManifesto ? 'manifesto_' : '') + (input.liked ? 'like_add' : 'like_remove');
            await ensureAnalyticsSchema(env);
            // Count the change only if the requested state differs inside this transaction.
            const changed = input.liked ? 'NOT EXISTS' : 'EXISTS';
            const results = await db.batch([
                db.prepare(`INSERT INTO analytics_daily (day,event,set_id,detail,count)
                    SELECT date('now'),?,?,?,1 WHERE ${changed} (SELECT 1 FROM likes WHERE set_id=? AND visitor_id=?)
                    ${incrementDaily}`).bind(event, isManifesto ? '' : id,
                        input.liked ? trafficDetail(request, input.mode) : '', id, visitor),
                input.liked
                    ? db.prepare('INSERT OR IGNORE INTO likes (set_id, visitor_id) VALUES (?, ?)').bind(id, visitor)
                    : db.prepare('DELETE FROM likes WHERE set_id = ? AND visitor_id = ?').bind(id, visitor),
                count
            ]);
            return reply({ count: results[2].results[0].count, liked: input.liked });
        }
        const communityMatch = path.match(/^\/sets\/([a-f0-9]{20})\/(community|comments|fire)$/);
        if (communityMatch) {
            if (!env.SITE_DB) return reply({ error: 'Comentarios no disponibles.' }, 503);
            await ensureCommunitySchema(env);
            const track = (await catalogue(env, url.origin)).find(item => item.id === communityMatch[1]);
            if (!track) return reply({ error: 'Set no encontrado.' }, 404);
            const section = communityMatch[2];
            if (section === 'community' && request.method === 'GET') {
                const [fireResult, commentResult] = await env.SITE_DB.batch([
                    env.SITE_DB.prepare('SELECT COUNT(*) AS count FROM fire_reactions WHERE set_id = ?').bind(track.id),
                    env.SITE_DB.prepare('SELECT id, author, body, position_seconds AS positionSeconds, created_at AS createdAt FROM comments WHERE set_id = ? AND hidden = 0 ORDER BY created_at DESC, id DESC LIMIT 100').bind(track.id)
                ]);
                return reply({ fireCount: fireResult.results[0].count, comments: commentResult.results });
            }
            if (!writeOriginAllowed(request, env)) return reply({ error: 'Origin not allowed' }, 403);
            let input;
            try { input = await readSmallJSON(request); } catch { return reply({ error: 'Datos inválidos.' }, 400); }
            if (!validVisitor(input.visitor)) return reply({ error: 'Datos inválidos.' }, 400);
            const visitor = await stableId(input.visitor);
            if (section === 'fire' && request.method === 'PUT') {
                if (typeof input.reacted !== 'boolean') return reply({ error: 'Reacción inválida.' }, 400);
                const results = await env.SITE_DB.batch([
                    input.reacted
                        ? env.SITE_DB.prepare('INSERT OR IGNORE INTO fire_reactions (set_id, visitor_id) VALUES (?, ?)').bind(track.id, visitor)
                        : env.SITE_DB.prepare('DELETE FROM fire_reactions WHERE set_id = ? AND visitor_id = ?').bind(track.id, visitor),
                    env.SITE_DB.prepare('SELECT COUNT(*) AS count FROM fire_reactions WHERE set_id = ?').bind(track.id)
                ]);
                return reply({ count: results[1].results[0].count, reacted: input.reacted });
            }
            if (section === 'comments' && request.method === 'POST') {
                const body = cleanCommunityText(input.body, 280);
                const suppliedAuthor = typeof input.author === 'string' ? input.author.trim() : '';
                const author = suppliedAuthor ? cleanCommunityText(suppliedAuthor, 32) : 'AnonymousFreak';
                const rawPosition = input.positionSeconds;
                const positionSeconds = rawPosition === undefined || rawPosition === null ? null : Math.round(Number(rawPosition) * 10) / 10;
                if (!body || !author || positionSeconds !== null && (!Number.isFinite(positionSeconds) || positionSeconds < 0 || positionSeconds > 86400)) return reply({ error: 'Revisá el nombre, el comentario y su posición.' }, 400);
                const recent = await env.SITE_DB.prepare("SELECT COUNT(*) AS count FROM comments WHERE visitor_id = ? AND created_at >= datetime('now', '-1 hour')").bind(visitor).all();
                if (recent.results[0].count >= 5) return reply({ error: 'Esperá un poco antes de publicar otro comentario.' }, 429);
                const comment = { id: crypto.randomUUID(), author, body, positionSeconds, createdAt: new Date().toISOString() };
                await env.SITE_DB.prepare('INSERT INTO comments (id, set_id, visitor_id, author, body, position_seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
                    .bind(comment.id, track.id, visitor, comment.author, comment.body, comment.positionSeconds, comment.createdAt).run();
                return reply({ comment }, 201);
            }
            return reply({ error: 'Método no permitido.' }, 405);
        }
        return reply({ error: 'Not found' }, 404);
    } catch { return reply({ error: 'El servicio no está disponible. Volvé a intentar.' }, 503); }
}
function escapeHTML(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function escapeXML(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
}
async function handleSitemap(request, env) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    let tracks;
    try { tracks = await catalogue(env, ORIGIN); }
    catch { return new Response('Sitemap unavailable', { status: 503 }); }
    const urls = [{ loc: `${ORIGIN}/`, lastmod: new Date().toISOString().slice(0, 10) }, ...tracks.map(track => ({
        loc: `${ORIGIN}/set/${track.slug}`,
        lastmod: track.date || String(track.uploaded || '').slice(0, 10) || new Date().toISOString().slice(0, 10)
    }))];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(item => `  <url><loc>${escapeXML(item.loc)}</loc><lastmod>${escapeXML(item.lastmod)}</lastmod></url>`).join('\n')}\n</urlset>\n`;
    return new Response(request.method === 'HEAD' ? null : xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
async function handleSetPage(request, env) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const requestedSlug = url.pathname.replace(/\/$/, '').slice('/set/'.length);
    let track;
    try {
        const tracks = await catalogue(env, url.origin);
        track = tracks.find(item => item.slug === requestedSlug || item.legacySlug === requestedSlug);
        if (!track && env.SITE_DB) {
            const alias = (await env.SITE_DB.prepare('SELECT set_id FROM set_slug_aliases WHERE slug = ?').bind(requestedSlug).all()).results[0];
            if (alias) track = tracks.find(item => item.id === alias.set_id);
        }
    }
    catch { return new Response('No pudimos cargar el set. Volvé a intentar.', { status: 503 }); }
    if (track && requestedSlug !== track.slug) return Response.redirect(`${ORIGIN}/set/${track.slug}`, 301);
    // GitHub Pages remains the origin. Only /set/* and /api/* route through this Worker.
    let response;
    try { response = await fetch('https://ncc-music.github.io/index.html', { signal: AbortSignal.timeout(10000) }); }
    catch { return new Response('Página no disponible', { status: 502 }); }
    if (!response.ok) return new Response('Página no disponible', { status: 502 });
    let html = await response.text();
    const canonical = track ? `${ORIGIN}/set/${track.slug}` : ORIGIN + url.pathname;
    const title = track ? `CARDÚ — ${track.name}` : 'Set no encontrado';
    const tracks = (track?.tracklist || []).filter(line => !line.startsWith('[NCC:notes:v1] '));
    const format = track?.key.match(/\.(flac|wav|mp3|m4a|aiff)$/i)?.[1].toUpperCase();
    const details = ['DJ set', track?.duration > 0 && `${Math.max(1, Math.round(track.duration / 60))} min`,
        tracks.length && `${tracks.length} ${tracks.length === 1 ? 'tema' : 'temas'}`, format,
        track?.tags?.slice(0, 3).join(' · '), track?.date?.split('-').reverse().join('.')].filter(Boolean);
    const description = track ? details.join(' · ') + '. Escuchá el set completo en NCC Music.' : 'Este set no existe o no está publicado.';
    const image = track?.animationPosterUrl || `${ORIGIN}/assets/social/cardu.jpg`;
    const alt = track?.animationPosterUrl ? 'Portada de ' + title : 'CARDÚ · NCC.AR — Calavera metálica mostaza';
    const structuredData = track ? JSON.stringify({
        '@context': 'https://schema.org', '@type': 'MusicPlaylist', name: track.name, url: canonical,
        image, datePublished: track.date || undefined, numTracks: tracks.length,
        keywords: track.tags?.join(', ') || undefined,
        byArtist: { '@type': 'Person', name: 'Nicolás Cardú', url: ORIGIN },
        track: tracks.map(name => ({ '@type': 'MusicRecording', name }))
    }).replace(/</g, '\\u003c') : '';
    // Put the complete card before scripts for crawlers that only read the first bytes.
    const meta = (key, value) => `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escapeHTML(value)}">`;
    const head = [
        `<title>${escapeHTML(title)} | NCC Music</title>`,
        `<link rel="canonical" href="${escapeHTML(canonical)}">`, meta('description', description),
        meta('og:type', track ? 'music.playlist' : 'website'), meta('og:site_name', 'NCC Music'), meta('og:locale', 'es_AR'),
        meta('og:url', canonical), meta('og:title', title), meta('og:description', description),
        meta('og:image', image), meta('og:image:secure_url', image), meta('og:image:alt', alt),
        ...(track?.animationPosterUrl ? [meta('og:image:type', 'image/png')] :
            [meta('og:image:type', 'image/jpeg'), meta('og:image:width', 1200), meta('og:image:height', 630)]),
        meta('twitter:card', 'summary_large_image'), meta('twitter:title', title), meta('twitter:description', description),
        meta('twitter:image', image), meta('twitter:image:alt', alt)
    ].join('\n        ');
    html = html.replace(/<meta (?:name="(?:description|twitter:[^"]+)"|property="og:[^"]+")[^>]*>\s*/g, '')
        .replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '')
        .replace(/<title>[^<]*<\/title>/, () => head);
    if (!track) html = html.replace(/<meta name="(?:robots|googlebot)"[^>]*>/g, '');
    html = html.replace('</head>', () => (track ? `<script type="application/ld+json">${structuredData}</script>` : meta('robots', 'noindex')) + '</head>');
    return new Response(request.method === 'HEAD' ? null : html, { status: track ? 200 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
