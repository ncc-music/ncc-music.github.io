// Keep the existing R2 catalogue as the single source of truth for all sets.
const usesHostedProxy = location.hostname.endsWith('.chatgpt.site');
const playlistApiUrl = usesHostedProxy
    ? new URL('/api/playlist', location.origin).href
    : 'https://rapid-silence-8ef7.nc-music-87a.workers.dev/';
const playlistSources = [
    // Set enabled to true to show MUSIC again; its catalogue and artwork are preserved.
    { id: 'chill-out', enabled: false, title: 'MUSIC', prefix: 'chill-out/', cover: 'assets/chill-cover.jpg' },
    { id: 'techno-freaks', title: 'CARDÚ', prefix: 'techno-freaks/', cover: 'assets/social/calavera-metalica.webp' },
    // NCC RADIO EN PAUSA: conservar para reactivar. Ver README: Radio en pausa.
    { id: 'radio', enabled: false, title: 'NCC Radio', prefix: 'radio/', cover: 'assets/player-cover.png' }
];
const enabledPlaylistSources = playlistSources.filter(source => source.enabled !== false);
const defaultCollectionId = 'techno-freaks';
const playerState = {
    playlists: enabledPlaylistSources.map(source => ({ ...source, tracks: [], error: '' })),
    activePlaylistId: defaultCollectionId, currentTrackIndex: 0,
    isPlaying: false, isBuffering: false, radio: false, filter: defaultCollectionId, favoritesOnly: false, loaded: false, requestId: 0
};
const waveformState = {
    canvas: null, status: null, peaks: [], cache: new Map(), requestId: 0,
    isSeeking: false, hoverRatio: null, audioContext: null, controller: null
};
let audio, messageTimer, durationRequestId = 0;
const $ = id => document.getElementById(id);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const vuMeter = () => '<span class="track-vu" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

