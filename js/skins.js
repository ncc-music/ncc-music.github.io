// Public catalogue layouts share the same player, actions, preferences and set links.
(() => {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const key = 'ncc-skin-v1';
    const modeKey = 'ncc-nns-mode-v1';
    const themes = { nns: 'PRO', nns2: 'NNS 2', original: 'Original' };
    const node = (tag, cls, text) => {
        const element = document.createElement(tag);
        element.className = cls;
        if (text != null) element.textContent = text;
        return element;
    };
    const control = node('details', 'skin-control');
    const trigger = node('summary', 'nav-link skin-trigger');
    trigger.setAttribute('aria-label', 'Cambiar vista');
    trigger.setAttribute('title', 'Cambiar vista');
    trigger.innerHTML = '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9"/><circle cx="8.5" cy="6" r="2.5"/><circle cx="15.5" cy="12" r="2.5"/><circle cx="9.5" cy="18" r="2.5"/></svg>';
    const choices = node('div', 'skin-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', 'Cambiar vista');
    for (const [value, label] of Object.entries(themes)) {
        const option = node('button', 'skin-choice', label);
        option.type = 'button';
        option.dataset.layout = value;
        option.addEventListener('click', () => {
            control.open = false;
            if (value === root.dataset.edition) return trigger.focus({ preventScroll:true });
            const url = new URL(location.href);
            if (url.searchParams.get('view') === 'nns2') {
                url.searchParams.delete('view');
                history.replaceState(history.state, '', url);
            }
            apply(value);
            trigger.focus({ preventScroll:true });
            try { localStorage.setItem(key, value); } catch { /* Session only. */ }
            renderCatalogue();
        });
        choices.append(option);
    }
    const modeButton = node('button', 'skin-mode');
    modeButton.type = 'button';
    const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>';
    const moon = '<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>';
    let light = false;
    function syncMode() {
        const nns = root.dataset.layout === 'nns';
        modeButton.hidden = !nns;
        if (nns && light) root.dataset.mode = 'light';
        else delete root.dataset.mode;
        modeButton.innerHTML = '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">' + (light ? moon : sun) + '</svg>';
        modeButton.append(light ? 'Modo oscuro' : 'Modo claro');
    }
    modeButton.addEventListener('click', () => {
        light = !light;
        syncMode();
        try { localStorage.setItem(modeKey, light ? 'light' : 'dark'); } catch { /* Session only. */ }
        control.open = false;
        trigger.focus({preventScroll:true});
    });
    choices.append(modeButton);
    control.append(trigger, choices);
    header.querySelector('.rabbit-link').before(control);
    document.addEventListener('pointerdown', event => {
        if (control.open && !control.contains(event.target)) control.open = false;
    });
    control.addEventListener('focusout', event => {
        if (event.relatedTarget && !control.contains(event.relatedTarget)) control.open = false;
    });
    control.addEventListener('keydown', event => {
        if (event.key === 'Escape' && control.open) {
            event.preventDefault();
            control.open = false;
            trigger.focus();
        }
        if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        control.open = true;
        const options = Array.from(choices.children).filter(button => !button.hidden);
        const index = options.indexOf(document.activeElement);
        const next = index < 0 ? options.find(button => button.getAttribute('aria-pressed') === 'true')
            : options[(index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length];
        next.focus();
    });
    const root = document.documentElement;
    const section = $('sets-section');
    const profile = node('div', 'skin-profile');
    const info = node('div', 'skin-info');
    const artist = node('strong', '');
    const genre = node('span', '');
    const avatar = node('img', 'skin-avatar');
    avatar.src = '/assets/social/calavera-metalica.webp'; avatar.alt = '';
    const locationLabel = node('small', 'skin-city', 'Buenos Aires, Argentina');
    const tagline = node('p', 'sc-tagline');
    const signature = node('img', 'sc-signature');
    signature.alt = 'Same vibe. Lossless sound.';
    signature.src = 'assets/sc-lossless.svg';
    const formats = node('small', 'sc-formats');
    const setTotal = node('strong', '', '—');
    function updateProfile() {
        updateComments?.();
        const playlist = getPlaylistById(playerState.filter);
        const tracks = (playlist?.tracks || []).filter(t => t.available !== false && t.published !== false);
        setTotal.textContent = playlist && !playlist.error ? tracks.length.toLocaleString('en-US') : '—';
        const available = new Set(tracks.map(t => t.format));
        const lossless = ['WAV', 'FLAC'].filter(format => available.has(format));
        tagline.hidden = formats.hidden = !lossless.length;
        if (lossless.length === available.size) {
            tagline.replaceChildren(signature);
        } else {
            tagline.replaceChildren(node('b','','Lossless'), node('span','','Audio available'));
        }
        formats.textContent = lossless.join(' / ');
        formats.classList.toggle('nns-flac', formats.textContent === 'FLAC');
    }
    const tvControls = node('div', 'tv-controls');
    const tvPlay = node('button', 'tv-play');
    const tvView = node('button', 'tv-view');
    tvPlay.type = tvView.type = 'button';
    tvView.setAttribute('aria-controls', 'playlist');
    const listIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/></svg>';
    let listView = false;
    function setView(list) {
        listView = list;
        section.classList.toggle('tv-list', list);
        tvView.innerHTML = list ? icon('grid') + 'Portadas' : listIcon + 'Lista';
    }
    setView(false);
    tvView.addEventListener('click', () => setView(!listView));
    tvControls.append(tvPlay, tvView);
    const badges = node('div','sc-badges');
    const pro = node('small','sc-pro');
    pro.title = 'Artist Pro · NCC edition';
    pro.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 1C5.8 1 1 5.5 1 11c0 4.4 2 6.5 5 7.4V22h3v-3h2v3h2v-3h2v3h3v-3.6c3-1 5-3 5-7.4C23 5.5 18.2 1 12 1ZM6 10a2.5 3.3 0 1 0 5 0 2.5 3.3 0 1 0-5 0Zm7 0a2.5 3.3 0 1 0 5 0 2.5 3.3 0 1 0-5 0Zm-1 3-2 3h4z"/></svg>ARTIST PRO';
    badges.append(pro);
    info.append(artist, genre, locationLabel, tvControls, badges);
    const mixMark = node('div', 'nns-signature');
    const credit = node('span', 'nns-credit');
    credit.setAttribute('role', 'img');
    credit.setAttribute('aria-label', 'Mixed by CARDÚ');
    mixMark.append(credit);
    profile.append(avatar, info, tagline, mixMark);
    section.prepend(profile);
    const settings = node('div', 'nns-settings');
    const manifestoLink = header.querySelector('.rabbit-link');
    function placeHeader(layout) {
        // Move the live controls so their language and event handlers survive skin changes.
        const language = header.querySelector('.site-language');
        const controls = language ? [control, language] : [control];
        if (layout === 'nns') {
            header.prepend(profile);
            header.querySelector('.social-links').before(settings);
            settings.append(...controls);
        } else if (settings.isConnected) {
            section.prepend(profile);
            manifestoLink.before(...controls);
            settings.remove();
        }
    }
    const bookingShortcut = node('a','v2-booking','BOOKING ↗');
    const bookingSource = document.querySelector('.about-section .booking-link');
    bookingShortcut.href = bookingSource.href;
    new MutationObserver(() => { bookingShortcut.href = bookingSource.href; }).observe(bookingSource, {attributes:true, attributeFilter:['href']});
    let sidebar, refreshComments, updateComments;
    // NCC profile totals are independent of the dated external SoundCloud activity.
    function buildSoundCloudSidebar() {
        const base = 'https://soundcloud.com';
        const account = '/nicolascardu';
        const ncc = { followers:2769, following:221 };
        const profileData = {
            date:'Dec 28, 2026', likes:137,
            favorites:[
                ['Artaphine', 'SDB - Symphony [Artaphine Premiere]', '/artaphine/sdb-symphony-artaphine-premiere', 'artworks-000476637303-whyxgf', '287K plays'],
                ['Wick', 'V+1032D Wick - Bite Force', '/wild369wick/sets/wick-bite-force', 'artworks-SHiayFjR6Xm2kgPJ-4VF8jg', 'EP · 2026'],
                ['CVNSUMED', 'Methodical Ruler', '/cvnsumed/methodical-ruler', 'artworks-61OpYboTZ1NlNCnS-m6eEVg', '34.9K plays']
            ],
            artists:[
                ['Somniac One', '/somniac_one', 'avatars-JG1JLKx7q5B9DhVG-Uir8HQ', '11.5K', 30],
                ['IMPVLSIV', '/impvlsivtech', 'avatars-UfcMZ9yzo8ywpjZt-fpPO0Q', '469', 3],
                ['TÉNÈBRE', '/tenebreaudio', 'avatars-cEyjV0W7zzcgEz61-D681og', '3,030', 109]
            ]
        };
        function link(path, label, cls = '') {
            const a = node('a', cls, label);
            a.href = path.startsWith('/') ? base + path : path;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            return a;
        }
        function thumbnail(key) {
            const img = node('img','');
            img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.alt = '';
            img.src = 'https://i1.sndcdn.com/' + key + '-t120x120.jpg';
            img.addEventListener('error', () => { img.src = avatar.src; }, { once:true });
            return img;
        }
        const aside = node('aside','sc-sidebar');
        aside.setAttribute('aria-label','CARDÚ’s NCC profile');
        const stats = node('div','sc-stats');
        for (const [label, value] of [['Followers', ncc.followers], ['Following', ncc.following], ['Tracks', setTotal]]) {
            const stat = node('div','sc-stat');
            stat.append(node('span','',label), typeof value === 'number' ? node('strong','',value.toLocaleString('en-US')) : value);
            stats.append(stat);
        }
        const details = node('div','sc-activity');
        details.id = 'sc-activity';
        const toggle = node('button','sc-more','Profile');
        toggle.type = 'button';
        toggle.setAttribute('aria-controls', details.id);
        toggle.setAttribute('aria-expanded','false');
        toggle.onclick = () => {
            const open = toggle.getAttribute('aria-expanded') !== 'true';
            toggle.setAttribute('aria-expanded',String(open));
            aside.classList.toggle('is-open',open);
        };
        stats.append(toggle);
        const stamp = node('small','sc-stamp','NCC.AR');
        const follow = link(account,'Follow on SoundCloud','sc-follow');
        follow.title = 'Open CARDÚ’s SoundCloud profile';
        const booking = node('p','sc-booking','Booking · ');
        const email = document.querySelector('.about-section .booking-link strong')?.textContent.trim() || 'zara@ncc.ar';
        booking.append(link('mailto:' + email, email));
        const socials = node('div','sc-networks');
        for (const name of ['Instagram','YouTube','Facebook','Telegram']) {
            const original = header.querySelector('a[aria-label^="' + name + '"]');
            const url = name === 'Facebook' ? 'https://www.facebook.com/ncc.raww' : original?.href;
            if (!url) continue;
            const network = link(url);
            const mark = node('img','');
            mark.src = original?.querySelector('img').src || 'assets/social/facebook-round-brush.webp';
            mark.alt = '';
            network.append(mark,name);
            socials.append(network);
        }
        details.append(follow,booking,socials);
        function group(title, path) {
            const block = node('section','sc-group');
            const heading = node('h3','',title);
            const all = link(account + '/' + path,'View all');
            all.setAttribute('aria-label','View all · ' + title);
            heading.append(all);
            block.append(heading);
            details.append(block);
            return block;
        }
        details.append(node('small','sc-source','SoundCloud · ' + profileData.date));
        const likes = group(profileData.likes + ' likes','likes');
        for (const [artist,title,path,art,meta] of profileData.favorites) {
            const item = link(path,null,'sc-item');
            const copy = node('span','');
            copy.append(node('span','',artist),node('b','',title),node('small','',meta));
            item.title = title;
            item.append(thumbnail(art),copy);
            likes.append(item);
        }
        const following = group('Following on SoundCloud','following');
        for (const [name,path,art,count,tracks] of profileData.artists) {
            const item = link(path,null,'sc-item sc-person');
            const copy = node('span','');
            const meta = node('small','');
            meta.innerHTML = icon('user') + count + icon('wave') + tracks;
            meta.setAttribute('aria-label',count + ' followers, ' + tracks + ' tracks');
            copy.append(node('b','',name),meta);
            item.append(thumbnail(art),copy,node('span','sc-visit','View profile'));
            following.append(item);
        }
        const comments = node('section','sc-group');
        const recent = node('div','');
        comments.append(node('h3','','Recent comments'), node('small','sc-source','NCC.AR'), recent);
        details.append(comments);
        // Only query public sets when the profile is visible, including on mobile.
        let visible = false, lastKey = '', generation = 0;
        async function refresh() {
            if (!visible || !playerState.loaded) return;
            const tracks = (getPlaylistById(playerState.filter)?.tracks || [])
                .filter(t => t.id && t.slug && t.available && t.published !== false);
            const key = JSON.stringify(tracks.map(t => [t.id,t.slug,t.name]));
            if (key === lastKey) return;
            lastKey = key;
            const version = ++generation;
            recent.replaceChildren(node('p','sc-comment','Loading comments…'));
            const entries = [];
            let failed = false;
            async function readNext() {
                while (tracks.length && version === generation) {
                    const track = tracks.shift();
                    try {
                        const response = await fetch('/api/sets/' + encodeURIComponent(track.id) + '/community', {
                            signal:AbortSignal.timeout(10000)
                        });
                        if (!response.ok) throw new Error();
                        const data = await response.json();
                        for (const comment of data.comments.slice(0,3)) {
                            if (!comment.hidden && comment.body) entries.push({track,comment});
                        }
                    } catch { failed = true; }
                }
            }
            await Promise.all([readNext(),readNext()]);
            if (version !== generation) return;
            entries.sort((a,b) => Date.parse(b.comment.createdAt) - Date.parse(a.comment.createdAt));
            recent.replaceChildren();
            if (failed) lastKey = '';
            if (!entries.length) recent.append(node('p','sc-comment',failed ? 'Comments unavailable.' : 'No comments yet. Be the first freak.'));
            for (const {track,comment} of entries.slice(0,3)) {
                const row = node('p','sc-comment');
                row.style.overflowWrap = 'anywhere';
                const title = node('a','',track.name);
                title.href = '/set/' + encodeURIComponent(track.slug);
                title.onclick = event => {
                    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    window.NCCSets.open(track);
                };
                const message = node('span','comment-body',comment.body);
                row.append(title,node('br',''),node('b','',comment.author || 'AnonymousFreak'),' · ',message);
                recent.append(row);
            }
        }
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) refresh();
        }, {rootMargin:'250px'});
        observer.observe(comments);
        refreshComments = () => { lastKey = ''; generation++; refresh(); };
        updateComments = refresh;
        const install = node('button','sc-install','Install NCC');
        install.type = 'button';
        install.onclick = () => $('install-app').click();
        details.append(install);
        aside.append(stats, stamp, details);
        return aside;
    }


    const countLabel = $('playlist-count').nextSibling;
    const searchBox = node('label', 'skin-searchbox');
    searchBox.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
    const search = node('input', 'skin-search');
    search.type = 'search'; search.placeholder = 'Buscar sets o temas'; search.setAttribute('aria-label', search.placeholder);
    searchBox.append(search);
    const order = node('select', 'skin-order');
    order.setAttribute('aria-label', 'Ordenar sets');
    for (const [id, label] of [['recent','Recientes'],['oldest','Más antiguos'],['title','A – Z']]) {
        order.add(new Option(label, id));
    }
    const energyOption = new Option('Intensidad', 'energy');
    order.addEventListener('change', () => renderCatalogue());
    const favorites = $('favorites-filter');
    const categoryBar = node('div', 'nns-categories');
    categoryBar.setAttribute('role', 'group');
    categoryBar.setAttribute('aria-label', 'Filtrar por categoría');
    let selectedCategory = '';
    function selectCategory(value) {
        selectedCategory = value;
        for (const button of categoryBar.children) {
            button.setAttribute('aria-pressed', String(button.value === value));
        }
        filter();
    }
    for (const category of window.NCCSets.categories) {
        const button = node('button', 'nns-category', category);
        button.type = 'button';
        button.value = category;
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-controls', 'playlist');
        button.addEventListener('click', () => selectCategory(selectedCategory === category ? '' : category));
        categoryBar.append(button);
    }
    const searchToggle = node('button', 'nns-search-toggle');
    searchToggle.type = 'button';
    searchToggle.setAttribute('aria-label', 'Buscar y filtrar');
    searchToggle.title = 'Buscar y filtrar';
    searchToggle.append(searchBox.querySelector('svg').cloneNode(true));
    const searchPanel = node('div', 'nns-search-panel');
    searchPanel.id = 'catalogue-search';
    searchPanel.append(searchBox, order);
    searchToggle.setAttribute('aria-controls', searchPanel.id);
    favorites.before(categoryBar, searchToggle, searchPanel);
    function toggleSearch(open) {
        searchToggle.setAttribute('aria-expanded', String(open));
        searchPanel.hidden = !open;
        if (open) search.focus();
        else if (search.value) {
            search.value = '';
            filter();
        }
    }
    searchToggle.addEventListener('click', () => toggleSearch(searchPanel.hidden));
    searchPanel.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        toggleSearch(false);
        searchToggle.focus();
    });
    $('playlist-count').parentElement.setAttribute('aria-live', 'polite');
    const updateArtist = () => {
        artist.textContent = $('techno-title').textContent;
        genre.textContent = $('techno-title').parentElement.querySelector('.collection-genres').textContent.replace(/[\[\]]/g, '');
    };
    updateArtist();
    new MutationObserver(updateArtist).observe($('techno-title').parentElement, { subtree:true, childList:true });
    const tracksByKey = new Map();
    let active, pending;
    function tvTarget() {
        if (active && !active.row.hidden && (playerState.isPlaying || player.currentTime > 0)) return active;
        for (const item of tracksByKey.values()) if (!item.row.hidden) return item;
    }
    function updateTvPlay() {
        if (root.dataset.skin !== 'youtube') return;
        const target = tvTarget();
        const playing = target && target === active && playerState.isPlaying;
        tvPlay.disabled = !target;
        tvPlay.innerHTML = playing ? icon('pause') + 'Pausar' : icon('play') + 'Reproducir';
        tvPlay.title = target?.track.name || '';
    }
    tvPlay.addEventListener('click', () => tvTarget()?.play.click());
    function apply(value) {
        // Preserve explicit NCC choices. New visits and retired layouts use NNS.
        const layout = value === 'original' ? 'original' : 'nns';
        // Keep the existing transport and waveform implementation for NNS.
        const theme = layout === 'nns' ? 'soundcloud' : layout;
        const v2 = value === 'nns2';
        root.dataset.edition = v2 ? 'nns2' : layout;
        root.dataset.layout = layout;
        if (v2) manifestoLink.before(bookingShortcut);
        else bookingShortcut.remove();
        syncMode();
        closeQueue();
        if (theme === 'original' && root.dataset.skin && root.dataset.skin !== theme) {
            shuffled = null;
            player.loop = false;
        }
        root.dataset.skin = theme;
        window.NCCLanguage?.apply();
        placeHeader(layout);
        window.NCCDetailWaveform?.refreshSkin?.();
        countLabel.textContent = ' sets';
        const original = theme === 'original';
        profile.hidden = original;
        categoryBar.hidden = searchToggle.hidden = original;
        if (original) searchPanel.after(favorites);
        else searchPanel.append(favorites);
        toggleSearch(false);
        tvControls.hidden = theme !== 'youtube';
        tagline.hidden = formats.hidden = true;
        const formatHost = layout === 'nns' ? profile : badges;
        formatHost.append(formats);
        if (theme === 'soundcloud') {
            updateProfile();
            if (!sidebar) {
                sidebar = buildSoundCloudSidebar();
            }
            (v2 ? $('about-section') : section).append(sidebar);
        }
        for (const button of choices.querySelectorAll('.skin-choice')) {
            button.setAttribute('aria-pressed', String(button.dataset.layout === root.dataset.edition));
        }
        if (!original) {
            const videos = [...document.querySelectorAll('.latest-set-video')];
            if (theme === 'youtube') {
                videos.push($('expanded-skull-video'));
                $('expanded-skull-poster').hidden = false;
            }
            for (const video of videos) {
                video.pause();
                video.hidden = true;
                if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
            }
        }
        if (original) {
            selectCategory('');
            order.value = 'recent';
        }
        waveObserver.disconnect();
        tracksByKey.clear();
        active = null;
        updateTvPlay();
        syncDock();
    }
    let initial;
    try {
        initial = localStorage.getItem(key);
        light = localStorage.getItem(modeKey) === 'light';
    } catch { /* Private browsing. */ }
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const empty = node('p', 'empty-state', 'No hay sets para esa búsqueda.');
    function filter() {
        if (!empty.isConnected) return;
        const term = normalize(search.value);
        let count = 0;
        for (const { row, keywords, category } of tracksByKey.values()) {
            row.hidden = Boolean(selectedCategory && category !== selectedCategory) || !keywords.includes(term);
            if (!row.hidden) count++;
        }
        $('playlist-count').textContent = count;
        countLabel.textContent = count === 1 ? ' set' : ' sets';
        empty.hidden = count !== 0;
        if (!count) empty.textContent = term ? 'No hay sets para esa búsqueda.' : 'No hay sets en esta categoría.';
        updateTvPlay();
    }
    search.addEventListener('input', filter);
    const player = $('audio-player');
    const playButton = $('play-button');
    function progress() {
        const seekable = isSeekable(player);
        const fraction = seekable ? player.currentTime / player.duration : 0;
        if (root.dataset.skin === 'soundcloud') playButton.style.setProperty('--ring', (fraction * 100) + '%');
        if (!active || !seekable) return;
        active.row.style.setProperty('--played', (fraction * 100) + '%');
        if (!active.slider) return;
        active.slider.value = Math.round(fraction * 10000);
        active.elapsed.textContent = formatTime(player.currentTime);
        active.slider.setAttribute('aria-valuetext', active.elapsed.textContent + ' de ' + formatTime(player.duration));
    }
    player.addEventListener('timeupdate', progress);
    player.addEventListener('emptied', progress);
    player.addEventListener('loadedmetadata', () => {
        if (pending?.request === playerState.requestId && isSeekable(player)) player.currentTime = pending.seconds != null ? Math.min(pending.seconds, player.duration) : pending.fraction * player.duration;
        pending = null;
    });
    function sync() {
        syncDock();
        const next = tracksByKey.get(currentTrack()?.key);
        if (active && active !== next) {
            active.row.classList.remove('selected', 'playing');
            active.row.style.removeProperty('--played');
            active.play.innerHTML = icon('play');
            active.play.setAttribute('aria-label', 'Reproducir ' + active.track.name);
            if (active.slider) {
                active.slider.value = 0;
                active.elapsed.textContent = '0:00';
                active.slider.removeAttribute('aria-valuetext');
            }
        }
        active = next;
        updateTvPlay();
        if (!active) { progress(); return; }
        active.row.classList.add('selected');
        active.row.classList.toggle('playing', playerState.isPlaying);
        active.play.innerHTML = icon(playerState.isPlaying ? 'pause' : 'play');
        active.play.setAttribute('aria-label', (playerState.isPlaying ? 'Pausar ' : 'Reproducir ') + active.track.name);
        progress();
    }
    // Sample the saved audio envelope at the actual display width. Mixing the
    // mean with the peak keeps accents distinct on heavily limited recordings.
    function waveformPath(peaks, width) {
        const count = Math.min(peaks.length, Math.max(1, Math.floor(width / (width < 480 ? 2.5 : 3))));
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
            const height = Math.max(2, Math.round(70 * Math.min(1, value / ceiling) ** 1.32));
            return 'M' + (3 * i) + ' 72v-' + height + 'h2v' + height + 'z';
        }).join('');
        // A shorter, translucent mirror shares the exact same bar positions.
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + count * 3 + ' 100" preserveAspectRatio="none">'
            + '<path id="bars" d="' + path + '"/><use href="#bars" opacity=".44" transform="translate(0 100) scale(1 -.36)"/></svg>';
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
    const setDate = track => Date.parse(track.date || track.uploaded);
    // Energy is curated in the existing tag editor, never guessed from BPM or titles.
    const energyLabels = ['CHILL', 'AFTER CHILL', 'SOFT', 'WARM UP', 'MAIN', 'AFTER HARD', 'PEAK TIME'];
    function energyIndex(track) {
        const tags = track.tags || [];
        for (const tag of window.NCCSets.categories.includes(tags[0]) ? tags.slice(1) : tags) {
            const label = tag.toUpperCase().replace(/[\[\]\s_-]/g,'');
            const index = energyLabels.findIndex(text => text.replaceAll(' ', '') === label);
            if (index >= 0) return index;
        }
        return energyLabels.length;
    }
    function updateEnergyOption(items) {
        const enabled = root.dataset.layout === 'nns' && items.some(({track}) => energyIndex(track) < energyLabels.length);
        if (enabled && !energyOption.parentElement) order.add(energyOption, 1);
        if (!enabled && energyOption.parentElement) {
            if (order.value === 'energy') order.value = 'recent';
            energyOption.remove();
        }
    }
    const englishDates = new Intl.DateTimeFormat('en-US', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
    // NNS 2 uses the shared audio element. Store only local listening positions.
    const positionKey = track => 'ncc-position:' + (track.id || track.key) + ':' + (track.audioRevision || '');
    function resumePosition(track) {
        try {
            const seconds = Number(localStorage.getItem(positionKey(track)));
            return seconds >= 15 && Number.isFinite(seconds) && (!track.duration || seconds < track.duration - 10) ? seconds : 0;
        } catch { return 0; }
    }
    let savedPosition = '';
    function rememberPosition(force = false) {
        const track = currentTrack();
        if (root.dataset.edition !== 'nns2' || !track || playerState.radio || !isSeekable(player)) return;
        const second = Math.floor(player.currentTime);
        if (!second && !player.ended) return;
        const key = positionKey(track);
        const mark = key + '/' + Math.floor(second / 5);
        if (!force && mark === savedPosition) return;
        savedPosition = mark;
        try {
            if (player.ended || second > player.duration - 10 || second < 15) localStorage.removeItem(key);
            else localStorage.setItem(key, String(second));
        } catch { /* Storage is optional. */ }
    }
    player.addEventListener('timeupdate', () => { if (!player.paused) rememberPosition(); });
    for (const event of ['pause','ended']) player.addEventListener(event, () => rememberPosition(true));
    window.addEventListener('pagehide', () => rememberPosition(true));
    function editionControls({track, playlist, index}, row, credit, actions, category) {
        const label = node('b','v2-label',category);
        label.dataset.genre = category;
        credit.replaceChildren(label);
        const seconds = resumePosition(track);
        if (seconds && !(track.key === currentTrack()?.key && player.currentTime > 0)) {
            const resume = node('button','v2-resume');
            resume.type = 'button';
            resume.append(node('span','','Retomar'), ' ' + formatTime(seconds));
            resume.onclick = () => {
                if (track.key !== currentTrack()?.key && !selectTrack(playlist.id,index)) return;
                if (isSeekable(player)) player.currentTime = Math.min(seconds,player.duration - 1);
                else pending = { request:playerState.requestId, seconds };
                startPlayback();
                resume.remove();
            };
            credit.append(resume);
        }
        function action(title, path) {
            const button = node('button','v2-action');
            button.type = 'button';
            button.title = title;
            button.setAttribute('aria-label',title);
            button.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>';
            actions.append(button);
            return button;
        }
        if (track.slug && track.url && window.NCCInstagram) {
            const clip = action('Compartir fragmento','<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l13 13M8 16 21 3"/>');
            clip.onclick = () => {
                const offset = currentTrack()?.key === track.key ? player.currentTime : 0;
                window.NCCSets.share(track,{ format:'story', seconds:20, start:Math.floor(offset || 0), ink:category === 'INDUSTRIAL' ? 'mustard' : 'ncc' });
            };
        }
        const related = playlist.tracks.filter(item => item.key !== track.key && item.available !== false &&
            item.published !== false && window.NCCSets.categoryForSet(item) === category);
        if (!related.length) return;
        const energy = energyIndex(track);
        if (energy < energyLabels.length) {
            const distance = item => energyIndex(item) === energyLabels.length ? Infinity : Math.abs(energyIndex(item) - energy);
            related.sort((a,b) => distance(a) - distance(b));
        }
        const toggle = action('Sets similares','<path d="M3 9v6M7 5v14M11 8v8M15 3v18M19 7v10M23 10v4"/>');
        const panel = node('div','v2-related');
        panel.hidden = true;
        toggle.setAttribute('aria-expanded','false');
        toggle.onclick = () => {
            panel.hidden = !panel.hidden;
            toggle.setAttribute('aria-expanded',String(!panel.hidden));
        };
        panel.append(node('span','','Sets similares'));
        for (const item of related.slice(0,3)) {
            const play = node('button','',item.name);
            play.type = 'button';
            play.insertAdjacentHTML('afterbegin',icon('play'));
            play.onclick = () => playTrack(playlist.id, playlist.tracks.indexOf(item));
            panel.append(play);
        }
        row.append(panel);
    }
    function entry({track, index, playlist}, grid) {
        const row = node('article', 'skin-entry');
        const open = () => window.NCCSets.open(track);
        const art = node('button', 'skin-art');
        art.type = 'button';
        const image = node('img', '');
        image.loading = 'lazy'; image.alt = ''; image.src = track.animationPosterUrl || track.cover;
        art.append(image);
        // Keep the same artwork when the listener searches, reorders or filters.
        if (!track.animationPosterUrl) {
            row.dataset.tone = String(index % 5);
            if (grid) {
                const print = node('span', 'skin-print', track.name);
                print.classList.toggle('long', track.name.length > 23);
                art.append(node('span', 'skin-byline', 'CARDÚ'), print);
            }
        }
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
        art.onclick = () => window.NCCSets.expand(art, track);
        art.setAttribute('aria-label', 'Abrir reproductor de ' + track.name);
        const stamp = setDate(track);
        const credit = node('span', 'skin-credit');
        credit.append(node('span', '', 'CARDÚ'));
        if (root.dataset.layout === 'nns') {
            const label = energyLabels[energyIndex(track)];
            if (label) credit.append(node('b', 'nns-energy', '[' + label + ']'));
        }
        if (Number.isFinite(stamp)) {
            const date = node('time', '', (grid ? dates : englishDates).format(stamp));
            date.dateTime = new Date(stamp).toISOString();
            credit.append(date);
        }
        const duration = node('span', 'skin-duration', formatTrackDuration(track.duration));
        duration.dataset.playlistId = playlist.id; duration.dataset.trackDuration = index;
        const actions = createTrackActions(track);
        const list = node('button','skin-list',grid ? 'Tracklist' : 'View tracklist');
        list.type = 'button'; list.onclick = open;
        if (grid && track.tracklist?.length) list.append(node('span', '', track.tracklist.length));
        actions.append(list);
        const wave = grid ? null : seekBar(track, index, duration);
        row.append(art, play, title, credit, wave ? wave.bar : duration, actions);
        const category = window.NCCSets.categoryForSet(track);
        if (root.dataset.edition === 'nns2') editionControls({track,playlist,index},row,credit,actions,category);
        const keywords = normalize([track.name, category, ...(track.tags || []), ...(track.tracklist || [])].join(' '));
        tracksByKey.set(track.key, { track, row, play, keywords, category, slider:wave?.slider, elapsed:wave?.elapsed });
        return row;
    }
    // Keep the transport, Media Session and the visible queue in the same order.
    function sortSets(items) {
        if (order.value === 'title') {
            return items.sort((a, b) => a.track.name.localeCompare(b.track.name, 'es', { numeric:true }));
        }
        const direction = order.value === 'oldest' ? 1 : -1;
        return items.sort((a, b) => {
            if (order.value === 'energy') {
                const difference = energyIndex(a.track) - energyIndex(b.track);
                if (difference) return difference;
            }
            if (root.dataset.layout === 'nns') {
                return direction * (latestSetDate(a.track) - latestSetDate(b.track));
            }
            const left = setDate(a.track), right = setDate(b.track);
            if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
            if (!Number.isFinite(right)) return -1;
            return direction * (left - right);
        });
    }
    let shuffled = null;
    function playbackQueue() {
        if (root.dataset.skin === 'original' || playerState.radio) return;
        const playlist = getPlaylistById(playerState.activePlaylistId);
        if (!playlist?.tracks.length) return;
        if (shuffled?.tracks === playlist.tracks) return shuffled.items;
        shuffled = null;
        return sortSets(playlist.tracks.map((track, index) => ({ track, index, playlistId:playlist.id })));
    }
    const symbols = {
        shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3.5m4-5C16 7 17 6 19 6h2m-3-3 3 3-3 3',
        repeat:'M17 2l3 3-3 3M20 5H8a5 5 0 0 0-5 5v3m4 9-3-3 3-3M4 19h12a5 5 0 0 0 5-5v-3',
        queue:'M3 5h18M3 11h18M3 17h9M16 14l5 3.5-5 3.5z',
        close:'M5 5l14 14M19 5 5 19'
    };
    function dockButton(name, label, action) {
        const button = node('button', 'dock-button dock-' + name);
        button.type = 'button';
        button.title = label;
        button.setAttribute('aria-label', label);
        button.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + symbols[name] + '"/></svg>';
        button.addEventListener('click', action);
        return button;
    }
    function toggleShuffle() {
        const items = playbackQueue();
        if (shuffled) shuffled = null;
        else if (items?.length > 1) {
            const current = items.findIndex(item => item.index === playerState.currentTrackIndex);
            if (current < 0) return;
            [items[0], items[current]] = [items[current], items[0]];
            for (let i = items.length - 1; i > 1; i--) {
                const j = 1 + Math.floor(Math.random() * i);
                [items[i], items[j]] = [items[j], items[i]];
            }
            shuffled = { tracks:getPlaylistById(playerState.activePlaylistId).tracks, items };
        }
        syncDock();
    }
    const modeButtons = () => [
        dockButton('shuffle', 'Reproducción aleatoria', toggleShuffle),
        dockButton('repeat', 'Repetir set', () => { player.loop = !player.loop; syncDock(); })
    ];
    const dockModes = modeButtons(), panelModes = modeButtons();
    const queuePanel = node('section', 'dock-up-next');
    queuePanel.id = 'dock-up-next';
    queuePanel.hidden = true;
    queuePanel.setAttribute('aria-label', 'Cola de reproducción');
    const queueHeader = node('div','dock-queue-head');
    const queueList = node('div','dock-queue-list');
    const queueToggle = dockButton('queue', 'Cola de reproducción', () => {
        if (!queuePanel.hidden) return closeQueue();
        queuePanel.hidden = false;
        queueToggle.setAttribute('aria-expanded', 'true');
        syncDock();
        queueList.scrollTop = 0;
        queueClose.focus({preventScroll:true});
    });
    queueToggle.setAttribute('aria-controls', queuePanel.id);
    queueToggle.setAttribute('aria-expanded','false');
    function closeQueue() {
        queuePanel.hidden = true;
        queueToggle.setAttribute('aria-expanded','false');
    }
    function dismissQueue() { closeQueue(); queueToggle.focus({preventScroll:true}); }
    const queueClose = dockButton('close', 'Cerrar cola', dismissQueue);
    queueHeader.append(node('strong','','Cola de reproducción'), ...panelModes, queueClose);
    queuePanel.append(queueHeader, queueList);
    document.querySelector('.transport-buttons').append(...dockModes);
    const artistLink = node('a', 'sc-artist-link');
    artistLink.href = header.querySelector('a[aria-label="SoundCloud"]').href;
    artistLink.target = '_blank';
    artistLink.rel = 'noopener noreferrer';
    artistLink.title = 'View CARDÚ on SoundCloud';
    artistLink.setAttribute('aria-label', artistLink.title);
    artistLink.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="10" cy="7" r="4.3"/><path d="M2 20v-2c0-3.5 4.1-5.4 8-5.4s8 1.9 8 5.4v2zM18 6h2v3h3v2h-3v3h-2v-3h-3V9h3z"/></svg>';
    document.querySelector('.player-preferences').append(queueToggle, artistLink);
    const dock = document.querySelector('.player-dock');
    dock.append(queuePanel);
    queuePanel.addEventListener('click', event => event.stopPropagation());
    document.addEventListener('pointerdown', event => {
        if (!queuePanel.hidden && !dock.contains(event.target)) closeQueue();
    });
    document.addEventListener('keydown', event => {
        if (!queuePanel.hidden && event.key === 'Escape') dismissQueue();
    });
    function syncDock() {
        if (root.dataset.skin === 'original') return;
        const items = playbackQueue();
        queueToggle.disabled = !items;
        for (const [shuffle, repeat] of [dockModes, panelModes]) {
            shuffle.disabled = !items || items.length < 2;
            shuffle.setAttribute('aria-pressed', String(Boolean(shuffled)));
            repeat.disabled = !items;
            repeat.setAttribute('aria-pressed', String(player.loop));
        }
        if (!items) return closeQueue();
        if (queuePanel.hidden) return;
        const pos = items.findIndex(item => item.index === playerState.currentTrackIndex);
        const rows = items.slice(pos).concat(items.slice(0, pos)).map(({track, playlistId, index}, i) => {
            const row = node('button','dock-queue-row');
            row.type = 'button';
            const playing = !i && playerState.isPlaying;
            if (!i) row.setAttribute('aria-current', 'true');
            const art = node('span','queue-art');
            const cover = node('img','');
            cover.src = track.animationPosterUrl || track.cover;
            cover.alt = '';
            cover.loading = 'lazy';
            art.innerHTML = icon(playing ? 'pause' : 'play');
            art.append(cover);
            const credit = node('span','queue-credit');
            credit.append(node('small','','CARDÚ'),node('span','',track.name));
            row.append(art,credit,node('small','',formatTrackDuration(track.duration)));
            row.setAttribute('aria-label', (playing ? 'Pausar ' : 'Reproducir ') + track.name);
            row.addEventListener('click', () => {
                dismissQueue();
                if (i) playTrack(playlistId, index);
                else togglePlay();
            });
            return row;
        });
        queueList.replaceChildren(...rows);
    }
    apply(new URLSearchParams(location.search).get('view') === 'nns2' ? 'nns2' : initial);
    window.NCCSkins = {
        refreshComments: () => refreshComments?.(),
        sync,
        waveformPath,
        playbackQueue,
        render(container, items) {
            if (root.dataset.skin === 'original' || playerState.filter === 'radio') return false;
            const grid = root.dataset.skin === 'youtube';
            if (root.dataset.skin === 'soundcloud') updateProfile();
            updateEnergyOption(items);
            const ordered = sortSets([...items]);
            const feed = node('div', grid ? 'skin-grid' : 'skin-feed');
            waveObserver.disconnect();
            tracksByKey.clear(); active = null;
            for (const item of ordered) feed.append(entry(item, grid));
            container.append(feed, empty);
            filter();
            sync();
            return true;
        }
    };
})();
