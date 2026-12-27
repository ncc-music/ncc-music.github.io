// Public catalogue layouts share the same player, actions, preferences and set links.
(() => {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const key = 'ncc-skin-v1';
    const themes = { original: 'Original', soundcloud: 'SoundCloud', youtube: 'YouTube' };
    const node = (tag, cls, text) => {
        const element = document.createElement(tag);
        element.className = cls;
        if (text != null) element.textContent = text;
        return element;
    };
    const control = node('label', 'skin-control');
    control.innerHTML = icon('grid') + '<span>Vista</span>';
    const select = node('select', 'skin-select');
    select.setAttribute('aria-label', 'Cambiar vista');
    for (const [value, label] of Object.entries(themes)) select.add(new Option(label, value));
    control.append(select);
    header.querySelector('.brand').after(control);
    const root = document.documentElement;
    const section = $('sets-section');
    const profile = node('div', 'skin-profile');
    const info = node('div', 'skin-info');
    const artist = node('strong', '');
    const genre = node('span', '');
    const avatar = node('img', 'skin-avatar');
    avatar.src = '/assets/social/calavera-metalica.webp'; avatar.alt = '';
    info.append(artist, genre, node('small', '', 'Buenos Aires, Argentina'));
    profile.append(avatar, info);
    const tools = node('div', 'skin-tools');
    const heading = node('h2', '');
    const search = node('input', 'skin-search');
    search.type = 'search'; search.placeholder = 'Buscar sets'; search.setAttribute('aria-label', 'Buscar sets');
    tools.append(heading, search);
    section.prepend(profile, tools);
    const updateArtist = () => {
        artist.textContent = $('techno-title').textContent;
        genre.textContent = $('techno-title').parentElement.querySelector('.collection-genres').textContent.replace(/[\[\]]/g, '');
    };
    updateArtist();
    new MutationObserver(updateArtist).observe($('techno-title').parentElement, { subtree:true, childList:true });
    const tracksByKey = new Map();
    let active, pending;
    function apply(value) {
        const theme = Object.hasOwn(themes, value) ? value : 'original';
        root.dataset.skin = select.value = theme;
        const original = theme === 'original';
        profile.hidden = tools.hidden = original;
        control.title = 'Vista · ' + themes[theme];
        control.querySelector('span').textContent = original ? 'Vista' : themes[theme];
        heading.textContent = theme === 'soundcloud' ? 'Sets recientes' : 'Todos los sets';
        search.value = '';
        tracksByKey.clear();
        active = null;
    }
    let initial;
    try { initial = localStorage.getItem(key); } catch { /* Private browsing. */ }
    apply(initial);
    select.addEventListener('change', () => {
        apply(select.value);
        try { localStorage.setItem(key, select.value); } catch { /* Keep this session's choice. */ }
        renderCatalogue();
    });
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const empty = node('p', 'empty-state', 'No hay sets para esa búsqueda.');
    function filter() {
        const term = normalize(search.value);
        let count = 0;
        for (const { row, keywords } of tracksByKey.values()) {
            row.hidden = !keywords.includes(term);
            if (!row.hidden) count++;
        }
        empty.hidden = count !== 0;
    }
    search.addEventListener('input', filter);
    const player = $('audio-player');
    function progress() {
        if (!active?.slider || !isSeekable(player)) return;
        active.slider.value = Math.round(player.currentTime / player.duration * 1000);
        active.slider.parentElement.style.setProperty('--played', active.slider.value / 10 + '%');
        active.slider.setAttribute('aria-valuetext', formatTrackDuration(player.currentTime));
    }
    player.addEventListener('timeupdate', progress);
    player.addEventListener('loadedmetadata', () => {
        if (pending?.request === playerState.requestId && isSeekable(player)) player.currentTime = pending.fraction * player.duration;
        pending = null;
    });
    function sync() {
        const next = tracksByKey.get(currentTrack()?.key);
        if (active && active !== next) {
            active.row.classList.remove('selected');
            active.play.innerHTML = icon('play');
            active.play.setAttribute('aria-label', 'Reproducir ' + active.track.name);
            if (active.slider) {
                active.slider.value = 0;
                active.slider.removeAttribute('aria-valuetext');
                active.slider.parentElement.style.setProperty('--played', '0%');
            }
        }
        active = next;
        if (!active) return;
        active.row.classList.add('selected');
        active.play.innerHTML = icon(playerState.isPlaying ? 'pause' : 'play');
        active.play.setAttribute('aria-label', (playerState.isPlaying ? 'Pausar ' : 'Reproducir ') + active.track.name);
        progress();
    }
    function seekBar(track, index) {
        const bar = node('div', 'skin-wave');
        const slider = node('input', '');
        slider.type = 'range'; slider.min = 0; slider.max = 1000; slider.value = 0;
        slider.setAttribute('aria-label', 'Posición en ' + track.name);
        slider.addEventListener('input', () => {
            const fraction = Number(slider.value) / 1000;
            if (track.key !== currentTrack()?.key) selectTrack(track.playlistId, index);
            if (isSeekable(player)) player.currentTime = fraction * player.duration;
            else pending = { request:playerState.requestId, fraction };
            if (player.paused) startPlayback();
        });
        // Use stored peaks only. Older sets get a plain seek bar.
        const peaks = track.peaks;
        if (peaks?.length) {
            const bars = node('div', 'skin-peaks');
            bars.setAttribute('aria-hidden', 'true');
            const step = Math.ceil(peaks.length / 144);
            for (let i = 0; i < peaks.length; i += step) {
                const line = node('i', '');
                const height = Math.max(...peaks.slice(i, i + step));
                line.style.height = Math.max(5, Math.min(100, height * 100)) + '%';
                bars.append(line);
            }
            bar.append(bars);
        }
        bar.append(slider);
        return bar;
    }
    const dates = new Intl.DateTimeFormat('es-AR', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
    function entry({track, index, playlist}, grid) {
        const row = node('article', 'skin-entry');
        const open = () => window.NCCSets.open(track);
        const art = node('button', 'skin-art');
        art.type = 'button'; art.setAttribute('aria-label', 'Abrir ficha de ' + track.name);
        const image = node('img', '');
        image.loading = 'lazy'; image.alt = ''; image.src = track.animationPosterUrl || track.cover;
        art.append(image);
        if (grid && !track.animationPosterUrl) art.append(node('span', 'skin-print', track.name));
        const title = node('button', 'skin-title', track.name);
        title.type = 'button'; title.onclick = open;
        const play = node('button', 'skin-play');
        play.type = 'button'; play.innerHTML = icon('play');
        play.setAttribute('aria-label', 'Reproducir ' + track.name);
        play.onclick = () => {
            if (grid) playTrackAndExpand(playlist.id, index, track, play);
            else if (track.key === currentTrack()?.key) togglePlay();
            else playTrack(playlist.id, index);
        };
        art.onclick = grid ? () => window.NCCSets.expand(art, track) : open;
        if (grid) art.setAttribute('aria-label', 'Abrir reproductor de ' + track.name);
        const stamp = Date.parse(track.date || track.uploaded);
        const credit = node('span', 'skin-credit', ['CARDÚ', Number.isFinite(stamp) && dates.format(stamp)].filter(Boolean).join(' · '));
        const duration = node('span', 'skin-duration', formatTrackDuration(track.duration));
        duration.dataset.playlistId = playlist.id; duration.dataset.trackDuration = index;
        const actions = createTrackActions(track);
        const list = node('button','skin-list','Tracklist');
        list.type = 'button'; list.onclick = open;
        actions.append(list);
        row.append(art, play, title, credit, duration, actions);
        const wave = grid ? null : seekBar(track,index);
        if (wave) row.append(wave);
        const keywords = normalize([track.name, ...(track.tags || []), ...(track.tracklist || [])].join(' '));
        tracksByKey.set(track.key, { track, row, play, keywords, slider:wave?.querySelector('input') });
        return row;
    }
    window.NCCSkins = {
        sync,
        render(container, items) {
            if (select.value === 'original' || playerState.filter === 'radio') return false;
            const grid = select.value === 'youtube';
            const feed = node('div', grid ? 'skin-grid' : 'skin-feed');
            tracksByKey.clear(); active = null;
            for (const item of items) feed.append(entry(item, grid));
            container.append(feed, empty);
            filter(); sync();
            return true;
        }
    };
})();