function clientMode() {
    return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true ? 'app' : 'web';
}
function getPlaylistById(id) { return playerState.playlists.find(p => p.id === id); }
function currentTrack() { return getPlaylistById(playerState.activePlaylistId)?.tracks[playerState.currentTrackIndex]; }
function getTotalTrackCount() { return playerState.playlists.reduce((total, p) => total + p.tracks.length, 0); }
function buildPlaylistUrl(prefix) {
    const url = new URL(playlistApiUrl);
    url.searchParams.set('prefix', prefix.replace(/^\/+/, '').replace(/\/?$/, '/'));
    return url.toString();
}
function safeMediaUrl(value) {
    try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
    catch { return ''; }
}
function normalizeR2Playlist(data, source) {
    const tracks = Array.isArray(data) ? data : data?.tracks;
    if (!Array.isArray(tracks)) throw new Error('Invalid catalogue');
    return tracks.filter(track => typeof track.name === 'string' && track.name.trim()).map(track => {
        // Older Workers only persist the list. Decode its trailing note chunks before display or search.
        const lines = [...(track.tracklist || [])];
        const chunks = [];
        while (lines.length && lines.at(-1).startsWith('[NCC:notes:v1] ')) {
            chunks.unshift(lines.pop().slice('[NCC:notes:v1] '.length));
        }
        const supportsNotes = typeof track.notes === 'string';
        const available = track.available !== false;
        const fallback = available && track.key ? new URL(`/audio/${encodePath(track.key)}`, playlistApiUrl).href : '';
        const url = available ? safeMediaUrl(track.url || fallback) : '';
        const extension = (track.key || url).split('?')[0].split('.').pop().toUpperCase();
        return {
            id: track.id, slug: track.slug, legacySlug: track.legacySlug || '', audioRevision: track.audioRevision || '', date: track.date || '', supportsNotes, notes: track.notes || chunks.join(''), tracklist: lines, tags: Array.isArray(track.tags) ? track.tags : [], sortOrder: Number.isSafeInteger(track.sortOrder) ? track.sortOrder : null, uploaded: track.uploaded || '', likes: track.likes ?? null, playCount: Number.isSafeInteger(track.playCount) && track.playCount >= 0 ? track.playCount : null, peaks: track.peaks || null, size: track.size, version: track.version || 0, published: track.published !== false, available, key: track.key || '', name: track.name, artist: track.artist || 'Nicolás Cardú', url,
            animationPosterKey: track.animationPosterKey || '', animationVideoKey: track.animationVideoKey || '',
            animationPosterUrl: safeMediaUrl(track.animationPosterUrl || ''), animationVideoUrl: safeMediaUrl(track.animationVideoUrl || ''),
            waveformUrl: safeMediaUrl(usesHostedProxy ? fallback : (track.waveformUrl || track.waveform_url || fallback || url)),
            duration: normalizeDuration(track.duration || track.durationSeconds || track.duration_seconds),
            format: ['FLAC', 'WAV', 'MP3', 'OGG', 'M4A', 'AAC'].includes(extension) ? extension : 'AUDIO',
            playlistId: source.id, playlistTitle: source.title, cover: source.cover
        };
    }).filter(track => track.url || !track.available);
}
async function loadPlaylistSource(source) {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch(buildPlaylistUrl(source.prefix), { signal: controller.signal });
            if (!response.ok) throw new Error(`Catalogue: ${response.status}`);
            return { ...source, tracks: normalizeR2Playlist(await response.json(), source), error: '' };
        } finally { clearTimeout(timeout); }
    } catch {
        return { ...source, tracks: [], error: `No pudimos cargar ${source.title}.` };
    }
}
// A shared link selects its own audio on first load, without starting playback.
function selectInitialTrack(first) {
    const slug = /^\/set\/([^/]+)\/?$/.exec(location.pathname)?.[1];
    if (slug) {
        for (const playlist of playerState.playlists) {
            const index = playlist.tracks.findIndex(track => track.slug === slug && track.available !== false && track.published !== false);
            if (index !== -1) return selectTrack(playlist.id, index);
        }
    }
    return selectTrack(first.id, 0);
}
async function loadCatalogue() {
    $('loading-initial').hidden = false;
    $('loading-initial').textContent = 'Cargando tus sets…';
    const selected = currentTrack();
    playerState.playlists = await Promise.all(enabledPlaylistSources.map(loadPlaylistSource));
    playerState.loaded = true;
    $('loading-initial').hidden = true;
    let retainedSelection = false;
    if (selected) {
        const index = getPlaylistById(selected.playlistId).tracks.findIndex(track => track.url === selected.url);
        if (index >= 0) { playerState.currentTrackIndex = index; retainedSelection = true; }
        else { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    }
    const first = getPlaylistById(playerState.activePlaylistId)?.tracks.length
        ? getPlaylistById(playerState.activePlaylistId) : playerState.playlists.find(p => p.tracks.length);
    if (!retainedSelection && first) selectInitialTrack(first);
    renderCatalogue();
    syncPlaybackUI();
    loadPlaylistDurations();
}
function latestSetDate(track) { return Date.parse(track.uploaded) || Date.parse(track.date) || 0; }
function renderLatestSets(root, tracks) {
    if (playerState.filter === 'radio' || playerState.favoritesOnly || !tracks.length) return;
    const latest = tracks.filter(({track}) => track.available && track.published !== false)
        .sort((a,b) => latestSetDate(b.track) - latestSetDate(a.track)).slice(0,5);
    if (!latest.length) return;
    const section = document.createElement('section');
    section.className = 'latest-sets';
    section.setAttribute('aria-label','Latest sets');
    const header = document.createElement('div'); header.className = 'latest-sets-heading';
    const heading = document.createElement('h2'); heading.textContent = 'LATEST SETS';
    const all = document.createElement('button'); all.type = 'button'; all.textContent = 'VIEW ALL →';
    all.addEventListener('click', () => (document.querySelector('#sets-section .latest-all-heading') || root.querySelector('.track-list'))?.scrollIntoView({block:'start'}));
    header.append(heading, all);
    const rail = document.createElement('div'); rail.className = 'latest-sets-rail';
    latest.forEach(({track,index,playlist}) => {
        const card = document.createElement('article'); card.className = 'latest-set-card';
        const art = document.createElement('div'); art.className = 'latest-set-art';
        const isRawPreview = /\braw[\s_-]*previews?\b/i.test(track.name || '');
        const isRawCut = /\braw[\s_-]*cuts?\b/i.test(track.name || '');
        const defaultArtwork = 'https://pub-a23ce9da093b4cbf812140922221fc46.r2.dev/techno-freaks/CalaveraHQ-transparente.webp';
        const img = document.createElement('img'); img.src = isRawPreview ? 'assets/player-cover-clean.jpg' : isRawCut ? defaultArtwork : (track.animationPosterUrl || defaultArtwork); img.alt = ''; img.width = 220; img.height = 220; img.decoding = 'async';
        const coverLink = document.createElement('a'); coverLink.className = 'latest-set-cover-link'; coverLink.href = track.slug ? '/set/' + encodeURIComponent(track.slug) : '#sets'; coverLink.setAttribute('aria-label', 'Abrir reproductor de ' + track.name);
        coverLink.addEventListener('click', event => { if (window.NCCSets?.expand && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); previewTrackInExpandedPlayer(playlist.id,index,track,coverLink); } });
        coverLink.append(img);
        const play = document.createElement('button'); play.type = 'button'; play.className = 'track-play latest-set-play';
        play.dataset.latestPlaylist = playlist.id; play.dataset.latestIndex = index; play.dataset.latestName = track.name;
        play.innerHTML = icon('play'); play.setAttribute('aria-label', 'Reproducir ' + track.name);
        play.addEventListener('click', () => { if (currentTrack()?.key === track.key) togglePlay(); else playTrack(playlist.id,index); });
        const video = document.createElement('video'); video.className = 'latest-set-video'; video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.preload = 'none'; video.hidden = true; video.setAttribute('aria-hidden','true');
        video.dataset.src = (isRawPreview || isRawCut) ? 'assets/skull-pieces.mp4' : (track.animationVideoUrl || 'assets/skull-pieces.mp4');
        art.append(coverLink,video,play);
        const title = document.createElement('button'); title.type = 'button'; title.className = 'latest-set-title'; title.textContent = track.name;
        title.addEventListener('click', () => previewTrackInExpandedPlayer(playlist.id,index,track,title));
        const date = document.createElement('time'); date.className = 'latest-set-date';
        const raw = track.date || track.uploaded || '';
        const iso = String(raw).match(/^[0-9]{4}-[0-9]{2}-[0-9]{2}/)?.[0];
        const stamp = Date.parse(raw);
        if (iso || Number.isFinite(stamp)) {
            date.dateTime = iso || new Date(stamp).toISOString();
            const displayDate = iso ? new Date(iso + 'T12:00:00Z') : new Date(stamp);
            date.textContent = new Intl.DateTimeFormat('en-GB', {day:'2-digit',month:'short',year:'numeric',timeZone:'America/Argentina/Buenos_Aires'}).format(displayDate);
        } else { date.textContent = '—'; date.title = 'Fecha no registrada'; }
        const duration = document.createElement('span'); duration.className = 'latest-set-duration';
        duration.dataset.playlistId = playlist.id; duration.dataset.trackDuration = index;
        setAlbumDuration(duration, track.duration);
        const meta = document.createElement('div'); meta.className = 'latest-set-meta';
        meta.append(date,duration);
        const actions = createTrackActions(track); actions.classList.add('latest-set-actions');
        card.append(art,title,meta,actions);
        rail.append(card);
    });
    section.append(header,rail);
    root.parentElement.insertBefore(section, $('techno-freaks'));
    const signature = $('mix-signature');
    root.parentElement.insertBefore(signature, $('techno-freaks'));
    const label = document.createElement('h2'); label.className = 'latest-all-heading'; label.textContent = 'ALL SETS';
    root.parentElement.insertBefore(label, $('techno-freaks'));
}
function renderCatalogue() {
    syncPlayerPreferences();
    const root = $('playlist');
    const signature = $('mix-signature');
    document.querySelector('#main-content .page-heading').before(signature);
    $('sets-section').after($('collections-section'));
    $('sets-section').querySelectorAll(':scope > .latest-sets, :scope > .latest-all-heading').forEach(node => node.remove());
    root.replaceChildren();
    const selected = playerState.playlists.filter(p => p.id === playerState.filter);
    const tracks = selected.flatMap(p => p.tracks.map((track, index) => ({ track, index, playlist: p })))
        .filter(({ track }) => !playerState.favoritesOnly || playerState.filter === 'radio' || setPreferences.favorites.has(setPreferenceId(track)));
    if (playerState.filter !== 'radio') tracks.sort((a,b) => latestSetDate(b.track) - latestSetDate(a.track));
    $('playlist-count').textContent = tracks.length;
    $('favorites-filter').classList.toggle('active', playerState.favoritesOnly);
    $('favorites-filter').setAttribute('aria-pressed', String(playerState.favoritesOnly));
    const errors = selected.filter(p => p.error);
    if (errors.length) {
        const status = document.createElement('div');
        status.className = 'empty-state';
        const message = document.createElement('p');
        message.textContent = errors.map(p => p.error).join(' ');
        const retry = document.createElement('button');
        retry.className = 'retry-button'; retry.textContent = 'Volver a intentar';
        retry.addEventListener('click', () => { retry.disabled = true; loadCatalogue(); });
        status.append(message, retry); root.append(status);
    }
    if (!tracks.length) {
        if (!errors.length) {
            const empty = document.createElement('p'); empty.className = 'empty-state';
            empty.textContent = !playerState.loaded ? 'Cargando tus sets…' : playerState.favoritesOnly && playerState.filter !== 'radio' ? 'Todavía no guardaste favoritos en esta colección.' : 'Todavía no hay sets en esta colección.';
            root.append(empty);
        }
        return;
    }
    if (window.NCCSkins?.render(root, tracks)) return;
    renderLatestSets(root, tracks);
    const list = document.createElement('ol'); list.className = 'track-list';
    tracks.forEach(({ track, index, playlist }, order) => {
        const li = document.createElement('li'); li.className = 'track-entry';
        const button = document.createElement('div'); button.className = 'track-row'; button.setAttribute('role', 'group');
        button.dataset.playlistId = playlist.id; button.dataset.trackIndex = index;
        button.setAttribute('aria-label', `Abrir reproductor ampliado: ${track.name}, ${playlist.title}`);
        const number = document.createElement('button'); number.type = 'button'; number.className = 'track-number'; number.setAttribute('aria-label', `Abrir ${track.name}`);
        number.textContent = String(order + 1).padStart(2, '0'); number.dataset.order = order + 1;
        const main = document.createElement('span'); main.className = 'track-main';
        const cover = document.createElement('img'); cover.className = 'track-thumb'; cover.src = track.cover; cover.alt = ''; cover.loading = 'lazy';
        const copy = document.createElement('span'); copy.className = 'track-text';
        const title = document.createElement('button'); title.type = 'button'; title.className = 'track-title'; title.textContent = track.name; title.setAttribute('aria-label', `Abrir reproductor ampliado: ${track.name}`);
        copy.append(title);
        const bpm = window.NCCSets?.bpmForSet?.(track);
        if (bpm) { const tempo = document.createElement('small'); tempo.className = 'set-bpm'; tempo.textContent = bpm + ' BPM'; copy.append(tempo); }
        main.append(cover, copy);
        const rowPlay = document.createElement('button'); rowPlay.type = 'button'; rowPlay.className = 'track-play';
        rowPlay.innerHTML = icon('play'); rowPlay.setAttribute('aria-label', `Reproducir ${track.name}`); rowPlay.title = 'Reproducir';
        const duration = document.createElement('span'); duration.className = 'track-duration';
        duration.dataset.playlistId = playlist.id; duration.dataset.trackDuration = index;
        duration.textContent = formatTrackDuration(track.duration);
        button.append(number, main, rowPlay, duration);
        const playAndExpandSelectedTrack = trigger => previewTrackInExpandedPlayer(playlist.id, index, track, trigger);
        number.addEventListener('click', event => { event.stopPropagation(); playAndExpandSelectedTrack(event.currentTarget); });
        title.addEventListener('click', event => { event.stopPropagation(); playAndExpandSelectedTrack(event.currentTarget); });
        rowPlay.addEventListener('click', event => {
            event.stopPropagation();
            playTrackAndExpand(playlist.id, index, track, event.currentTarget);
        });
        button.addEventListener('click', event => playAndExpandSelectedTrack(event.currentTarget));
        li.append(button, createTrackActions(track));
        if (window.NCCSets?.isAdmin?.() && playlist.id !== 'radio') {
            const adminActions = document.createElement('div'); adminActions.className = 'playlist-admin-actions';
            const actualIndex = playlist.tracks.indexOf(track);
            for (const [label, text, direction] of [['Subir en la lista', '↑', -1], ['Bajar en la lista', '↓', 1]]) {
                const control = document.createElement('button'); control.type = 'button'; control.className = 'playlist-admin-action'; control.textContent = text; control.title = label; control.setAttribute('aria-label', `${label}: ${track.name}`);
                control.disabled = direction < 0 ? actualIndex === 0 : actualIndex === playlist.tracks.length - 1;
                control.addEventListener('click', event => { event.stopPropagation(); window.NCCSets.move(track, direction); }); adminActions.append(control);
            }
            const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'playlist-admin-action playlist-admin-edit'; edit.textContent = 'Editar ficha'; edit.setAttribute('aria-label', `Editar ficha completa de ${track.name}`);
            edit.addEventListener('click', event => { event.stopPropagation(); window.NCCSets.edit(track); }); adminActions.append(edit);
            li.append(adminActions);
        }
        list.append(li);
    });
    root.append(list); syncActiveRows();
}
function syncActiveRows() {
    window.NCCSkins?.sync();
    document.querySelectorAll('.latest-set-play').forEach(button => {
        const playing = button.dataset.latestPlaylist === playerState.activePlaylistId && Number(button.dataset.latestIndex) === playerState.currentTrackIndex && playerState.isPlaying;
        const video = button.parentElement.querySelector('.latest-set-video');
        if (video) {
            if (playing) {
                if (!video.getAttribute('src')) video.src = video.dataset.src;
                if (video.paused && !video.dataset.starting) {
                    video.dataset.starting = '1';
                    video.play().then(() => { if (!video.paused) video.hidden = false; }).catch(() => { video.hidden = true; }).finally(() => { delete video.dataset.starting; });
                }
            } else { video.pause(); video.hidden = true; }
        }
        button.classList.toggle('is-playing', playing);
        button.innerHTML = playing ? vuMeter() : icon('play');
        button.setAttribute('aria-label', (playing ? 'Pausar ' : 'Reproducir ') + button.dataset.latestName);
    });
    document.querySelectorAll('.track-row').forEach(row => {
        const active = row.dataset.playlistId === playerState.activePlaylistId && Number(row.dataset.trackIndex) === playerState.currentTrackIndex;
        const playlist = getPlaylistById(row.dataset.playlistId);
        const track = playlist?.tracks[Number(row.dataset.trackIndex)];
        const action = 'Abrir reproductor ampliado';
        row.classList.toggle('active', active);
        row.setAttribute('aria-current', active ? 'true' : 'false');
        if (track) {
            row.setAttribute('aria-label', `${action}: ${track.name}, ${playlist.title}`);
            row.querySelector('.track-number')?.setAttribute('aria-label', `${action}: ${track.name}`);
            row.querySelector('.track-title')?.setAttribute('aria-label', `${action}: ${track.name}`);
        }
        const number = row.querySelector('.track-number');
        number.textContent = String(number.dataset.order).padStart(2, '0');
        const rowPlay = row.querySelector('.track-play'), playing = active && playerState.isPlaying;
        rowPlay.classList.toggle('is-playing', playing);
        rowPlay.innerHTML = playing ? vuMeter() : icon('play');
        rowPlay.setAttribute('aria-label', `${playing ? 'Pausar' : 'Reproducir'} ${track?.name || 'set'}`);
        rowPlay.title = playing ? 'Pausar' : 'Reproducir';
    });
}
function showMessage(message) {
    clearTimeout(messageTimer); $('player-message').textContent = message; $('player-message').hidden = !message;
    if (message) messageTimer = setTimeout(() => { $('player-message').hidden = true; }, 7000);
}
function syncPlaybackUI() {
    const playing = playerState.isPlaying;
    const available = getTotalTrackCount() > 0;
    $('play-button').innerHTML = icon(playing ? 'pause' : 'play');
    $('play-button').setAttribute('aria-label', playing ? 'Pausa' : 'Reproducir');
    $('play-button').title = playing ? 'Pausa' : 'Reproducir';
    ['play-button', 'prev-button', 'next-button'].forEach(id => { $(id).disabled = !available; });
    $('radio-button').disabled = !getPlaylistById('radio')?.tracks.length;
    const radioPlaying = playerState.radio && playing;
    $('radio-button').innerHTML = `${icon(radioPlaying ? 'pause' : 'play')}<span>${radioPlaying ? 'Pausar radio' : playerState.radio ? 'Continuar radio' : 'Escuchar radio'}</span>`;
    document.body.dataset.radio = playerState.radio ? 'on' : 'off';
    document.body.dataset.playing = playing && !playerState.isBuffering ? 'true' : 'false';
    const playerMode = $('player-mode');
    playerMode.textContent = playerState.radio ? 'NCC RADIO' : 'LISTO PARA ESCUCHAR';
    playerMode.hidden = Boolean(currentTrack() && !playerState.radio);
    syncActiveRows();
    syncPlayerPreferences();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
function selectTrack(playlistId, index, radio = false) {
    const playlist = getPlaylistById(playlistId), track = playlist?.tracks[index];
    if (!track) return null;
    playerState.requestId++;
    audio.pause();
    playerState.activePlaylistId = playlistId; playerState.currentTrackIndex = index;
    playerState.radio = playlistId === 'radio'; playerState.isPlaying = false; playerState.isBuffering = true;
    audio.src = track.url;
    $('track-name').textContent = track.name; $('track-artist').textContent = playerState.radio ? track.artist : 'CARDÚ';
    $('duration').textContent = formatTrackDuration(track.duration); $('current-time').textContent = '0:00';
    $('seek-slider').value = 0; $('seek-slider').disabled = true; paintRange($('seek-slider'), 0);
    showMessage(''); resetWaveform(audio); syncPlaybackUI();
    if (!$('waveform-panel').hidden && !window.NCCSets) loadWaveform(track, audio);
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: track.name, artist: playerState.radio ? track.artist : 'CARDÚ', album: playerState.radio ? 'NCC Radio' : track.playlistTitle,
            artwork: [{ src: new URL(track.animationPosterUrl || track.cover, location.href).href }]
        });
    }
    return track;
}
async function startPlayback() {
    const requestId = playerState.requestId;
    try { await audio.play(); }
    catch (error) {
        if (requestId !== playerState.requestId || error.name === 'AbortError') return;
        playerState.isPlaying = false; syncPlaybackUI();
        showMessage(error.name === 'NotAllowedError' ? 'Tocá reproducir para empezar a escuchar.' : 'No pudimos reproducir este set. Volvé a intentar o elegí otro.');
    }
}
function playTrack(playlistId, index, radio = false) {
    if (selectTrack(playlistId, index, radio)) return startPlayback();
}
function playTrackAndExpand(playlistId, index, track, trigger) {
    const selected = currentTrack();
    const active = selected === track || Boolean(selected?.key && track?.key && selected.key === track.key);
    if (active && playerState.isPlaying) {
        audio.pause();
        return;
    }
    const playback = active ? startPlayback() : playTrack(playlistId, index, false);
    window.NCCSets?.expand(trigger, track);
    return playback;
}
function previewTrackInExpandedPlayer(playlistId, index, track, trigger) {
    const playbackInProgress = Boolean(currentTrack() && !audio.paused && playerState.isPlaying);
    if (!playbackInProgress && currentTrack()?.url !== track.url) selectTrack(playlistId, index, false);
    window.NCCSets?.expand(trigger, track);
}
function togglePlay() {
    if (!currentTrack()) return;
    if (!audio.paused) audio.pause(); else startPlayback();
}
// NCC Radio has its own catalogue and never includes the DJ collections.
function radioQueue() {
    return (getPlaylistById('radio')?.tracks || []).map((_, index) => ({ playlistId: 'radio', index }));
}
function nextTrack(direction = 1) {
    if (!currentTrack()) return;
    const queue = playerState.radio ? radioQueue() : window.NCCSkins?.playbackQueue?.()
        ?? getPlaylistById(playerState.activePlaylistId).tracks.map((_, index) => ({ playlistId: playerState.activePlaylistId, index }));
    if (!queue.length) return;
    const position = queue.findIndex(item => item.playlistId === playerState.activePlaylistId && item.index === playerState.currentTrackIndex);
    const next = queue[(position + direction + queue.length) % queue.length];
    playTrack(next.playlistId, next.index, playerState.radio);
}
function startRadio() {
    const first = radioQueue()[0];
    if (!first) return;
    if (playerState.radio) { togglePlay(); return; }
    playTrack(first.playlistId, first.index, true);
}
function paintRange(input, value) { input.style.setProperty('--progress', `${value}%`); }
function updateProgress() {
    $('current-time').textContent = formatTime(audio.currentTime);
    const seekable = isSeekable(audio);
    $('seek-slider').disabled = !seekable;
    const ratio = seekable ? (audio.currentTime / audio.duration) : 0;
    $('seek-slider').value = Math.round(ratio * 1000); paintRange($('seek-slider'), ratio * 100);
    $('seek-slider').setAttribute('aria-valuetext', `${formatTime(audio.currentTime)} de ${formatTrackDuration(audio.duration)}`);
    if (!$('waveform-panel').hidden) { updateWaveformAria(audio); drawWaveform(audio); }
}
function updateDuration() {
    const duration = normalizeDuration(audio.duration);
    if (currentTrack() && duration) {
        currentTrack().duration = duration;
        $('duration').textContent = formatTrackDuration(duration);
        updatePlaylistDuration(playerState.activePlaylistId, playerState.currentTrackIndex, duration);
    }
    updateProgress();
}
function updatePlaylistDuration(playlistId, index, duration) {
    document.querySelectorAll(`[data-playlist-id="${playlistId}"][data-track-duration="${index}"]`).forEach(el => {
        if (el.classList.contains('latest-set-duration')) setAlbumDuration(el, duration);
        else el.textContent = formatTrackDuration(duration);
    });
}
async function loadPlaylistDurations() {
    const requestId = ++durationRequestId;
    for (const playlist of playerState.playlists) for (let index = 0; index < playlist.tracks.length; index++) {
        if (requestId !== durationRequestId) return;
        const track = playlist.tracks[index];
        if (track.duration) continue;
        try {
            const duration = await readAudioDuration(track.url);
            if (requestId !== durationRequestId) return;
            track.duration = duration; updatePlaylistDuration(playlist.id, index, duration);
            if (track === currentTrack()) $('duration').textContent = formatTrackDuration(duration);
        } catch { /* Unknown metadata stays as --:--; playback remains available. */ }
    }
}
function route() {
    const radioEnabled = enabledPlaylistSources.some(source => source.id === 'radio');
    const requestedHash = location.hash.slice(1) || 'sets';
    const requested = requestedHash === 'radio' && !radioEnabled ? 'sets' : requestedHash;
    const collection = enabledPlaylistSources.find(p => p.id === requested && p.id !== 'radio');
    const view = collection ? 'sets' : ['radio', 'tracklists', 'manifesto', 'acerca', 'tour-dates'].includes(requested) ? requested : 'sets';
    playerState.filter = view === 'radio' ? 'radio' : collection ? collection.id : defaultCollectionId;
    $('collection-filters').hidden = view !== 'sets';
    $('favorites-filter').hidden = view !== 'sets';
    $('page-title').textContent = ({ sets: 'SETS', radio: 'RADIO', tracklists: 'TRACKLISTS', manifesto: 'MANIFESTO', acerca: 'ABOUT', 'tour-dates': 'TOUR DATES' })[view];
    $('radio-feature').hidden = view !== 'radio';
    $('collections-section').hidden = view !== 'sets';
    $('sets-section').hidden = !['sets', 'radio'].includes(view);
    $('tracklists-section').hidden = view !== 'tracklists';
    $('about-section').hidden = view !== 'acerca';
    $('tour-section').hidden = view !== 'tour-dates';
    $('manifesto-section').hidden = view !== 'manifesto';
    $('manifesto-languages').hidden = view !== 'manifesto';
    $('mix-signature').hidden = !['sets', 'radio'].includes(view);
    $('page-quality').hidden = !['sets', 'radio'].includes(view);
    $('sets-title').textContent = view === 'radio' ? 'En la radio' : collection ? 'Sets de la colección' : 'SETS';
    document.querySelectorAll('[data-view]').forEach(link => {
        if (link.dataset.view === 'radio') link.hidden = !radioEnabled;
        const active = link.dataset.view === view;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-collection]').forEach(card => {
        card.hidden = !enabledPlaylistSources.some(source => source.id === card.dataset.collection);
    });
    document.querySelectorAll('[data-filter]').forEach(button => {
        button.hidden = !enabledPlaylistSources.some(source => source.id === button.dataset.filter);
        const active = button.dataset.filter === playerState.filter;
        button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
    renderCatalogue();
}
function initPlayer() {
    audio = $('audio-player'); audio.volume = 1;
    setupWaveform(audio, $('waveform-canvas'), $('waveform-status'));
    $('play-button').addEventListener('click', togglePlay);
    $('player-like').addEventListener('click', () => window.NCCSets ? window.NCCSets.toggleLike(currentTrack()) : toggleCurrentTrackPreference('likes'));
    $('favorites-filter').addEventListener('click', () => {
        playerState.favoritesOnly = !playerState.favoritesOnly;
        renderCatalogue();
    });
    window.addEventListener('storage', event => {
        if (event.key === setPreferencesKey || event.key === null) {
            setPreferences = readSetPreferences(); renderCatalogue();
        }
    });
    $('next-button').addEventListener('click', () => nextTrack());
    $('prev-button').addEventListener('click', () => nextTrack(-1));
    $('radio-button').addEventListener('click', startRadio);
    audio.addEventListener('play', () => { playerState.isPlaying = true; showMessage(''); syncPlaybackUI(); });
    audio.addEventListener('pause', () => { playerState.isPlaying = false; syncPlaybackUI(); });
    audio.addEventListener('waiting', () => { playerState.isBuffering = true; syncPlaybackUI(); });
    audio.addEventListener('playing', () => { playerState.isPlaying = true; playerState.isBuffering = false; syncPlaybackUI(); });
    audio.addEventListener('ended', () => nextTrack());
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('durationchange', updateDuration);
    audio.addEventListener('error', () => {
        if (!audio.getAttribute('src')) return;
        playerState.isPlaying = false; syncPlaybackUI();
        showMessage('Este set no está disponible ahora. Probá de nuevo o elegí otro.');
    });
    $('seek-slider').addEventListener('input', event => {
        if (isSeekable(audio)) { audio.currentTime = audio.duration * (Number(event.target.value) / 1000); updateProgress(); }
    });
    $('volume-slider').addEventListener('input', event => { audio.volume = Number(event.target.value) / 100; audio.muted = false; });
    $('mute-button').addEventListener('click', () => { audio.muted = !audio.muted; });
    audio.addEventListener('volumechange', () => {
        const volume = audio.muted ? 0 : Math.round(audio.volume * 100);
        $('volume-slider').value = volume; paintRange($('volume-slider'), volume);
        $('volume-value').textContent = `${volume}%`;
        $('mute-button').innerHTML = icon(volume ? 'volume' : 'muted');
        $('mute-button').setAttribute('aria-label', volume ? 'Silenciar' : 'Activar sonido');
    });
    $('waveform-toggle').addEventListener('click', () => {
        if (window.NCCSets) { window.NCCSets.open(currentTrack()); return; }
        const open = $('waveform-panel').hidden;
        $('waveform-panel').hidden = !open;
        $('waveform-toggle').setAttribute('aria-expanded', String(open));
        $('waveform-toggle').setAttribute('aria-label', open ? 'Ocultar forma de onda' : 'Mostrar forma de onda');
        if (open && currentTrack()) loadWaveform(currentTrack(), audio);
    });
    document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
        playerState.filter = button.dataset.filter;
        document.querySelectorAll('[data-filter]').forEach(b => {
            const active = b === button; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active));
        });
        renderCatalogue();
    }));
    function scrollToCollection(collectionId, behavior = 'smooth') {
        const target = document.getElementById(collectionId);
        if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior, block: 'start' }));
    }
    document.querySelectorAll('[data-collection]').forEach(card => card.addEventListener('click', () => {
        scrollToCollection(card.dataset.collection);
    }));
    window.addEventListener('hashchange', () => {
        route();
        const requested = location.hash.slice(1);
        const collection = enabledPlaylistSources.find(source => source.id === requested && source.id !== 'radio');
        if (collection) scrollToCollection(collection.id);
        else { window.scrollTo({ top: 0 }); $('main-content').focus({ preventScroll: true }); }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') { $('waveform-panel').hidden = true; $('waveform-toggle').setAttribute('aria-expanded', 'false'); }
        if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,button,a,summary,textarea,select,dialog,[contenteditable="true"],[role="slider"]')) return;
        if (event.code === 'Space') { event.preventDefault(); togglePlay(); }
        if (event.key === 'ArrowRight') { event.preventDefault(); nextTrack(); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); nextTrack(-1); }
    });
    if ('mediaSession' in navigator) {
        const seek = seconds => { if (isSeekable(audio)) audio.currentTime = clamp(seconds, 0, audio.duration); };
        const handlers = {
            play: startPlayback, pause: () => audio.pause(), nexttrack: () => nextTrack(), previoustrack: () => nextTrack(-1),
            seekto: detail => seek(detail.seekTime),
            seekbackward: detail => seek(audio.currentTime - (detail.seekOffset || 15)),
            seekforward: detail => seek(audio.currentTime + (detail.seekOffset || 15))
        };
        for (const [action, handler] of Object.entries(handlers)) try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* Optional device support. */ }
    }
    document.querySelectorAll('[data-manifesto-lang]').forEach(button => {
        button.addEventListener('click', () => {
            const language = button.dataset.manifestoLang;
            $('manifesto-en').hidden = language !== 'en';
            $('manifesto-es').hidden = language !== 'es';
            document.querySelectorAll('[data-manifesto-lang]').forEach(option => {
                const active = option === button;
                option.classList.toggle('active', active);
                option.setAttribute('aria-pressed', String(active));
            });
        });
    });
    if (location.hash === '#manifesto' && new URLSearchParams(location.search).get('lang') === 'es') document.querySelector('[data-manifesto-lang="es"]')?.click();
    route(); syncPlaybackUI(); loadCatalogue();
}
document.addEventListener('DOMContentLoaded', initPlayer);

