const CACHE_PREFIX = 'ncc-music-';
const CACHE_NAME = `${CACHE_PREFIX}shell-v234`;
const APP_SHELL = [
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/styles.css?v=20261230bpmfix',
    '/skins.css?v=20261230bookingcards',
    '/js/sc-language.js?v=20261230bookings',
    '/js/skins.js?v=20261230bookingcards',
    '/assets/app-icons/icon-192-v2.png',
    '/assets/app-icons/icon-512-v2.png',
    '/assets/app-icons/icon-maskable-512-v2.png',
    '/assets/app-icons/apple-touch-icon-v2.png',
    '/assets/cardu-skull-mustard.webp?v=20260923',
    '/assets/player-cover-clean.jpg',
    '/assets/social/calavera-metalica.webp',
    '/assets/banner/metal-skull-gray.png',
    '/assets/banner/mixed-by-cardu-light.png',
    '/assets/banner/mixed-by-cardu.png',
    '/assets/player-control-brush.png?v=20260923',
    '/assets/mixed-by-single-line.webp?v=20260923',
    '/assets/sc-lossless.svg',
    '/assets/albums/promo-mixes.jpg',
    '/assets/albums/raw-cuts.jpg',
    '/assets/albums/dj-sets.jpg',
    '/assets/albums/promo-mixes-banner.jpg',
    '/assets/albums/raw-cuts-banner.jpg',
    '/assets/albums/dj-sets-banner.jpg',
    '/assets/nns-flac.svg?v=2',
    '/assets/fonts/RoadRage-Regular.woff2',
    '/js/waveform-stream.js?v=20261225audio',
    '/js/gdrive-player.js?v=20261230audio-de',
    '/js/detail-waveform.js?v=20261228emoji',
    '/js/tracklist-search.js?v=20260921b',
    '/js/instagram-clip.js?v=20261230audio-de',
    '/js/sets.js?v=20261230expandedbpm',
    '/js/content.js?v=20261230bookingcards',
    '/js/visits.js?v=20261224audience',
    '/js/pwa.js?v=20261230guide'
];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
});

self.addEventListener('message', event => {
    if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

const isPrivateRequest = url =>
    url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/audio/')
    || url.pathname === '/visits';

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin || isPrivateRequest(url)) return;
    if (request.destination === 'audio' || request.destination === 'video') return;

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then(response => {
                    if (response.ok && (url.pathname === '/' || url.pathname === '/index.html')) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put('/index.html', copy));
                    }
                    return response;
                })
                .catch(() => caches.match('/index.html'))
        );
        return;
    }

    event.respondWith(
        caches.match(request).then(cached => {
            const fresh = fetch(request).then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                }
                return response;
            }).catch(() => null);
            if (cached) return cached;
            return fresh.then(response => response || caches.match(request, { ignoreSearch: true }));
        })
    );
});
