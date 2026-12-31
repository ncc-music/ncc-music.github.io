// Public catalogue layouts share the same player, actions, preferences and set links.
(() => {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const key = 'ncc-skin-v1';
    const themes = { nns: 'PRO', original: 'Original' };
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
        const option = node('button', 'skin-choice');
        option.setAttribute('aria-label', label);
        option.title = label;
        const glyph = value === 'nns'
            ? '<path d="M2 12h1m2-4v8m3-12v16m4-13v10m4-14v18m3-13v8m3-5v2"/>'
            : '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>';
        option.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">' + glyph + '</svg>';
        option.type = 'button';
        option.dataset.layout = value;
        option.addEventListener('click', () => {
            control.open = false;
            if (value === root.dataset.layout) return trigger.focus({ preventScroll:true });
            apply(value);
            trigger.focus({ preventScroll:true });
            try { localStorage.setItem(key, value); } catch { /* Session only. */ }
            renderCatalogue();
        });
        choices.append(option);
    }
    const paletteKey = 'ncc-pro-palette';
    const palettes = [['green','Verde NCC'],['navy','Azul marino'],['graphite','Negro'],['violet','Violeta'],['rose','Rosa claro']];
    let palette = 'green';
    try {
        const saved = localStorage.getItem(paletteKey);
        if (palettes.some(([id]) => id === saved)) palette = saved;
    } catch { /* Session only. */ }
    for (const [id,label] of palettes) {
        const swatch = node('button', 'skin-palette');
        swatch.setAttribute('aria-label', label);
        swatch.type = 'button';
        swatch.dataset.color = id;
        swatch.addEventListener('click', () => {
            palette = id;
            syncPalette();
            try { localStorage.setItem(paletteKey, id); } catch { /* Session only. */ }
            control.open = false;
            trigger.focus({preventScroll:true});
        });
        choices.append(swatch);
    }
    function syncPalette() {
        const nns = root.dataset.layout === 'nns';
        if (nns) root.dataset.palette = palette;
        else delete root.dataset.palette;
        for (const button of choices.querySelectorAll('.skin-palette')) {
            button.hidden = !nns;
            button.setAttribute('aria-pressed', String(button.dataset.color === palette));
        }
    }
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
        if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        control.open = true;
        const options = Array.from(choices.children).filter(button => !button.hidden);
        const index = options.indexOf(document.activeElement);
        const next = index < 0 ? options.find(button => button.getAttribute('aria-pressed') === 'true')
            : options[(index + (['ArrowDown','ArrowRight'].includes(event.key) ? 1 : -1) + options.length) % options.length];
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
    function updateProfile() {
        updateComments?.();
        const playlist = getPlaylistById(playerState.filter);
        const tracks = (playlist?.tracks || []).filter(t => t.available !== false && t.published !== false);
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
    const credit = node('img', 'nns-credit');
    credit.src = '/assets/banner/mixed-by-cardu.png';
    credit.alt = 'Mixed by CARDÚ';
    const creditLight = node('img', 'nns-credit nns-credit-light');
    creditLight.src = '/assets/banner/mixed-by-cardu-light.png';
    creditLight.alt = 'Mixed by CARDÚ';
    mixMark.append(credit, creditLight);
    const bannerSkull = node('img', 'nns-banner-skull');
    bannerSkull.src = '/assets/banner/metal-skull-gray.png';
    bannerSkull.alt = '';
    bannerSkull.setAttribute('aria-hidden', 'true');
    profile.append(avatar, info, tagline, mixMark, bannerSkull);
    section.prepend(profile);
    const settings = node('div', 'nns-settings');
    const manifestoLink = header.querySelector('.rabbit-link');
    const desktopControls = window.matchMedia('(min-width: 961px)');
    const home = header.querySelector('.ncc-home');
    const nav = header.querySelector('.main-nav');
    const socialLinks = header.querySelector('.social-links');
    const matrixAdmin = $('matrix-admin');
    const installApp = $('install-app');
    const toolbarActions = node('div', 'nns-toolbar-actions');
    function syncDesktopControls(layout = root.dataset.layout) {
        const desktop = layout === 'nns' && desktopControls.matches;
        const inCatalogue = desktop && !section.hidden && !$('collection-filters').hidden;
        const language = document.querySelector('.site-language');
        header.classList.toggle('nns-desktop-controls',desktop);
        if (desktop && home.parentElement !== nav) nav.prepend(home);
        if (!desktop && home.parentElement !== header) nav.before(home);
        if (matrixAdmin && desktop && matrixAdmin.parentElement !== nav) nav.append(matrixAdmin);
        if (matrixAdmin && !desktop && matrixAdmin.parentElement !== socialLinks) {
            socialLinks.querySelector('.social-btn').before(matrixAdmin);
        }
        if (inCatalogue) {
            if (searchToggle.parentElement !== toolbarActions) {
                searchToggle.before(toolbarActions);
                toolbarActions.append(searchToggle);
            }
            if (control.parentElement !== toolbarActions) {
                control.open = false;
                toolbarActions.append(control);
            }
            for (const item of [installApp,language].filter(Boolean)) {
                if (item.parentElement !== toolbarActions) toolbarActions.append(item);
            }
        } else {
            if (searchToggle.parentElement === toolbarActions) toolbarActions.before(searchToggle);
            if (layout === 'nns') {
                for (const item of [installApp,language,control].filter(Boolean)) {
                    if (item.parentElement !== settings) {
                        if (item === control) control.open = false;
                        settings.append(item);
                    }
                }
            }
            toolbarActions.remove();
        }
    }
    function placeHeader(layout) {
        // Move the live controls so their language and event handlers survive skin changes.
        const language = document.querySelector('.site-language');
        const controls = [installApp, language, control].filter(Boolean);
        if (layout === 'nns') {
            header.prepend(profile);
            socialLinks.before(settings);
            settings.append(...controls);
        } else {
            section.prepend(profile);
            manifestoLink.before(...controls);
            settings.remove();
        }
        syncDesktopControls(layout);
    }
    let sidebar, refreshComments, updateComments;
    // NCC profile totals are independent of the dated external SoundCloud activity.
    function buildSoundCloudSidebar() {
        const base = 'https://soundcloud.com';
        const account = '/nicolascardu';
        const profileData = {
            likes:137,
            favorites:[
                ['Artaphine', 'SDB - Symphony [Artaphine Premiere]', '/artaphine/sdb-symphony-artaphine-premiere', 'artworks-000476637303-whyxgf', '287K plays'],
                ['Wick', 'V+1032D Wick - Bite Force', '/wild369wick/sets/wick-bite-force', 'artworks-SHiayFjR6Xm2kgPJ-4VF8jg', 'EP · 2026'],
                ['CVNSUMED', 'Methodical Ruler', '/cvnsumed/methodical-ruler', 'artworks-61OpYboTZ1NlNCnS-m6eEVg', '34.9K plays']
            ],
            reposts:[
                ['KHIDI', 'KHIDI Podcast 210: Ancient Methods', '/khidi/khidi-podcast-210-ancient', 'artworks-xQyzc3gWsyJHRiUh-Cw6rog'],
                ['Intercell', 'Perc & Ansome hybrid live at Intercell Industrial Night 2026 | Full Set', '/intercell/perc-ansome-hybrid-live-at-intercell-industrial-night-2026', 'artworks-plff3umu0IFiD7j0-0DN0IQ'],
                ['Scalameriya', 'Scalameriya — Jiuskin-Mix (August 2026)', '/scalameriya/scalameriya-jiuskin-mix', 'artworks-yscTLti8cclwwMgR-3jdmCA']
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
        const details = node('div','sc-activity');
        details.id = 'sc-activity';
        const cloudMark = '<svg fill="currentColor" aria-hidden="true" class="sc-cloud-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M23.999 14.165c-.052 1.796-1.612 3.169-3.4 3.169h-8.18a.68.68 0 0 1-.675-.683V7.862a.747.747 0 0 1 .452-.724s.75-.513 2.333-.513a5.364 5.364 0 0 1 2.763.755 5.433 5.433 0 0 1 2.57 3.54c.282-.08.574-.121.868-.12.884 0 1.73.358 2.347.992s.948 1.49.922 2.373ZM10.721 8.421c.247 2.98.427 5.697 0 8.672a.264.264 0 0 1-.53 0c-.395-2.946-.22-5.718 0-8.672a.264.264 0 0 1 .53 0ZM9.072 9.448c.285 2.659.37 4.986-.006 7.655a.277.277 0 0 1-.55 0c-.331-2.63-.256-5.02 0-7.655a.277.277 0 0 1 .556 0Zm-1.663-.257c.27 2.726.39 5.171 0 7.904a.266.266 0 0 1-.532 0c-.38-2.69-.257-5.21 0-7.904a.266.266 0 0 1 .532 0Zm-1.647.77a26.108 26.108 0 0 1-.008 7.147.272.272 0 0 1-.542 0 27.955 27.955 0 0 1 0-7.147.275.275 0 0 1 .55 0Zm-1.67 1.769c.421 1.865.228 3.5-.029 5.388a.257.257 0 0 1-.514 0c-.21-1.858-.398-3.549 0-5.389a.272.272 0 0 1 .543 0Zm-1.655-.273c.388 1.897.26 3.508-.01 5.412-.026.28-.514.283-.54 0-.244-1.878-.347-3.54-.01-5.412a.283.283 0 0 1 .56 0Zm-1.668.911c.4 1.268.257 2.292-.026 3.572a.257.257 0 0 1-.514 0c-.241-1.262-.354-2.312-.023-3.572a.283.283 0 0 1 .563 0Z"/></svg>';
        const toggle = node('button','sc-more');
        toggle.type = 'button';
        toggle.innerHTML = cloudMark;
        toggle.setAttribute('aria-label','Profile');
        toggle.title = 'SoundCloud';
        aside.id = 'sc-profile-panel';
        toggle.setAttribute('aria-controls', aside.id);
        toggle.setAttribute('aria-expanded','false');
        toggle.onclick = () => {
            const open = toggle.getAttribute('aria-expanded') !== 'true';
            toggle.setAttribute('aria-expanded',String(open));
            aside.classList.toggle('is-open',open);
        };
        categoryBar.before(toggle);
        const follow = link(account,'','sc-follow');
        follow.innerHTML = cloudMark;
        const followCopy = node('div','sc-follow-copy');
        followCopy.append(node('strong','','Follow Nicolás Cardú'), node('span','','on SoundCloud'));
        follow.append(followCopy);
        follow.title = 'Open CARDÚ’s SoundCloud profile';
        const booking = node('div','sc-booking');
        const bookingLink = document.querySelector('.about-section .booking-link').cloneNode(true);
        bookingLink.className = 'booking-link sc-booking-link';
        booking.append(bookingLink);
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
        const contact = node('div','sc-contact');
        const profileSkull = node('video','sc-sidebar-skull');
        profileSkull.muted = profileSkull.defaultMuted = true;
        profileSkull.loop = true;
        profileSkull.playsInline = true;
        profileSkull.preload = 'none';
        profileSkull.poster = 'assets/banner/metal-skull-gray.png';
        profileSkull.setAttribute('aria-hidden','true');
        profileSkull.setAttribute('disablepictureinpicture','');
        profileSkull.setAttribute('playsinline','');
        contact.append(booking,profileSkull,socials);
        // Reuse the existing default skull only while the desktop profile is in view.
        const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
        let skullVisible = false;
        function syncProfileSkull() {
            const enabled = desktopControls.matches && root.dataset.layout === 'nns' &&
                !reduceMotion.matches && !document.hidden && skullVisible;
            if (enabled) {
                if (!profileSkull.hasAttribute('src')) profileSkull.src = 'assets/skull-pieces.mp4';
                if (profileSkull.paused) profileSkull.play().catch(() => {});
            } else {
                profileSkull.pause();
                if ((!desktopControls.matches || reduceMotion.matches || root.dataset.layout !== 'nns') &&
                    profileSkull.hasAttribute('src')) {
                    profileSkull.removeAttribute('src');
                    profileSkull.load();
                }
            }
        }
        if ('IntersectionObserver' in window) {
            const skullObserver = new IntersectionObserver(([entry]) => {
                skullVisible = entry.isIntersecting;
                syncProfileSkull();
            }, {threshold:0.1});
            skullObserver.observe(profileSkull);
        } else {
            skullVisible = true;
            syncProfileSkull();
        }
        for (const query of [desktopControls,reduceMotion]) {
            if (query.addEventListener) query.addEventListener('change',syncProfileSkull);
            else query.addListener(syncProfileSkull);
        }
        document.addEventListener('visibilitychange',syncProfileSkull);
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
        const likes = group(profileData.likes + ' likes','likes');
        for (const [artist,title,path,art,meta] of profileData.favorites) {
            const item = link(path,null,'sc-item');
            const copy = node('span','');
            copy.append(node('span','',artist),node('b','',title),node('small','',meta));
            item.title = title;
            item.append(thumbnail(art),copy);
            likes.append(item);
        }
        const reposts = group('SoundCloud reposts','reposts');
        for (const [artist,title,path,art] of profileData.reposts) {
            const item = link(path,null,'sc-item sc-repost');
            const copy = node('span','');
            copy.append(node('span','',artist),node('b','',title));
            item.title = title;
            item.append(thumbnail(art),copy);
            reposts.append(item);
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
                    window.NCCSets.expand(event.currentTarget, track);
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
        aside.append(contact, follow, albumPanel.section, details);
        return aside;
    }


    const countValue = $('playlist-count');
    const countHost = countValue.parentElement;
    const countLabel = countValue.nextSibling;
    const catalogueViewKey = 'ncc-catalogue-view-v1';
    let compactList = false;
    try { compactList = localStorage.getItem(catalogueViewKey) === 'list'; } catch { /* Session only. */ }
    const countCopy = node('span','nns-count-copy');
    const viewSwitch = node('div','nns-view-switch');
    viewSwitch.setAttribute('role','group');
    viewSwitch.setAttribute('aria-label','Vistas de sets');
    const views = [
        ['wave','Vista de ondas','<path d="M3 10v4m3-7v10m3-13v16m3-12v8m3-14v20m3-15v10m3-7v4"/>'],
        ['list','Vista de lista','<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>']
    ];
    function updateViewSwitch() {
        for (const button of viewSwitch.children) {
            button.setAttribute('aria-pressed',String(button.dataset.view === (compactList ? 'list' : 'wave')));
        }
    }
    for (const [id,label,glyph] of views) {
        const button = node('button','nns-view-choice');
        button.type = 'button'; button.dataset.view = id; button.title = label;
        button.setAttribute('aria-label',label);
        button.setAttribute('aria-controls','playlist');
        button.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">' + glyph + '</svg>';
        button.addEventListener('click',() => {
            const next = id === 'list';
            if (compactList === next) return;
            compactList = next;
            updateViewSwitch();
            try { localStorage.setItem(catalogueViewKey,id); } catch { /* Session only. */ }
            renderCatalogue();
        });
        viewSwitch.append(button);
    }
    updateViewSwitch();
    countHost.append(countCopy,viewSwitch);
    let previousCount = countValue.textContent;
    new MutationObserver(() => {
        const next = countValue.textContent;
        if (next === previousCount) return;
        previousCount = next;
        if (root.dataset.layout !== 'nns' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        countCopy.animate?.([
            {transform:'scale(.96)', opacity:.7},
            {transform:'scale(1)', opacity:1}
        ], {duration:200, easing:'ease-out'});
    }).observe(countValue, {childList:true, characterData:true, subtree:true});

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
    categoryBar.setAttribute('aria-label', 'Filtrar por mood');
    const primaryMoods = node('div','nns-primary-moods');
    const secondaryMoods = node('div','nns-secondary-moods');
    categoryBar.append(primaryMoods,secondaryMoods);
    const albums = new Map(window.NCCSets.setAlbums.map(album => [album.id, track => window.NCCSets.belongsToAlbum(track,album.id)]));
    function selectAlbum(value) {
        if (playerState.favoritesOnly) favorites.click();
        selectCategory(selectedCategory === value ? '' : value);
    }
    const albumPanel = window.NCCSets.albumCards(selectAlbum, ['RAW CUTS','DJ SETS']);
    let selectedCategory = '';
    const moodNodes = [];
    for (const category of ['RAW CUTS', 'DEEP', '', 'TECHNO', 'FAVS']) {
        const button = node('button','nns-category');
        button.type = 'button'; button.value = category;
        button.setAttribute('aria-controls','playlist');
        button.setAttribute('aria-pressed',String(!category));
        if (category === 'RAW CUTS') button.append(node('span','',"RAW CUT'S"));
        else if (category === 'FAVS') { button.append(node('span','','FAVS')); button.title = 'Selección destacada de CARDÚ'; }
        else if (category) button.append(node('span','',window.NCCSets.categoryLabel(category)));
        else button.append(node('span','','ALL MIXES'));
        button.addEventListener('click', () => {
            if (albums.has(category) || category === 'FAVS') { selectAlbum(category); return; }
            if (category) { selectCategory(selectedCategory === category ? '' : category); return; }
            const resort = order.value !== 'recent';
            order.value = 'recent'; search.value = '';
            selectCategory('');
            if (playerState.favoritesOnly) favorites.click();
            else if (resort) renderCatalogue();
        });
        moodNodes.push({button,category});
        (category === 'TECHNO' || category === 'FAVS' ? secondaryMoods : primaryMoods).append(button);
    }
    function matchesSelection(track, featuredKeys) {
        if (selectedCategory === 'FAVS') return featuredKeys?.has(track.key) || false;
        const inAlbum = albums.get(selectedCategory);
        return inAlbum ? inAlbum(track) : !selectedCategory || window.NCCSets.categoryForSet(track) === selectedCategory;
    }
    function selectCategory(value) {
        if (albums.has(selectedCategory) || albums.has(value) || selectedCategory === 'FAVS' || value === 'FAVS') shuffled = null;
        selectedCategory = value;
        for (const {button,category} of moodNodes) button.setAttribute('aria-pressed',String(value === category));
        filter();
        refreshAlbums();
        syncDock();
    }
    const searchToggle = node('button', 'nns-search-toggle');
    searchToggle.type = 'button';
    searchToggle.setAttribute('aria-label', 'Buscar y filtrar');
    searchToggle.title = 'Buscar y filtrar';
    searchToggle.append(searchBox.querySelector('svg').cloneNode(true));
    const sidebarToggle = node('button', 'nns-sidebar-toggle');
    const sidebarKey = 'ncc-sidebar-collapsed-v1';
    let sidebarCollapsed = false;
    try { sidebarCollapsed = localStorage.getItem(sidebarKey) === 'true'; } catch { /* Session only. */ }
    sidebarToggle.type = 'button';
    sidebarToggle.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>';
    sidebarToggle.setAttribute('aria-controls', 'sc-profile-panel');
    function syncSidebar() {
        section.classList.toggle('nns-sidebar-collapsed', sidebarCollapsed);
        sidebarToggle.setAttribute('aria-expanded', String(!sidebarCollapsed));
        const label = sidebarCollapsed ? 'Mostrar panel lateral' : 'Ocultar panel lateral';
        sidebarToggle.title = label;
        sidebarToggle.setAttribute('aria-label', label);
    }
    sidebarToggle.addEventListener('click', () => {
        sidebarCollapsed = !sidebarCollapsed;
        try { localStorage.setItem(sidebarKey, String(sidebarCollapsed)); } catch { /* Session only. */ }
        syncSidebar();
    });
    syncSidebar();
    const searchPanel = node('div', 'nns-search-panel');
    searchPanel.id = 'catalogue-search';
    searchPanel.append(searchBox, order);
    searchToggle.setAttribute('aria-controls', searchPanel.id);
    favorites.before(categoryBar, searchToggle, sidebarToggle, searchPanel);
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
    countHost.setAttribute('aria-live', 'polite');
    const updateArtist = () => {
        artist.textContent = $('techno-title').textContent;
        genre.textContent = $('techno-title').parentElement.querySelector('.collection-genres').textContent.replace(/[\[\]]/g, '');
    };
    updateArtist();
    new MutationObserver(updateArtist).observe($('techno-title').parentElement, { subtree:true, childList:true });
    const tracksByKey = new Map();
    function refreshAlbums() {
        const tracks = (getPlaylistById(playerState.filter)?.tracks || []).filter(track => track.published !== false && track.available !== false);
        albumPanel.update(tracks, selectedCategory);
    }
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
        root.dataset.layout = layout;
        syncPalette();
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
        categoryBar.hidden = searchToggle.hidden = viewSwitch.hidden = countCopy.hidden = original;
        if (original) countHost.prepend(countValue, countLabel);
        else countCopy.append(countValue, countLabel);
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
                section.append(sidebar);
            }
        }
        for (const button of choices.querySelectorAll('.skin-choice')) {
            button.setAttribute('aria-pressed', String(button.dataset.layout === layout));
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
        stopArtwork(active,true);
        tracksByKey.clear();
        active = null;
        updateTvPlay();
        syncDock();
    }
    let initial;
    try {
        initial = localStorage.getItem(key);
    } catch { /* Private browsing. */ }
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const empty = node('p', 'empty-state', 'No hay sets para esa búsqueda.');
    function filter() {
        if (!empty.isConnected) return;
        const term = normalize(search.value);
        let count = 0;
        const featured = selectedCategory === 'FAVS' ? window.NCCSets.featuredSetKeys(getPlaylistById(playerState.filter)?.tracks || []) : null;
        for (const { row, keywords, track } of tracksByKey.values()) {
            const matches = matchesSelection(track, featured);
            row.hidden = !matches || !keywords.includes(term);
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
        if (pending?.request === playerState.requestId && isSeekable(player)) player.currentTime = pending.fraction * player.duration;
        pending = null;
    });
    function stopArtwork(item, release = false) {
        const animation = item?.animation;
        if (!animation) return;
        animation.pause(); animation.hidden = true;
        if (release && animation.hasAttribute('src')) { animation.removeAttribute('src'); animation.load(); }
    }
    function syncArtwork(item, playing) {
        const animation = item?.animation;
        if (!animation) return;
        if (!playing) { stopArtwork(item); return; }
        if (!animation.hasAttribute('src')) animation.src = 'assets/skull-pieces.mp4';
        if (!animation.paused && animation.readyState >= 2) { animation.hidden = false; return; }
        if (animation.dataset.starting) return;
        animation.dataset.starting = '1';
        animation.play().then(() => {
            if (active === item && playerState.isPlaying && animation.isConnected && !animation.paused) animation.hidden = false;
            else stopArtwork(item,true);
        }).catch(() => { animation.hidden = true; }).finally(() => { delete animation.dataset.starting; });
    }
    function sync() {
        syncDock();
        const next = tracksByKey.get(currentTrack()?.key);
        if (active && active !== next) {
            stopArtwork(active,true);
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
        syncArtwork(active,playerState.isPlaying);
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
        slider.addEventListener('pointerdown', () => bar.classList.add('pointer-seek'));
        slider.addEventListener('keydown', () => bar.classList.remove('pointer-seek'));
        slider.addEventListener('blur', () => bar.classList.remove('pointer-seek'));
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
    const setDate = track => Date.parse(track.date) || Date.parse(track.uploaded);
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
    // One floating, selectable notepad for all catalogue tracklist actions.
    let note, noteTitle, noteText, noteAnchor, noteOpenTimer, noteCloseTimer;
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    function closeTracklistPreview() {
        clearTimeout(noteOpenTimer);
        clearTimeout(noteCloseTimer);
        if (noteAnchor) noteAnchor.removeAttribute('aria-describedby');
        noteAnchor = null;
        if (note) note.hidden = true;
    }
    function deferTracklistClose() {
        clearTimeout(noteOpenTimer);
        clearTimeout(noteCloseTimer);
        noteCloseTimer = setTimeout(closeTracklistPreview, 200);
    }
    function buildTracklistPreview() {
        note = node('aside','ncc-tracklist-notepad');
        note.id = 'ncc-tracklist-notepad';
        note.setAttribute('role','tooltip');
        note.hidden = true;
        const heading = node('header','ncc-notepad-heading');
        heading.append(node('span','','TRACKLIST'));
        noteTitle = node('strong','');
        heading.append(noteTitle);
        noteText = node('pre','ncc-notepad-text');
        note.append(heading,noteText);
        note.addEventListener('pointerenter', () => clearTimeout(noteCloseTimer));
        note.addEventListener('pointerleave', deferTracklistClose);
        document.body.append(note);
    }
    function showTracklistPreview(button, track) {
        if (!button.isConnected || !button.getClientRects().length || !finePointer.matches) return;
        if (!note) buildTracklistPreview();
        closeTracklistPreview();
        noteAnchor = button;
        noteTitle.textContent = track.name;
        const lines = Array.isArray(track.tracklist) ? track.tracklist : [];
        noteText.replaceChildren();
        if (lines.length) {
            lines.forEach((line,index) => {
                const row = node('span','ncc-notepad-row');
                const number = node('span','ncc-notepad-number',String(index + 1).padStart(2,'0') + '. ');
                const text = String(line || '').replace(/^\s*\d+[.)\-]?\s+/, '');
                // Only the first trailing parenthetical credit is eligible to move below.
                const suffix = text.match(/(\s+\((?:[^()]|\([^()]*\))*\))+\s*$/);
                const main = suffix ? text.slice(0,suffix.index) : text;
                const parts = main.match(/^(.+?)(\s+[-–—]\s+)(.+)$/);
                row.append(number);
                if (parts) {
                    row.append(node('strong','tracklist-artist',parts[1]),document.createTextNode(parts[2] + parts[3]));
                } else row.append(document.createTextNode(main));
                if (suffix) {
                    const first = suffix[0].match(/^\s+\((?:[^()]|\([^()]*\))*\)/)[0];
                    row.append(node('span','ncc-notepad-extra',first),document.createTextNode(suffix[0].slice(first.length)));
                }
                noteText.append(row);
            });
        } else noteText.textContent = ({
            es:'Todavía no hay un tracklist publicado para este set.',
            ja:'このセットの曲目はまだ公開されていません。',
            de:'Für dieses Set wurde noch keine Tracklist veröffentlicht.'
        })[root.lang] || 'No tracklist has been published for this set yet.';
        note.hidden = false;
        button.setAttribute('aria-describedby',note.id);
        const rect = button.getBoundingClientRect();
        const dock = document.querySelector('.player-dock');
        const dockTop = dock && dock.getClientRects().length ? dock.getBoundingClientRect().top : innerHeight;
        const bottom = Math.min(innerHeight,dockTop > 0 ? dockTop : innerHeight);
        const above = rect.top - 12, below = bottom - rect.bottom - 12;
        const availableWidth = innerWidth - 24;
        const availableHeight = Math.max(80,bottom - 16);
        const rows = [...noteText.querySelectorAll('.ncc-notepad-row')];
        noteText.style.fontSize = '';
        noteText.style.overflowY = 'hidden';
        noteText.classList.remove('ncc-notepad-wrap');
        note.classList.toggle('ncc-notepad-scrolling',rows.length > 18);
        note.style.maxHeight = '';
        note.style.width = Math.min(560, availableWidth) + 'px';
        // Move only the first overflowing parenthesis in the preview; keep all others inline.
        for (const row of noteText.querySelectorAll('.ncc-notepad-row')) {
            const extra = row.querySelector('.ncc-notepad-extra');
            if (row.scrollWidth > row.clientWidth && extra) {
                row.append(extra);
                row.classList.add('ncc-notepad-extra-below');
                break;
            }
        }
        // Keep the panel compact even if the remaining title is exceptionally long.
        const width = Math.min(700, availableWidth, Math.max(note.offsetWidth, noteText.scrollWidth + note.offsetWidth - noteText.clientWidth + 1));
        note.style.width = width + 'px';
        if (noteText.scrollWidth > noteText.clientWidth) {
            const scale = (noteText.clientWidth - 20) / Math.max(1, noteText.scrollWidth - 20);
            noteText.style.fontSize = Math.max(9, Math.floor(100 * scale) / 10) + 'px';
        }
        // exceptionally long titles wrap rather than forcing a horizontal scrollbar.
        if (noteText.scrollWidth > noteText.clientWidth) noteText.classList.add('ncc-notepad-wrap');
        // Up to eighteen tracks fit as one complete notepad, even if it crosses the anchor.
        // Longer lists expose the first eighteen rows and scroll only vertically.
        let wantedHeight = note.offsetHeight;
        if (rows.length > 18) {
            const bodyTop = noteText.getBoundingClientRect().top;
            const visibleRows = rows[17].getBoundingClientRect().bottom - bodyTop;
            wantedHeight = Math.ceil(note.offsetHeight - noteText.offsetHeight + visibleRows + parseFloat(getComputedStyle(noteText).paddingBottom || 0) + 1);
        }
        if (rows.length <= 18 && wantedHeight > availableHeight) {
            noteText.style.fontSize = '9px';
            wantedHeight = note.offsetHeight;
        }
        const needsScroll = rows.length > 18 || wantedHeight > availableHeight;
        note.classList.toggle('ncc-notepad-scrolling',needsScroll);
        noteText.style.overflowY = needsScroll ? 'auto' : 'hidden';
        note.style.maxHeight = Math.min(wantedHeight,availableHeight) + 'px';
        const height = note.offsetHeight;
        const preferredTop = below >= height ? rect.bottom + 5 : above >= height ? rect.top - height - 5 : rect.bottom + 5;
        note.style.left = Math.max(12, Math.min(rect.left,innerWidth - width - 12)) + 'px';
        note.style.top = Math.max(8,Math.min(preferredTop,bottom - height - 8)) + 'px';
        noteText.scrollTop = 0;
        noteText.scrollLeft = 0;
    }
    function bindTracklistPreview(button, track) {
        const schedule = () => {
            if (!finePointer.matches) return;
            clearTimeout(noteOpenTimer);
            clearTimeout(noteCloseTimer);
            if (noteAnchor === button) return;
            closeTracklistPreview();
            noteOpenTimer = setTimeout(() => showTracklistPreview(button,track), 180);
        };
        button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') schedule(); });
        button.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') deferTracklistClose(); });
        button.addEventListener('focus', () => { if (button.matches(':focus-visible')) schedule(); });
        button.addEventListener('blur', deferTracklistClose);
    }
    window.addEventListener('scroll',closeTracklistPreview,{passive:true});
    window.addEventListener('resize',closeTracklistPreview);
    window.addEventListener('hashchange',closeTracklistPreview);
    window.addEventListener('popstate',closeTracklistPreview);
    document.addEventListener('keydown',event => { if (event.key === 'Escape') closeTracklistPreview(); });
    document.addEventListener('pointerdown',event => {
        if (noteAnchor && !note?.contains(event.target) && !noteAnchor.contains(event.target)) closeTracklistPreview();
    });

    function entry({track, index, playlist}, grid, compact = false) {
        const row = node('article', 'skin-entry');
        const expand = event => window.NCCSets.expand(event.currentTarget, track);
        const art = node('button', 'skin-art');
        art.type = 'button';
        const image = node('img', '');
        image.loading = 'lazy'; image.alt = ''; image.src = track.animationPosterUrl || track.cover;
        const animation = node('video','skin-art-animation');
        animation.muted = true; animation.defaultMuted = true; animation.loop = true; animation.playsInline = true;
        animation.preload = 'none'; animation.hidden = true; animation.setAttribute('aria-hidden','true');
        animation.setAttribute('playsinline','');
        art.append(image,animation);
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
        title.type = 'button'; title.onclick = expand;
        if (compact) title.title = track.name;
        const play = node('button', 'skin-play');
        play.type = 'button'; play.innerHTML = icon('play');
        play.setAttribute('aria-label', 'Reproducir ' + track.name);
        play.onclick = () => {
            if (grid) playTrackAndExpand(playlist.id, index, track, play);
            else if (track.key === currentTrack()?.key) togglePlay();
            else playTrack(playlist.id, index);
        };
        art.onclick = expand;
        art.setAttribute('aria-label', 'Abrir reproductor de ' + track.name);
        const stamp = setDate(track);
        const credit = node('span', 'skin-credit');
        credit.append(node('span', '', 'CARDÚ'));
        const bpm = window.NCCSets.bpmDisplayForSet(track);
        if (bpm && root.dataset.layout !== 'nns') credit.append(node('small','set-bpm',bpm));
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
        const list = node('button','skin-list');
        list.type = 'button'; list.onclick = event => { closeTracklistPreview(); expand(event); };
        list.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg>';
        list.setAttribute('aria-label','Tracklist');
        list.title = 'Tracklist';
        list.append(node('span',compact ? 'nns-list-action-label' : 'skin-list-label','Tracklist'));
        const album = window.NCCSets.albumForSet(track);
        if (compact && album) credit.append(node('small','nns-list-album',album.title));
        bindTracklistPreview(list, track);
        actions.append(list);
        if (album && !compact) actions.append(node('span','set-album-label',album.title));
        const wave = grid || compact ? null : seekBar(track, index, duration);
        row.append(art, play, title, credit, wave ? wave.bar : duration, actions);
        const category = window.NCCSets.categoryForSet(track);
        if (root.dataset.layout === 'nns') {
            const meta = node('div','nns-set-meta');
            const plays = actions.querySelector('.set-play-count');
            plays.classList.add('nns-plays');
            if (window.NCCSets.isAdmin()) actions.append(window.NCCSets.editAction(track));
            meta.dataset.level = category;
            meta.append(plays);
            const intensity = window.NCCSets.intensityBadge(track);
            if (intensity) meta.append(intensity);
            const hashtags = window.NCCSets.hashtagsForSet(track);
            if (hashtags.length || bpm) {
                const group = node('span','nns-hashtags nns-hashtags-desktop');
                for (const hashtag of hashtags) group.append(node('span','nns-genre',hashtag));
                if (bpm) group.append(node('small','nns-bpm',bpm));
                meta.append(group);
                if (!compact) {
                    const mobile = group.cloneNode(true);
                    mobile.className = 'nns-hashtags nns-hashtags-mobile';
                    mobile.dataset.level = category;
                    actions.append(mobile);
                }
            }
            row.append(meta);
        }
        const keywords = normalize([track.name, category, window.NCCSets.categoryLabel(category), ...window.NCCSets.subcategoriesForSet(track), window.NCCSets.bpmForSet(track), ...(track.tags || []), ...(track.tracklist || [])].join(' '));
        tracksByKey.set(track.key, { track, row, play, animation, keywords, category, slider:wave?.slider, elapsed:wave?.elapsed });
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
        if (shuffled?.tracks !== playlist.tracks) shuffled = null;
        const items = shuffled ? [...shuffled.items] : sortSets(playlist.tracks.map((track, index) => ({ track, index, playlistId:playlist.id })));
        if (!selectedCategory) return items;
        const featured = selectedCategory === 'FAVS' ? window.NCCSets.featuredSetKeys(playlist.tracks) : null;
        const queue = items.filter(item => matchesSelection(item.track, featured));
        if (!queue.length) return items;
        // Keep the current set playing until the listener advances into the album.
        const index = playerState.currentTrackIndex;
        const track = playlist.tracks[index];
        if (track && !matchesSelection(track, featured)) queue.unshift({track, index, playlistId:playlist.id});
        return queue;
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
    apply(initial);
    const syncPlacement = () => syncDesktopControls();
    if (desktopControls.addEventListener) desktopControls.addEventListener('change', syncPlacement);
    else desktopControls.addListener(syncPlacement);
    const placementObserver = new MutationObserver(syncPlacement);
    placementObserver.observe(section,{attributes:true,attributeFilter:['hidden']});
    placementObserver.observe($('collection-filters'),{attributes:true,attributeFilter:['hidden']});
    window.NCCSkins = {
        refreshComments: () => refreshComments?.(),
        sync,
        waveformPath,
        playbackQueue,
        render(container, items) {
            if (root.dataset.skin === 'original' || playerState.filter === 'radio') return false;
            const grid = root.dataset.skin === 'youtube';
            if (root.dataset.skin === 'soundcloud') updateProfile();
            refreshAlbums();
            updateEnergyOption(items);
            const ordered = sortSets([...items]);
            const compact = !grid && compactList && root.dataset.layout === 'nns';
            const feed = node('div', grid ? 'skin-grid' : compact ? 'skin-feed nns-compact-list' : 'skin-feed');
            closeTracklistPreview();
            waveObserver.disconnect();
            stopArtwork(active,true); tracksByKey.clear(); active = null;
            if (compact) {
                const heading = node('div','nns-list-head');
                heading.setAttribute('aria-hidden','true');
                for (const label of ['Set / artista','Duración','Opciones','Reproducciones / etiquetas']) heading.append(node('span','',label));
                feed.append(heading);
            }
            for (const item of ordered) feed.append(entry(item, grid, compact));
            container.append(feed, empty);
            filter();
            sync();
            return true;
        }
    };
})();