function readAudioDuration(url) {
    return new Promise((resolve, reject) => {
        const metadataAudio = new Audio();
        let timeoutId;

        function cleanup() {
            clearTimeout(timeoutId);
            metadataAudio.removeEventListener('loadedmetadata', handleLoadedMetadata);
            metadataAudio.removeEventListener('error', handleError);
            metadataAudio.removeAttribute('src');
            metadataAudio.load();
        }

        function handleLoadedMetadata() {
            const duration = normalizeDuration(metadataAudio.duration);
            cleanup();

            if (duration > 0) {
                resolve(duration);
            } else {
                reject(new Error('Duración inválida'));
            }
        }

        function handleError() {
            cleanup();
            reject(new Error('No se pudieron cargar los metadatos'));
        }

        metadataAudio.preload = 'metadata';
        metadataAudio.addEventListener('loadedmetadata', handleLoadedMetadata);
        metadataAudio.addEventListener('error', handleError);

        timeoutId = window.setTimeout(function() {
            cleanup();
            reject(new Error('Tiempo de espera agotado'));
        }, 12000);

        metadataAudio.src = url;
        metadataAudio.load();
    });
}

function setupWaveform(audio, canvas, status) {
    waveformState.canvas = canvas;
    waveformState.status = status;

    if (!canvas) return;

    canvas.addEventListener('pointerdown', function(e) {
        if (!isSeekable(audio)) return;
        waveformState.isSeeking = true;
        canvas.setPointerCapture(e.pointerId);
        seekWaveformFromPointer(e, audio);
    });

    canvas.addEventListener('pointermove', function(e) {
        const rect = canvas.getBoundingClientRect();
        waveformState.hoverRatio = clamp((e.clientX - rect.left) / rect.width, 0, 1);

        if (waveformState.isSeeking) {
            seekWaveformFromPointer(e, audio);
        } else {
            drawWaveform(audio);
        }
    });

    canvas.addEventListener('pointerup', function(e) {
        waveformState.isSeeking = false;
        if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId);
        }
    });

    canvas.addEventListener('pointercancel', function(e) {
        waveformState.isSeeking = false;
        waveformState.hoverRatio = null;
        if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId);
        }
        drawWaveform(audio);
    });

    canvas.addEventListener('pointerleave', function() {
        if (!waveformState.isSeeking) {
            waveformState.hoverRatio = null;
            drawWaveform(audio);
        }
    });

    canvas.addEventListener('keydown', function(e) {
        if (!isSeekable(audio)) return;

        if (e.key === 'ArrowRight') {
            e.preventDefault();
            audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            audio.currentTime = Math.max(0, audio.currentTime - 5);
        } else if (e.key === 'Home') {
            e.preventDefault();
            audio.currentTime = 0;
        } else if (e.key === 'End') {
            e.preventDefault();
            audio.currentTime = audio.duration;
        }
    });

    window.addEventListener('resize', function() {
        drawWaveform(audio);
    });

    drawWaveform(audio);
}

