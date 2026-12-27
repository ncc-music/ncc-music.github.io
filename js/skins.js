// Public catalogue layouts share the same player, actions, preferences and set links.
(() => {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const key = 'ncc-skin-v1';
    const themes = { original: 'NCC', soundcloud: 'SC', youtube: 'TV' };
    const node = (tag, cls, text) => {
        const element = document.createElement(tag);
        element.className = cls;
        if (text != null) element.textContent = text;
        return element;
    };
    const control = node('label', 'skin-control');
    control.innerHTML = icon('grid') + '<span>Skin</span>';
    const select = node('select', 'skin-select');
    select.setAttribute('aria-label', 'Cambiar skin');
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
        control.title = 'Skin · ' + themes[theme];
        if (theme === 'soundcloud') {
            const video = $('expanded-skull-video');
            video.pause();
            if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
            document.querySelectorAll('.latest-set-video').forEach(item => item.pause());
        }
        heading.textContent = theme === 'soundcloud' ? 'Sets recientes' : 'Todos los sets';
        search.value = '';
        waveObserver.disconnect();
        tracksByKey.clear();
        active = null;
    }
    let initial;
    try { initial = localStorage.getItem(key); } catch { /* Private browsing. */ }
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
        active.slider.value = Math.round(player.currentTime / player.duration * 10000);
        active.slider.parentElement.style.setProperty('--played', active.slider.value / 100 + '%');
        active.elapsed.textContent = formatTime(player.currentTime);
        active.slider.setAttribute('aria-valuetext', active.elapsed.textContent + ' de ' + formatTime(player.duration));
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
                active.elapsed.textContent = '0:00';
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
    // Sample the saved audio envelope at the actual display width. Mixing the
    // mean with the peak keeps accents distinct on heavily limited recordings.
    function waveformPath(peaks, width) {
        const count = Math.min(peaks.length, Math.max(1, Math.floor(width / 3)));
        const levels = [];
        for (let i = 0; i < count; i++) {
            const from = Math.floor(i * peaks.length / count);
            const end = Math.floor((i + 1) * peaks.length / count);
            let sum = 0, peak = 0;
            for (let j = from; j < end; j++) {
                const value = Number.isFinite(peaks[j]) ? Math.abs(peaks[j]) : 0;
                sum += value;
                peak = Math.max(peak, value);
            }
            levels.push(.65 * sum / (end - from) + .35 * peak);
        }
        const sorted = [...levels].sort((a, b) => a - b);
        const ceiling = Math.max(.01, sorted[Math.floor(count * .99)]);
        const path = levels.map((value, i) => {
            const height = Math.max(2, Math.round(70 * Math.min(1, value / ceiling) ** 1.65));
            return 'M' + (3 * i) + ' 72v-' + height + 'h2v' + height + 'z';
        }).join('');
        // A shorter, translucent mirror shares the exact same bar positions.
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + count * 3 + ' 100" preserveAspectRatio="none">'
            + '<path id="bars" d="' + path + '"/><use href="#bars" opacity=".35" transform="translate(0 100) scale(1 -.36)"/></svg>';
        return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    }
    const waveObserver = new ResizeObserver(entries => {
        for (const { target, contentRect } of entries) {
            if (!target.isConnected || !contentRect.width) continue;
            const peaks = tracksByKey.get(target.dataset.waveKey)?.track.peaks;
            if (peaks?.length) target.style.setProperty('--wave-mask', waveformPath(peaks, contentRect.width));
        }
    });
    function seekBar(track, index, duration) {
        const bar = node('div', 'skin-wave');
        const slider = node('input', '');
        const elapsed = node('span', 'skin-elapsed', '0:00');
        const hint = node('span', 'skin-seek-hint');
        hint.setAttribute('aria-hidden', 'true');
        slider.type = 'range'; slider.min = 0; slider.max = 10000; slider.value = 0;
        slider.setAttribute('aria-label', 'Posición en ' + track.name);
        const showPosition = fraction => {
            const seconds = currentTrack()?.key === track.key && isSeekable(player) ? player.duration : track.duration;
            hint.textContent = seconds ? formatTime(fraction * seconds) : Math.round(fraction * 100) + '%';
            bar.style.setProperty('--cursor', fraction * 100 + '%');
            bar.classList.add('previewing');
        };
        const clearPosition = () => {
            bar.classList.remove('previewing');
            bar.style.removeProperty('--cursor');
        };
        slider.addEventListener('pointermove', event => {
            const rect = slider.getBoundingClientRect();
            showPosition(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
        });
        for (const event of ['pointerleave', 'pointercancel', 'blur']) slider.addEventListener(event, clearPosition);
        slider.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') clearPosition(); });
        slider.addEventListener('input', () => {
            const fraction = Number(slider.value) / slider.max;
            if (track.key !== currentTrack()?.key) selectTrack(track.playlistId, index);
            if (isSeekable(player)) player.currentTime = fraction * player.duration;
            else pending = { request:playerState.requestId, fraction };
            if (player.paused) startPlayback();
        });
        if (track.peaks?.length) {
            bar.dataset.waveKey = track.key;
            waveObserver.observe(bar);
        }
        bar.append(elapsed, duration, hint, slider);
        return { bar, slider, elapsed };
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
        const wave = grid ? null : seekBar(track, index, duration);
        row.append(art, play, title, credit, wave ? wave.bar : duration, actions);
        const keywords = normalize([track.name, ...(track.tags || []), ...(track.tracklist || [])].join(' '));
        tracksByKey.set(track.key, { track, row, play, keywords, slider:wave?.slider, elapsed:wave?.elapsed });
        return row;
    }
    apply(initial);
    window.NCCSkins = {
        sync,
        render(container, items) {
            if (select.value === 'original' || playerState.filter === 'radio') return false;
            const grid = select.value === 'youtube';
            const feed = node('div', grid ? 'skin-grid' : 'skin-feed');
            waveObserver.disconnect();
            tracksByKey.clear(); active = null;
            for (const item of items) feed.append(entry(item, grid));
            container.append(feed, empty);
            filter(); sync();
            return true;
        }
    };
})();