function resetWaveform(audio) {
    waveformState.requestId += 1;
    waveformState.controller?.abort();
    waveformState.peaks = [];
    waveformState.hoverRatio = null;
    setWaveformStatus('Cargando forma de onda…');
    drawWaveform(audio);
}

async function loadWaveform(track, audio) {
    const canvas = waveformState.canvas;
    if (!canvas || !track) return;

    const waveformUrl = track.waveformUrl || track.url;
    if (Array.isArray(track.peaks) && track.peaks.length) { waveformState.peaks = track.peaks; setWaveformStatus(''); drawWaveform(audio); return; }
    const requestId = waveformState.requestId;

    if (!waveformUrl) {
        setWaveformStatus('Forma de onda no disponible. Podés usar la barra de progreso.');
        drawWaveform(audio);
        return;
    }

    const cachedPeaks = waveformState.cache.get(waveformUrl);
    if (cachedPeaks) {
        if (requestId !== waveformState.requestId) return;
        waveformState.peaks = cachedPeaks;
        setWaveformStatus('');
        drawWaveform(audio);
        return;
    }

    try {
        waveformState.controller?.abort();
        const controller = new AbortController();
        waveformState.controller = controller;
        if (track.format === 'FLAC' && typeof analyzeFLAC === 'function') {
            const peaks = await analyzeFLAC(track, controller.signal, progress => {
                if (requestId === waveformState.requestId) setWaveformStatus(`Cargando forma de onda… ${progress}%`);
            });
            if (requestId !== waveformState.requestId) return;
            waveformState.cache.set(waveformUrl, peaks); waveformState.peaks = peaks;
            setWaveformStatus(''); drawWaveform(audio); return;
        }
        if (track.size > 100 * 1024 * 1024) throw new Error('Publish precomputed peaks for large non-FLAC audio');
        const response = await fetch(waveformUrl, { mode: 'cors', signal: controller.signal });
        if (!response.ok) {
            throw new Error(`Waveform fetch failed (${response.status})`);
        }

        const arrayBuffer = await response.arrayBuffer();
        if (requestId !== waveformState.requestId) return;

        const audioContext = getWaveformAudioContext();
        const decodedAudio = await audioContext.decodeAudioData(arrayBuffer);
        if (requestId !== waveformState.requestId) return;

        const peaks = buildWaveformPeaks(decodedAudio, 1400);
        waveformState.cache.set(waveformUrl, peaks);
        waveformState.peaks = peaks;
        setWaveformStatus('');
    } catch (err) {
        if (err.name === 'AbortError') return;
        if (requestId !== waveformState.requestId) return;
        waveformState.peaks = [];
        setWaveformStatus('Forma de onda no disponible. Podés usar la barra de progreso.');
    }

    drawWaveform(audio);
}

function getWaveformAudioContext() {
    if (!waveformState.audioContext) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        waveformState.audioContext = new AudioContextClass();
    }

    return waveformState.audioContext;
}

function buildWaveformPeaks(audioBuffer, sampleCount) {
    const channels = [];
    const channelCount = audioBuffer.numberOfChannels;

    for (let i = 0; i < channelCount; i++) {
        channels.push(audioBuffer.getChannelData(i));
    }

    const blockSize = Math.max(1, Math.floor(audioBuffer.length / sampleCount));
    const peaks = [];
    let maxPeak = 0;

    for (let i = 0; i < sampleCount; i++) {
        const start = i * blockSize;
        const end = Math.min(start + blockSize, audioBuffer.length);
        let peak = 0;

        for (let channel = 0; channel < channels.length; channel++) {
            const data = channels[channel];
            for (let sample = start; sample < end; sample++) {
                const value = Math.abs(data[sample]);
                if (value > peak) peak = value;
            }
        }

        peaks.push(peak);
        if (peak > maxPeak) maxPeak = peak;
    }

    if (maxPeak === 0) return peaks;
    return peaks.map(peak => peak / maxPeak);
}

function drawWaveform(audio) {
    const canvas = waveformState.canvas;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const progress = isSeekable(audio) ? audio.currentTime / audio.duration : 0;
    const peaks = waveformState.peaks.length > 0
        ? waveformState.peaks
        : Array(160).fill(0.04);
    const gap = width < 420 ? 1 : 2;
    const barWidth = width < 420 ? 2 : 3;
    const step = barWidth + gap;
    const barCount = Math.max(24, Math.floor(width / step));
    const centerY = height * .72;
    const maxBarHeight = Math.max(8, height * .66);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(0, centerY - 1, width, 2);

    for (let i = 0; i < barCount; i++) {
        const ratio = barCount === 1 ? 0 : i / (barCount - 1);
        const peak = samplePeak(peaks, ratio);
        const barHeight = Math.max(3, peak * maxBarHeight);
        const x = i * step;
        const y = centerY - barHeight;
        const played = ratio <= progress;

        ctx.fillStyle = played ? '#9fbe7a' : 'rgba(190, 198, 193, 0.35)';
        ctx.fillRect(x, y, barWidth, barHeight);
        ctx.globalAlpha = .35;
        ctx.fillRect(x, centerY + 3, barWidth, barHeight * .34);
        ctx.globalAlpha = 1;
    }

    if (waveformState.hoverRatio !== null && isSeekable(audio)) {
        const hoverX = waveformState.hoverRatio * width;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(hoverX, 8, 1, height - 16);
    }

    if (isSeekable(audio)) {
        const progressX = clamp(progress, 0, 1) * width;
        ctx.fillStyle = '#9fbe7a';
        ctx.fillRect(progressX - 1, 6, 2, height - 12);
        ctx.beginPath();
        ctx.arc(progressX, centerY, 5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function samplePeak(peaks, ratio) {
    if (peaks.length === 0) return 0;

    const index = ratio * (peaks.length - 1);
    const left = Math.floor(index);
    const right = Math.min(peaks.length - 1, left + 1);
    const mix = index - left;

    return peaks[left] * (1 - mix) + peaks[right] * mix;
}

function seekWaveformFromPointer(e, audio) {
    if (!isSeekable(audio)) return;

    const rect = waveformState.canvas.getBoundingClientRect();
    const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    audio.currentTime = ratio * audio.duration;
    waveformState.hoverRatio = ratio;
    updateProgress(audio);
}

function updateWaveformAria(audio) {
    const canvas = waveformState.canvas;
    if (!canvas) return;

    const progress = isSeekable(audio) ? (audio.currentTime / audio.duration) * 100 : 0;
    canvas.setAttribute('aria-valuenow', Math.round(progress).toString());
    canvas.setAttribute('aria-valuetext', `${formatTime(audio.currentTime)} de ${formatTime(audio.duration)}`);
}

function setWaveformStatus(message) {
    if (waveformState.status) {
        waveformState.status.textContent = message;
    }
}

function isSeekable(audio) {
    return Boolean(audio && Number.isFinite(audio.duration) && audio.duration > 0);
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function encodePath(path) {
    return path.split('/').map(encodeURIComponent).join('/');
}

function normalizeDuration(value) {
    const duration = Number(value);
    return Number.isFinite(duration) && duration > 0 ? duration : 0;
}

function setAlbumDuration(label, duration) {
    const seconds = normalizeDuration(duration);
    const exact = formatTrackDuration(seconds);
    const minutes = Math.floor(seconds / 60) % 60;
    label.textContent = seconds > 3600
        ? Math.floor(seconds / 3600) + 'h' + (minutes ? String(minutes).padStart(2, '0') : '')
        : exact;
    label.title = exact;
    label.setAttribute('aria-label', 'Duración ' + exact);
}
function formatTrackDuration(duration) {
    return normalizeDuration(duration) > 0 ? formatTime(duration) : '--:--';
}

function formatTime(seconds) {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Personal likes and favorites are saved in this browser, without an account.
const setPreferencesKey = 'ncc-set-preferences-v1';
function readSetPreferences() {
    try {
        const saved = JSON.parse(localStorage.getItem(setPreferencesKey) || '{}');
        return {
            likes: new Set(Array.isArray(saved.likes) ? saved.likes.filter(value => typeof value === 'string') : []),
            favorites: new Set(Array.isArray(saved.favorites) ? saved.favorites.filter(value => typeof value === 'string') : [])
        };
    } catch { return { likes: new Set(), favorites: new Set() }; }
}
let setPreferences = readSetPreferences();
function setPreferenceId(track) { return track.key || track.url; }
function syncPlayerPreferences() {
    const track = currentTrack();
    for (const [id, kind, label] of [['player-like', 'likes', 'Me gusta']]) {
        const button = $(id);
        const selected = Boolean(track && setPreferences[kind].has(setPreferenceId(track)));
        button.disabled = !track;
        button.setAttribute('aria-pressed', String(selected));
        button.setAttribute('aria-label', (selected ? 'Quitar ' : '') + label + (track ? ': ' + track.name : ''));
        button.title = track ? (selected ? 'Quitar ' : '') + label + ' · Guardado en este navegador' : 'Elegí un set';
    }
}
function toggleCurrentTrackPreference(kind) {
    const track = currentTrack();
    if (track && toggleSetPreference(track, kind)) renderCatalogue();
}
function toggleSetPreference(track, kind) {
    const id = setPreferenceId(track);
    const updated = { likes: new Set(setPreferences.likes), favorites: new Set(setPreferences.favorites) };
    if (updated[kind].has(id)) updated[kind].delete(id); else updated[kind].add(id);
    try {
        localStorage.setItem(setPreferencesKey, JSON.stringify({ likes: [...updated.likes], favorites: [...updated.favorites] }));
    } catch {
        showMessage('El navegador no permite guardar tus preferencias. Revisá su configuración de almacenamiento.');
        return false;
    }
    setPreferences = updated;
    if (kind === 'favorites') globalThis.NCCSets?.favoriteChanged(track, updated.favorites.has(id));
    return true;
}
function createTrackActions(track) {
    const actions = document.createElement('div');
    actions.className = 'track-actions';
    for (const [kind, symbol, label] of [['likes', 'heart', 'Me gusta'], ['favorites', 'star', 'Favorito']]) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'track-action';
        button.dataset.preference = kind; button.dataset.preferenceId = setPreferenceId(track);
        const selected = setPreferences[kind].has(setPreferenceId(track));
        button.setAttribute('aria-pressed', String(selected));
        button.setAttribute('aria-label', (selected ? 'Quitar ' : '') + label + ': ' + track.name);
        button.title = (selected ? 'Quitar ' : '') + label + ' · Guardado en este navegador';
        button.innerHTML = icon(symbol) + '<span>' + label + '</span>';
        button.addEventListener('click', () => {
            if (!toggleSetPreference(track, kind)) return;
            renderCatalogue();
            const replacement = [...document.querySelectorAll('[data-preference]')].find(item =>
                item.dataset.preference === kind && item.dataset.preferenceId === setPreferenceId(track));
            (replacement || $('favorites-filter')).focus({ preventScroll: true });
        });
        actions.append(button);
    }
    return actions;
}
