// Shared set details, administration and social actions; one persistent audio element.
(() => {
    const api = '/api';
    const maxSetVideoMB = 90;
    let admin = false, adminTracks = [], archiveTracks = [], detailTrack = null, editorTrack = null, reordering = false;
    let tracklistQuery = '', nowPlayerOpen = false, nowPlayerTrackKey = '', nowPlayerTrack = null, playerReturnFocus = null;
    let socialLikes = new Set(), pendingLikes = new Set(), commentLikes = new Set(), communityRequest = 0;
    let commentDraftPosition = null, commentDraftTrackKey = '';
    let resetNowPlayerSwipe = () => {};
    const communityCache = new Map();
    let analyticsPlayingTrack = null, analyticsPlaybackId = null;
    try { socialLikes = new Set(JSON.parse(localStorage.getItem('ncc-public-likes-v1') || '[]')); } catch {}
    try { commentLikes = new Set(JSON.parse(localStorage.getItem('ncc-comment-likes-v1') || '[]')); } catch {}
    const el = (tag, className, text) => {
        const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node;
    };
    const commentInitials = value => String(value || 'AnonymousFreak').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'AF';
    const allTracks = () => playerState.playlists.flatMap(p => p.tracks);
    const allKnownTracks = () => admin ? adminTracks : archiveTracks.length ? archiveTracks : allTracks().filter(track => track.playlistId !== 'radio');
    const setURL = track => new URL('/set/' + track.slug, 'https://ncc.ar').href;
    async function request(path, options = {}) {
        const response = await fetch(api + path, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...options.headers }, signal: AbortSignal.timeout(20000) });
        let data; try { data = await response.json(); } catch { throw new Error('El servicio todavía no está disponible.'); }
        if (!response.ok) throw new Error(data.error || 'No pudimos completar la operación.');
        return data;
    }
    // Share the existing session check with the counter and early player events.
    // This local flag only opts out of counting. It never grants access.
    const excludeKey = 'ncc-exclude-admin-traffic';
    let sessionCheck;
    function rememberExclusion() {
        // A single opt-out bit also covers visits to ncc.ar after editing on admin.ncc.ar.
        try {
            if (['admin.ncc.ar', 'ncc.ar', 'www.ncc.ar'].includes(location.hostname)) {
                document.cookie = excludeKey + '=1; Domain=ncc.ar; Path=/; Max-Age=31536000; Secure; SameSite=Lax';
                return;
            }
            localStorage.setItem(excludeKey, '1');
        } catch {}
    }
    function checkSession() {
        return sessionCheck ??= request('/admin/session').then(data => {
            if (data.admin !== true) return false;
            rememberExclusion();
            return true;
        }).catch(() => false);
    }
    async function excludeTraffic() {
        if (admin || globalThis.NCCStudio || globalThis.navigator?.globalPrivacyControl === true || globalThis.navigator?.doNotTrack === '1') return true;
        try { if (document.cookie.split(/;\s*/).includes(excludeKey + '=1')) return true; } catch {}
        try { if (localStorage.getItem(excludeKey) === '1') return true; } catch {}
        return checkSession();
    }
    function recordAnalytics(event, track, detail = '') {
        if (track?.id) sendAnalytics({ event, setId: track.id, detail });
    }
    let interactionCapability;
    async function sendAnalytics(payload) {
        if (usesHostedProxy || globalThis.NCCStudio) return;
        if (await excludeTraffic()) return;
        if (['section_view','listen_minute'].includes(payload.event)) {
            interactionCapability ??= fetch(api + '/analytics', { credentials:'omit', cache:'no-store' })
                .then(res => res.ok ? res.json() : null).then(data => data?.aggregateInteractions === true).catch(() => false);
            if (!await interactionCapability) return;
        }
        fetch(api + '/analytics', {
            method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, mode: clientMode() })
        }).then(async response => {
            if (payload.event === 'play_start' && response?.ok) {
                const result = await response.json();
                if (result.counted) updatePlayCount(payload.setId, result.playCount);
            }
        }).catch(() => {});
    }
    let lastSection = '';
    function trackSection() {
        const hash = location.hash.slice(1);
        if (hash === 'control') return;
        const section = location.pathname.startsWith('/set/') ? 'set'
            : ({tracklists:'tracklists',acerca:'about','tour-dates':'tour',manifesto:'manifesto',radio:'radio'})[hash] || 'sets';
        const page = section === 'set' ? location.pathname : section;
        if (page === lastSection) return;
        lastSection = page;
        sendAnalytics({event:'section_view',detail:section});
    }
    // Count only actual media progress, never seeks, stalls or paused time.
    let listeningKey = null, listeningSeconds = 0, lastPosition = null, lastTick = null;
    function resetListeningSample() { lastPosition = lastTick = null; }
    function sampleListening() {
        const track = currentTrack(), now = performance.now(), position = audio.currentTime;
        if (!track?.id || audio.paused || audio.seeking || audio.readyState < 2) { resetListeningSample(); return; }
        if (listeningKey !== playerState.requestId) {
            listeningKey = playerState.requestId; listeningSeconds = 0; resetListeningSample();
        }
        if (lastPosition !== null) {
            const elapsed = (now - lastTick) / 1000, media = position - lastPosition;
            // A background tab can deliver sparse samples; cap by real elapsed time and reject jumps.
            if (elapsed > 0 && media > 0 && media <= elapsed * Math.max(1, audio.playbackRate) + 1.5) {
                listeningSeconds += Math.min(media, elapsed);
                while (listeningSeconds >= 60) {
                    listeningSeconds -= 60;
                    recordAnalytics('listen_minute', track);
                }
            }
        }
        lastPosition = position; lastTick = now;
    }
    function favoriteChanged(track, saved) {
        recordAnalytics(saved ? 'favorite_add' : 'favorite_remove', track);
    }
    function trackPlayback() {
        // The player changes requestId on selection, never on pause, seek or buffering.
        if (analyticsPlaybackId === playerState.requestId) return;
        analyticsPlayingTrack = currentTrack();
        if (!analyticsPlayingTrack?.id) return;
        analyticsPlaybackId = playerState.requestId;
        recordAnalytics('play_start', analyticsPlayingTrack);
    }
    function trackEnd() {
        // The player's ended handler can already have selected the following set.
        recordAnalytics('play_complete', analyticsPlayingTrack);
        analyticsPlayingTrack = null;
        analyticsPlaybackId = null;
    }
    const manifesto = { id: 'manifesto', likes: null };
    let manifestoLanguage = '', manifestoObserver = null, manifestoLikesRequest = 0;
    const selectedLanguage = () => $('manifesto-es').hidden ? 'en' : 'es';
    function recordManifesto(event, detail = '', source) {
        sendAnalytics({ event: 'manifesto_' + event, detail, language: selectedLanguage(), source });
    }
    function syncManifestoLikes() {
        const liked = socialLikes.has(manifesto.id);
        document.querySelectorAll('[data-like-manifesto]').forEach(button => {
            button.disabled = pendingLikes.has(manifesto.id);
            button.setAttribute('aria-pressed', String(liked));
            const count = manifesto.likes ?? '—';
            button.querySelector('.like-count').textContent = count;
            button.setAttribute('aria-label', (liked ? 'Quitar mi like del manifiesto' : 'Me gusta el manifiesto') + ' · ' + count);
        });
    }
    async function loadManifestoLikes() {
        if (pendingLikes.has(manifesto.id)) return;
        const version = ++manifestoLikesRequest;
        try {
            const data = await request('/manifesto/likes');
            if (version === manifestoLikesRequest) manifesto.likes = data.count;
        } catch { if (version === manifestoLikesRequest) manifesto.likes = null; }
        if (version === manifestoLikesRequest) syncManifestoLikes();
    }
    function updateManifesto(visible, initial = false) {
        if (!visible) {
            manifestoLanguage = '';
            manifestoObserver?.disconnect();
            manifestoObserver = null;
            return;
        }
        const language = selectedLanguage();
        if (language === manifestoLanguage) return;
        const opening = !manifestoLanguage;
        manifestoLanguage = language;
        document.querySelectorAll('[data-share-manifesto] span').forEach(label => {
            label.textContent = language === 'es' ? 'COMPARTIR MANIFIESTO' : 'SHARE MANIFESTO';
        });
        if (!opening) {
            recordManifesto('language');
            return;
        }
        const source = initial ? (typeof visitSource === 'function' ? visitSource() : undefined) : 'internal';
        recordManifesto('view', '', source);
        loadManifestoLikes();
        if (typeof IntersectionObserver !== 'function') return;
        const observer = new IntersectionObserver(entries => {
            if (manifestoObserver !== observer || !entries.some(entry => entry.isIntersecting)) return;
            recordManifesto('end');
            observer.disconnect();
            manifestoObserver = null;
        }, { rootMargin: '0px 0px -110px 0px' });
        manifestoObserver = observer;
        observer.observe(document.querySelector('.manifesto-share-bottom'));
    }
    function action(label, symbol, handler) {
        const button = el('button', 'track-action'); button.type = 'button'; button.setAttribute('aria-label', label); button.title = label;
        button.innerHTML = icon(symbol); button.addEventListener('click', handler); return button;
    }
    function paintPlayCount(node, count) {
        const language = document.documentElement.lang || 'en';
        const label = ({es:'Reproducciones',ja:'再生回数'})[language] || 'Plays';
        const value = Number.isSafeInteger(count) && count >= 0 ? count.toLocaleString(language) : '—';
        node.querySelector('.play-count-number').textContent = value;
        node.title = label + ': ' + value;
        node.setAttribute('aria-label', node.title);
    }
    function playCountBadge(track) {
        const badge = el('span', 'set-play-count');
        badge.dataset.playCount = track?.id || '';
        badge.innerHTML = '<span class="play-count-icon" aria-hidden="true"></span><span class="play-count-number"></span>';
        paintPlayCount(badge, track?.playCount);
        return badge;
    }
    function updatePlayCount(id, count) {
        const tracks = [...allTracks(), ...adminTracks, ...archiveTracks, detailTrack, nowPlayerTrack, editorTrack].filter(track => track?.id === id);
        if (!Number.isSafeInteger(count) || count < 0) {
            const previous = tracks.find(track => Number.isSafeInteger(track.playCount))?.playCount;
            if (!Number.isSafeInteger(previous)) return;
            count = previous + 1;
        }
        for (const track of tracks) track.playCount = count;
        document.querySelectorAll('[data-play-count]').forEach(node => {
            if (node.dataset.playCount === id) paintPlayCount(node, count);
        });
    }
    function editAction(track) {
        const button = el('button', 'track-action admin-edit-action');
        button.type = 'button';
        button.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4"/></svg><span>Editar</span>';
        button.title = 'Editar set';
        button.setAttribute('aria-label', 'Editar ' + track.name);
        button.addEventListener('click', () => { if (admin) editSet(track); });
        return button;
    }
    function likeButton(track) {
        const button = action('Me gusta: ' + track.name, 'heart', () => toggleLike(track));
        button.dataset.likeId = track.id || ''; button.setAttribute('aria-pressed', String(socialLikes.has(track.id)));
        button.disabled = !track.id || pendingLikes.has(track.id);
        const count = el('span', 'like-count', track.likes ?? '—'); button.append(count); return button;
    }
    async function toggleLike(track) {
        if (!track?.id || pendingLikes.has(track.id)) return;
        let visitor;
        try {
            visitor = localStorage.getItem('ncc-like-visitor');
            if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem('ncc-like-visitor', visitor); }
        } catch { showMessage('El navegador no permite guardar tu like.'); return; }
        const isManifesto = track === manifesto;
        if (isManifesto) manifestoLikesRequest++;
        const path = isManifesto ? '/manifesto/likes' : `/sets/${track.id}/likes`;
        const sync = isManifesto ? syncManifestoLikes : syncSocial;
        const liked = !socialLikes.has(track.id); pendingLikes.add(track.id); sync();
        try {
            const result = await request(path, { method: 'PUT', body: JSON.stringify({ visitor, liked, mode: clientMode() }) });
            if (result.liked) socialLikes.add(track.id); else socialLikes.delete(track.id);
            track.likes = result.count;
            if (!isManifesto) {
                for (const item of [...allTracks(), ...archiveTracks, ...adminTracks, detailTrack, nowPlayerTrack]) {
                    if (item?.id === track.id) item.likes = result.count;
                }
            }
            try { localStorage.setItem('ncc-public-likes-v1', JSON.stringify([...socialLikes])); } catch {}
        } catch (error) { showMessage(error.message); }
        finally { pendingLikes.delete(track.id); sync(); }
    }
    function communityVisitor() {
        try {
            let visitor = localStorage.getItem('ncc-community-visitor-v1');
            if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem('ncc-community-visitor-v1', visitor); }
            return visitor;
        } catch { throw new Error('El navegador no permite publicar de forma anónima.'); }
    }
    function commentDate(value) {
        const raw = String(value || '');
        const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z');
        return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    }
    const activeCommunityTrack = () => nowPlayerOpen ? nowPlayerTrack || currentTrack() : detailTrack;
    function setCommunityExpanded(expanded) {
        const toggle = $('community-toggle'), panel = $('community-panel');
        if (!toggle || !panel) return;
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.setAttribute('aria-label', `${expanded ? 'Ocultar' : 'Mostrar'} comentarios`);
        panel.hidden = !expanded;
    }
    function moveCommunity(slot) {
        const shell = $('community-shell');
        if (shell && slot && shell.parentElement !== slot) slot.append(shell);
    }
    function renderCommunity(track, data) {
        const visible = activeCommunityTrack();
        if (!track?.id || visible?.id !== track.id) return;
        window.NCCDetailWaveform?.setComments(data?.comments || []);
        $('expanded-like').dataset.likeId = track.id || '';
        $('community-toggle-count').textContent = data?.comments?.length ?? 0;
        const list = $('comment-list'); list.replaceChildren();
        if (!data) { list.append(el('p', 'empty-state', 'Cargando comentarios…')); return; }
        if (!data.comments?.length) { list.append(el('p', 'empty-state', 'Todavía no hay comentarios. Sé el primer freak.')); return; }
        for (const comment of data.comments) {
            const authorName = comment.author || 'AnonymousFreak';
            const card = el('article', 'comment-card'), avatar = el('span', 'comment-card-avatar', commentInitials(authorName));
            const content = el('div', 'comment-card-content'), header = el('header'), author = el('strong', '', authorName);
            card.dataset.commentId = comment.id || '';
            const time = el('time', '', commentDate(comment.createdAt)); time.dateTime = comment.createdAt || '';
            const meta = el('span', 'comment-meta');
            if (Number.isFinite(comment.positionSeconds)) {
                const audioTime = el('button', 'comment-audio-time', formatTime(comment.positionSeconds)); audioTime.type = 'button';
                audioTime.setAttribute('aria-label', `Ir a ${formatTime(comment.positionSeconds)}`);
                audioTime.addEventListener('click', () => window.NCCDetailWaveform?.seekTo(comment.positionSeconds)); meta.append(audioTime);
            }
            meta.append(time); header.append(author, meta);
            const actions = el('div', 'comment-actions');
            const reply = el('button', 'comment-action', 'Responder'); reply.type = 'button';
            reply.addEventListener('click', () => {
                if (isNns() && Number.isFinite(comment.positionSeconds)) selectCommentPosition(comment.positionSeconds);
                const textarea = $('comment-body'); textarea.value = `@${authorName} `; textarea.dispatchEvent(new Event('input')); textarea.focus();
                $('comment-status').textContent = `Respuesta para ${authorName}.`;
            });
            const likeKey = String(comment.id || `${track.id}:${authorName}:${comment.createdAt || ''}`);
            const like = el('button', 'comment-action comment-like', 'Me gusta'); like.type = 'button';
            like.setAttribute('aria-pressed', String(commentLikes.has(likeKey)));
            like.addEventListener('click', () => {
                if (commentLikes.has(likeKey)) commentLikes.delete(likeKey); else commentLikes.add(likeKey);
                like.setAttribute('aria-pressed', String(commentLikes.has(likeKey)));
                try { localStorage.setItem('ncc-comment-likes-v1', JSON.stringify([...commentLikes])); } catch {}
            });
            actions.append(reply, like); content.append(header, el('p', '', comment.body || ''), actions); card.append(avatar, content); list.append(card);
        }
    }
    async function loadCommunity(track) {
        if (!track?.id) return;
        const requestId = ++communityRequest;
        renderCommunity(track, communityCache.get(track.id) || null);
        try {
            const data = await request(`/sets/${track.id}/community`);
            if (!Array.isArray(data.comments)) throw new Error('Respuesta inválida.');
            if (requestId !== communityRequest) return;
            const normalized = { comments: data.comments.slice(0, 100).map(comment => ({
                ...comment,
                positionSeconds: comment.positionSeconds === null || comment.positionSeconds === undefined ? null : Number(comment.positionSeconds)
            })) };
            communityCache.set(track.id, normalized); renderCommunity(track, normalized);
        } catch (error) {
            if (requestId !== communityRequest) return;
            const list = $('comment-list'); list.replaceChildren(el('p', 'empty-state', error.message || 'Comentarios no disponibles.'));
        }
    }
    function commentPositionSeconds(track = activeCommunityTrack() || currentTrack()) {
        if (Number.isFinite(commentDraftPosition) && commentDraftTrackKey === track?.key) return commentDraftPosition;
        return currentTrack()?.key === track?.key && isSeekable(audio) ? audio.currentTime : 0;
    }
    const isNns = () => document.documentElement.dataset.layout === 'nns';
    function initCommentReactions() {
        const input = $('comment-body');
        const row = el('div', 'nns-reactions');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', 'Agregar emoji al comentario');
        const stamp = el('button', 'nns-comment-time', '0:00');
        stamp.id = 'nns-comment-time';
        stamp.type = 'button';
        stamp.title = 'Usar el momento actual';
        stamp.setAttribute('aria-label', stamp.title);
        stamp.addEventListener('click', () => {
            clearCommentPosition();
            $('comment-status').textContent = '';
            if (input.value) pinTime();
        });
        row.append(stamp);
        function pinTime() {
            const track = activeCommunityTrack();
            if (!track || !isNns() || commentDraftTrackKey === track.key) return;
            commentDraftPosition = commentPositionSeconds(track);
            commentDraftTrackKey = track.key;
            syncCommentPosition();
        }
        for (const emoji of ['🔥','🖤','⛓️','⚙️','💀']) {
            const button = el('button', 'nns-emoji', emoji);
            button.type = 'button';
            button.addEventListener('click', () => {
                const { selectionStart:start, selectionEnd:end } = input;
                if ($('comment-submit').disabled || input.value.length - (end - start) + emoji.length > input.maxLength) return;
                input.setRangeText(emoji, start, end, 'end');
                input.dispatchEvent(new Event('input', {bubbles:true}));
                input.scrollTop = input.scrollHeight;
            });
            row.append(button);
        }
        $('community-toggle').before(row);
        input.addEventListener('input', () => {
            if (!isNns()) return;
            if (input.value) pinTime();
            else {
                clearCommentPosition();
                $('comment-status').textContent = '';
            }
        });
        audio.addEventListener('timeupdate', () => {
            if (isNns() && !nowPlayerOpen && detailTrack && !commentDraftTrackKey) syncCommentPosition();
        });
    }
    function syncCommentPosition() {
        const readout = $('comment-position-current-time'); if (!readout) return;
        const track = activeCommunityTrack() || currentTrack(), seconds = commentPositionSeconds(track);
        readout.textContent = formatTime(seconds);
        const stamp = $('nns-comment-time');
        if (stamp && isNns()) {
            if (stamp.textContent !== readout.textContent) stamp.textContent = readout.textContent;
            stamp.classList.toggle('pinned', commentDraftTrackKey === track?.key);
        }
        $('comment-body').placeholder = `Comentario en: ${formatTime(seconds)}`;
        window.NCCDetailWaveform?.setDraftPosition(commentDraftTrackKey === track?.key ? commentDraftPosition : null);
    }
    function clearCommentPosition() {
        commentDraftPosition = null; commentDraftTrackKey = '';
        window.NCCDetailWaveform?.setDraftPosition(null); syncCommentPosition();
    }
    function selectCommentPosition(seconds) {
        const track = activeCommunityTrack() || currentTrack();
        if (!track || !Number.isFinite(Number(seconds))) return;
        commentDraftPosition = Math.max(0, Number(seconds)); commentDraftTrackKey = track.key;
        syncCommentPosition(); $('comment-body').focus();
        $('comment-status').textContent = `Comentario ubicado en ${formatTime(commentDraftPosition)}.`;
    }
    async function submitComment(event) {
        event.preventDefault();
        const track = activeCommunityTrack() || currentTrack(); if (!track?.id) return;
        setCommunityExpanded(true);
        const chosenName = $('comment-name').value.trim(), name = chosenName || 'AnonymousFreak', body = $('comment-body').value.trim();
        $('comment-name').value = chosenName;
        if (!body) { $('comment-status').textContent = 'Escribí un comentario.'; $('comment-body').focus(); return; }
        let visitor;
        try { visitor = communityVisitor(); } catch (error) { $('comment-status').textContent = error.message; return; }
        const button = $('comment-submit'); button.disabled = true; $('comment-status').textContent = 'Publicando…';
        try {
            const positionSeconds = commentPositionSeconds(track);
            const result = await request(`/sets/${track.id}/comments`, { method: 'POST', body: JSON.stringify({ visitor, author: name, body, positionSeconds }) });
            const data = communityCache.get(track.id) || { fireCount: 0, comments: [] };
            data.comments = [result.comment, ...data.comments].slice(0, 100); communityCache.set(track.id, data);
            $('comment-body').value = ''; $('comment-count').textContent = '0/280';
            try { if (chosenName) localStorage.setItem('ncc-comment-name-v1', chosenName); else localStorage.removeItem('ncc-comment-name-v1'); } catch {}
            $('comment-status').textContent = `Publicado como ${result.comment.author} en ${formatTime(result.comment.positionSeconds || 0)}.`;
            clearCommentPosition(); renderCommunity(track, data);
            window.NCCSkins?.refreshComments?.();
        } catch (error) { $('comment-status').textContent = error.message; }
        finally { button.disabled = false; }
    }
    function syncSocial() {
        const track = currentTrack();
        const playerLike = $('player-like');
        if (playerLike) {
            playerLike.dataset.likeId = track?.id || ''; playerLike.innerHTML = icon('heart') + '<span class="like-count"></span>';
            playerLike.querySelector('span').textContent = track?.likes ?? '—';
            playerLike.title = 'Me gusta'; playerLike.disabled = !track?.id || pendingLikes.has(track.id);
            playerLike.setAttribute('aria-pressed', String(socialLikes.has(track?.id)));
        }
        document.querySelectorAll('[data-like-id]').forEach(button => {
            const item = [...allTracks(), ...archiveTracks, ...adminTracks, detailTrack].filter(Boolean).find(item => item.id === button.dataset.likeId);
            button.disabled = !item?.id || pendingLikes.has(item.id);
            button.setAttribute('aria-pressed', String(socialLikes.has(item?.id)));
            const count = button.querySelector('.like-count'); if (count) count.textContent = item?.likes ?? '—';
        });
        const dockCount = $('player-play-count');
        if (dockCount) {
            dockCount.dataset.playCount = track?.id || '';
            dockCount.hidden = !track?.id;
            paintPlayCount(dockCount, track?.playCount);
        }
        if ($('player-share')) $('player-share').disabled = !track?.slug;
        $('track-name').disabled = !track;
        $('track-name').setAttribute('aria-label', track ? `Abrir reproductor ampliado: ${track.name}` : 'Elegí un set para abrir el reproductor');
        document.querySelectorAll('[data-play-set]').forEach(button => {
            const active = track?.id === button.dataset.playSet && !audio.paused;
            const item = [...allTracks(), ...archiveTracks, ...adminTracks].find(item => item.id === button.dataset.playSet);
            button.setAttribute('aria-label', (active ? 'Pausar ' : 'Reproducir ') + (item?.name || 'set'));
            button.innerHTML = icon(active ? 'pause' : 'play') + `<span>${item?.available === false ? 'Audio no disponible' : active ? 'Pausar' : 'Reproducir'}</span>`;
        });
        syncNowPlayer();
    }
    const originalActions = createTrackActions;
    createTrackActions = track => {
        const actions = originalActions(track);
        actions.querySelector('[data-preference="likes"]').replaceWith(likeButton(track));
        const share = action('Compartir ' + track.name, 'share', () => shareSet(track)); share.disabled = !track.slug;
        share.classList.add('set-share-action');
        share.append(el('span','share-action-label','Compartir'));
        actions.querySelector('[data-preference="favorites"]').before(share);
        actions.append(playCountBadge(track)); return actions;
    };
    const originalPreferences = syncPlayerPreferences;
    syncPlayerPreferences = () => { originalPreferences(); syncSocial(); };
    const originalSync = syncPlaybackUI;
    syncPlaybackUI = () => { originalSync(); syncSocial(); };
    const originalCatalogue = loadCatalogue;
    let catalogueRequest = 0;
    loadCatalogue = async () => {
        const requestId = ++catalogueRequest;
        $('loading-initial').hidden = false;
        $('loading-initial').textContent = 'Cargando sets…';
        try {
            const editing = window.NCCStudio?.editing;
            const data = await request(editing ? '/admin/sets' : '/sets');
            if (!Array.isArray(data.tracks)) throw new Error('Invalid catalogue');
            if (requestId !== catalogueRequest) return;
            const selected = currentTrack();
            const normalized = enabledPlaylistSources.map(source => ({ source, tracks: normalizeR2Playlist({ tracks: data.tracks.filter(track => track.key.startsWith(source.prefix)) }, source) }));
            archiveTracks = normalized.flatMap(group => group.tracks).filter(track => track.playlistId !== 'radio');
            if (editing) setAdminTracks(data.tracks);
            playerState.playlists = normalized.map(group => ({ ...group.source, error: '', tracks: group.tracks.filter(track => track.available) }));
            playerState.loaded = true;
            const playlist = getPlaylistById(playerState.activePlaylistId);
            const index = playlist?.tracks.findIndex(track => track.key === selected?.key) ?? -1;
            if (selected && index >= 0) {
                if (selected.url !== playlist.tracks[index].url) {
                    selectTrack(playlist.id, index);
                    if (nowPlayerOpen && nowPlayerTrack?.key === selected.key) {
                        nowPlayerTrack = playlist.tracks[index]; renderNowPlayer();
                    }
                } else {
                    playerState.currentTrackIndex = index;
                    if (nowPlayerOpen && nowPlayerTrack?.key === selected.key) {
                        nowPlayerTrack = playlist.tracks[index];
                        renderExpandedTempo(nowPlayerTrack);
                        renderExpandedMetrics(nowPlayerTrack);
                    }
                }
                $('track-name').textContent = playlist.tracks[index].name;
                $('track-artist').textContent = playlist.id === 'radio' ? playlist.tracks[index].artist : 'CARDÚ';
            } else {
                const first = playlist?.tracks.length ? playlist : playerState.playlists.find(item => item.tracks.length);
                if (first) selectInitialTrack(first);
                else { audio.pause(); audio.removeAttribute('src'); audio.load(); playerState.isPlaying = false; $('track-name').textContent = 'Elegí un set'; }
            }
            syncPlaybackUI(); loadPlaylistDurations();
        } catch {
            // Keep an already playing catalogue intact during a transient outage.
            if (requestId !== catalogueRequest) return;
            if (window.NCCStudio) window.NCCStudio.loadFailed();
            else if (!playerState.loaded) await originalCatalogue();
            else showMessage('No pudimos actualizar los sets. Volvé a intentar.');
        } finally {
            if (requestId === catalogueRequest) { $('loading-initial').hidden = true; renderCatalogue(); renderTracklists(); route(); restoreExpandedPlayer(); syncSocial(); }
        }
    };
    function navigate(path, state = {}) {
        if (window.NCCStudio && !window.NCCStudio.editing) {
            const target = new URL(path, location.href);
            target.searchParams.set('vista', 'publica');
            path = target.pathname + target.search + target.hash;
        }
        history.pushState(state, '', path);
        route(); window.scrollTo({ top: 0 });
    }
    function openSet(track, focusIndex = null) {
        if (!track?.slug) return;
        if (location.pathname === '/set/' + track.slug) return;
        const fromTracklists = location.hash === '#tracklists';
        const fromSets = !$('sets-section').hidden && !fromTracklists;
        if (fromTracklists) history.replaceState({ ...(history.state || {}), tracklistQuery, tracklistScroll: window.scrollY }, '');
        navigate('/set/' + track.slug, { fromSets, fromTracklists, tracklistFocus: focusIndex === null ? null : { slug: track.slug, index: focusIndex, query: tracklistQuery } });
    }
    function playSet(track) {
        if (!track?.available) { showMessage('El audio de este set ya no está disponible; su tracklist permanece en el archivo.'); return; }
        const current = currentTrack();
        if (current?.key === track.key) { togglePlay(); return; }
        const playlist = playerState.playlists.find(p => p.tracks.some(item => item.key === track.key));
        if (playlist) playTrack(playlist.id, playlist.tracks.findIndex(item => item.key === track.key));
    }
    function appendHighlighted(parent, text, tokens) {
        if (!tokens?.length) { parent.append(document.createTextNode(text)); return; }
        let normalized = '', map = [];
        for (let i = 0; i < text.length; i++) {
            const part = window.NCCTracklistSearch.normalize(text[i]);
            for (const char of part) { normalized += char; map.push(i); }
        }
        const ranges = [];
        for (const token of tokens) {
            let start = 0;
            while ((start = normalized.indexOf(token, start)) >= 0) {
                ranges.push([map[start], map[start + token.length - 1] + 1]); start += token.length;
            }
        }
        ranges.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const range of ranges) {
            const last = merged.at(-1);
            if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]); else merged.push(range);
        }
        let cursor = 0;
        for (const [start, end] of merged) {
            if (start > cursor) parent.append(document.createTextNode(text.slice(cursor, start)));
            const mark = el('mark', '', text.slice(start, end)); parent.append(mark); cursor = end;
        }
        if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
    }
    function appendSetNotes(parent, notes) {
        if (!notes) return;
        const block = el('p', 'set-notes');
        for (const part of notes.split(/(https?:\/\/[^\s<>]+|[\w.+-]+@[\w.-]+\.\w+)/gi).entries()) {
            const [index, text] = part;
            if (index % 2 === 0) { block.append(text); continue; }
            const link = el('a', '', text);
            link.href = /^https?:/i.test(text) ? text : 'mailto:' + text;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            block.append(link);
        }
        parent.append(block);
    }
    function appendTracklistLine(parent, line, tokens = []) {
        const text = String(line || '').replace(/^\s*\d+[.)\-]?\s+/, '');
        const parts = text.match(/^(.+?)(\s+[-–—]\s+)(.+)$/);
        if (!parts) { appendHighlighted(parent, text, tokens); return; }
        const artist = el('strong', 'tracklist-artist');
        appendHighlighted(artist, parts[1], tokens);
        parent.append(artist, document.createTextNode(parts[2]));
        appendHighlighted(parent, parts[3], tokens);
    }
    function buildCard(track, detailed = false) {
        const card = el('article', 'set-card');
        const heading = el('h2');
        const link = el('a', 'set-title-link', track.name); link.href = '/set/' + track.slug;
        link.addEventListener('click', event => { event.preventDefault(); openSet(track); }); heading.append(link);
        if (detailed && track.available) {
            const header = el('div', 'set-player-header');
            const expand = el('button', 'set-player-art'); expand.type = 'button';
            expand.setAttribute('aria-label', 'Abrir reproductor de ' + track.name);
            const cover = el('img'); cover.alt = ''; cover.src = track.animationPosterUrl || track.cover || 'assets/social/calavera-metalica.webp';
            expand.append(cover);
            const info = el('div', 'set-player-info');
            expand.addEventListener('click', () => openNowPlayer(expand, track));
            info.append(el('span', 'set-player-artist', 'CARDÚ'), heading);
            header.append(expand, info, action('Compartir ' + track.name, 'share', () => shareSet(track)));
            card.append(header);
        } else card.append(heading);
        if (track.date) { const date = el('time', 'set-date', track.date.split('-').reverse().join('.')); date.dateTime = track.date; card.append(date); }
        const album = albumForSet(track);
        if (album) card.append(el('p','set-album-label',album.title));
        const bpm = bpmDisplayForSet(track);
        if (bpm) card.append(el('span','set-bpm',bpm));
        const intensity = intensityBadge(track);
        if (intensity) card.append(intensity);
        const visibleTags = hashtagsForSet(track);
        if (visibleTags.length) card.append(el('p', 'set-tags', visibleTags.join(' ')));
        if (detailed) {
            const waveformCard = el('div', 'waveform-community-card detail-waveform-card');
            const host = el('div', 'detail-waveform'); host.id = 'detail-waveform-host';
            waveformCard.append(host);
            const communitySlot = el('div', 'detail-community-slot'); communitySlot.id = 'detail-community-slot'; waveformCard.append(communitySlot);
            card.append(waveformCard);
            if (!nowPlayerOpen) { moveCommunity(communitySlot); setCommunityExpanded(false); }
        }
        const label = el('h3', 'tracklist-label', 'TRACKLIST'); card.append(label);
        if (track.tracklist?.length) {
            const focus = detailed && history.state?.tracklistFocus?.slug === track.slug ? history.state.tracklistFocus : null;
            const tokens = focus?.query ? window.NCCTracklistSearch.search([track], focus.query).tokens : [];
            const list = el('ol', 'set-tracklist'); track.tracklist.forEach((line, index) => {
                const item = el('li'); item.dataset.tracklistIndex = index;
                appendTracklistLine(item, line, tokens);
                if (focus?.index === index) item.classList.add('tracklist-focus');
                list.append(item);
            }); card.append(list);
        } else card.append(el('p', 'empty-tracklist', 'Todavía no hay un tracklist publicado para este set.'));
        appendSetNotes(card, track.notes);
        const actions = el('div', 'set-card-actions');
        const play = action('Reproducir ' + track.name, 'play', () => playSet(track)); play.dataset.playSet = track.id; play.classList.add('set-play'); play.append(el('span', '', track.available ? 'Reproducir' : 'Audio no disponible')); play.disabled = !track.published || !track.available || !allTracks().some(item => item.key === track.key);
        if (!detailed) actions.append(play);
        actions.append(likeButton(track), action('Compartir ' + track.name, 'share', () => shareSet(track)), playCountBadge(track));
        if (admin) { const edit = el('button', 'edit-set admin-ficha-button', 'Editar ficha'); edit.type = 'button'; edit.addEventListener('click', () => editSet(track)); actions.append(edit); }
        if (!track.published) card.append(el('p', 'draft-label', 'No publicado'));
        card.append(actions);
        return card;
    }
    function parkWaveform() { if (!nowPlayerOpen) window.NCCDetailWaveform?.dispose(); }
    const archiveMonth = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' });
    function archiveRecord(result, tokens) {
        const { track, matches } = result;
        const searching = tokens.length > 0;
        const details = el('details', 'tracklist-record'); details.open = searching;
        const summary = el('summary');
        const count = searching ? matches.length : track.tracklist.length;
        const label = searching ? (count === 1 ? 'coincidencia' : 'coincidencias') : (count === 1 ? 'track' : 'tracks');
        const total = count + ' ' + label;
        const date = track.date
            ? el('time', 'tracklist-record-date', track.date.split('-').reverse().join('.'))
            : el('span', 'tracklist-record-date', total);
        if (track.date) date.dateTime = track.date;
        const info = el('span', 'tracklist-record-info');
        info.append(el('span', 'tracklist-record-title', track.name));
        const tempo = bpmDisplayForSet(track);
        const meta = el('span', 'tracklist-record-meta');
        const parts = [track.date ? total : '', tempo ? el('small','set-bpm',tempo) : '', track.available ? '' : 'ARCHIVO'].filter(Boolean);
        parts.forEach((part,index) => {
            if (index) meta.append(' · ');
            meta.append(part);
        });
        if (parts.length) info.append(meta);
        summary.append(date, info); details.append(summary);
        const body = el('div', 'tracklist-record-body');
        const rows = searching ? matches : track.tracklist.map((text, index) => ({ text, index }));
        if (rows.length) {
            const list = el('ol', 'set-tracklist');
            for (const row of rows) {
                const item = el('li'); item.dataset.tracklistIndex = row.index;
                item.value = row.index + 1;
                appendTracklistLine(item, row.text, tokens);
                list.append(item);
            }
            body.append(list);
        } else body.append(el('p', 'empty-tracklist', 'Todavía no hay un tracklist publicado para este set.'));
        appendSetNotes(body, track.notes);
        const actions = el('div', 'set-card-actions');
        const play = action('Reproducir ' + track.name, 'play', () => playSet(track)); play.dataset.playSet = track.id; play.classList.add('set-play'); play.append(el('span', '', track.available ? 'Reproducir set' : 'Audio no disponible')); play.disabled = !track.available;
        const view = el('button', 'track-action', 'Ver ficha'); view.type = 'button'; view.addEventListener('click', () => openSet(track, searching && matches.length ? matches[0].index : null));
        actions.append(play, view, likeButton(track));
        if (admin) { const edit = el('button', 'edit-set', 'Editar ficha'); edit.type = 'button'; edit.addEventListener('click', () => editSet(track)); actions.append(edit); }
        body.append(actions); details.append(body); return details;
    }
    const adminFilters = { category:'', query:'', status:'' };
    const pendingCategories = new Set();
    function categoryUpdate(raw, track, value) {
        if (!raw || (raw.version || 0) !== track.version) throw new Error('La ficha cambió. Actualizá los audios antes de editar.');
        const tags = [...(raw.tags || [])];
        if (categories.includes(tags[0])) tags.shift();
        if (value) {
            if (!categories.includes(value)) throw new Error('Categoría inválida.');
            tags.unshift(value);
        }
        const unique = [...new Set(tags)];
        if (unique.length > 12) throw new Error('Quitá una etiqueta en Editar ficha para guardar la categoría.');
        // Keep the unmodified tracklist, including note chunks from older catalogues.
        return { title:raw.name, date:raw.date || '', slug:raw.slug, published:raw.published !== false,
            tracklist:raw.tracklist || [], version:track.version, tags:unique };
    }
    async function saveCategory(track, value) {
        const data = await request('/admin/sets');
        const body = categoryUpdate(data.tracks.find(item => item.id === track.id), track, value);
        const saved = await request('/admin/sets/' + track.id, { method:'PUT', body:JSON.stringify(body) });
        for (const item of [track, ...adminTracks, ...allTracks(), ...archiveTracks]) {
            if (item.id === track.id && item.version <= saved.version) {
                item.tags = body.tags;
                item.version = saved.version;
            }
        }
    }
    function adminCatalogue(root) {
        const summary = el('div','admin-totals');
        summary.setAttribute('role','group');
        summary.setAttribute('aria-label','Filtrar por categoría');
        const counters = new Map();
        for (const value of ['', ...categories]) {
            const button = el('button','admin-total');
            button.type = 'button'; button.dataset.category = value;
            const count = el('strong');
            const label = value ? categoryLabel(value) : 'TODOS';
            button.append(el('span','',label),count);
            button.addEventListener('click', () => {
                adminFilters.category = adminFilters.category === value ? '' : value;
                update();
            });
            counters.set(value,{button,count});
            summary.append(button);
        }
        const filters = el('div','admin-filters');
        const search = el('input'); search.type = 'search'; search.placeholder = 'Buscar set, tema o etiqueta';
        search.setAttribute('aria-label',search.placeholder); search.value = adminFilters.query;
        const state = el('select'); state.setAttribute('aria-label','Estado del set');
        for (const [id,name] of [['','Todos los estados'],['live','Publicados'],['draft','Borradores'],['archive','Archivados']]) state.add(new Option(name,id));
        state.value = adminFilters.status;
        const clear = el('button','edit-set','Limpiar'); clear.type = 'button';
        filters.append(search,state,clear);
        const result = el('p','admin-result'); result.setAttribute('role','status');
        const feedback = el('p','admin-feedback'); feedback.setAttribute('role','status');
        const list = el('div','matrix-set-list');
        const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
        const rows = adminTracks.map(track => {
            const row = el('article','matrix-set-row');
            const info = el('div','matrix-set-info');
            const status = !track.available ? 'archive' : track.published ? 'live' : 'draft';
            const badge = el('span','admin-state', {live:'Publicado',draft:'Borrador',archive:'Archivado'}[status]);
            badge.dataset.state = status;
            info.append(el('strong','',track.name),el('span','',[track.date, track.format, track.tracklist.length + ' temas', albumForSet(track)?.title, Number.isSafeInteger(track.playCount) ? track.playCount + ' reproducciones' : 'Reproducciones —'].filter(Boolean).join(' · ')));
            const select = el('select','admin-category');
            select.setAttribute('aria-label','Categoría de ' + track.name);
            select.add(new Option('Automática',''));
            for (const value of categories) select.add(new Option(categoryLabel(value),value));
            const edit = el('button','edit-set','Editar ficha'); edit.type = 'button';
            edit.addEventListener('click', () => editSet(track));
            const sync = () => {
                const tags = track.tags || [];
                select.value = categories.includes(tags[0]) ? tags[0] : legacyCategory(tags[0]);
                select.options[0].textContent = 'Auto · ' + categoryLabel(categoryForSet({...track,tags:categories.includes(tags[0]) ? tags.slice(1) : tags}));
                select.dataset.category = categoryForSet(track);
                select.disabled = edit.disabled = pendingCategories.has(track.id);
            };
            sync();
            select.addEventListener('change', async () => {
                if (!admin || pendingCategories.has(track.id)) return;
                pendingCategories.add(track.id);
                select.disabled = edit.disabled = true;
                feedback.textContent = 'Guardando ' + track.name + '…';
                try {
                    await saveCategory(track,select.value);
                    feedback.textContent = track.name + ' · ' + categoryLabel(categoryForSet(track)) + ' guardado';
                } catch (error) { feedback.textContent = error.message; }
                finally {
                    pendingCategories.delete(track.id);
                    if (list.isConnected) { sync(); update(); }
                    else if (!$('admin-section').hidden) renderAdminPanel();
                }
            });
            row.append(info,badge,select,edit); list.append(row);
            return { track,row,status,keywords:fold([track.name,...track.tracklist].join(' ')) };
        });
        function update() {
            const term = fold(adminFilters.query);
            let visible = 0;
            const totals = new Map();
            for (const {track,row,status,keywords} of rows) {
                const category = categoryForSet(track);
                const matches = (!state.value || status === state.value) &&
                    (!term || keywords.includes(term) || fold([category,categoryLabel(category),...track.tags].join(' ')).includes(term));
                if (matches) for (const id of ['',category]) totals.set(id,(totals.get(id) || 0) + 1);
                row.hidden = !matches || Boolean(adminFilters.category && adminFilters.category !== category);
                if (!row.hidden) visible++;
            }
            for (const [id,{button,count}] of counters) {
                count.textContent = totals.get(id) || 0;
                button.setAttribute('aria-pressed',String(adminFilters.category === id));
            }
            clear.disabled = !term && !state.value && !adminFilters.category;
            result.textContent = (visible ? visible + ' de ' + rows.length + ' sets' : 'Sin resultados') + ' · Las categorías se guardan al elegirlas.';
        }
        search.addEventListener('input', () => { adminFilters.query = search.value; update(); });
        state.addEventListener('change', () => { adminFilters.status = state.value; update(); });
        clear.addEventListener('click', () => {
            adminFilters.category = adminFilters.query = adminFilters.status = search.value = state.value = '';
            update(); search.focus();
        });
        root.append(summary,filters,result,feedback,list);
        update();
    }
    function renderAdminPanel() {
        const root = $('admin-section');
        root.replaceChildren();
        if (!admin) return;
        const header = el('div', 'matrix-panel-heading');
        header.append(el('p', 'matrix-panel-kicker', 'NCC'), el('h2', '', 'Panel de control'), el('span', 'matrix-panel-status', 'SESIÓN ACTIVA'));
        root.append(header);
        const tools = el('div', 'admin-toolbar'); tools.append(el('span', '', 'Administración'));
        const refresh = el('button', 'edit-set', 'Actualizar audios'); refresh.type = 'button'; refresh.addEventListener('click', loadAdmin);
        const backup = el('button', 'edit-set', 'Exportar contenido'); backup.type = 'button'; backup.addEventListener('click', exportSets);
        const moderation = el('button', 'edit-set', 'Moderar comentarios'); moderation.type = 'button'; moderation.addEventListener('click', showModeration);
        const analytics = el('button', 'edit-set admin-ficha-button', 'Métricas de la web');
        analytics.type = 'button'; analytics.title = 'Ver estadísticas · datos agregados, sin perfiles personales';
        analytics.addEventListener('click', showAnalytics);
        tools.append(analytics, refresh, backup, moderation);
        for (const [key, name] of [['sets', 'Sets'], ['about', 'About'], ['tour', 'Tour Dates'], ['manifesto', 'Manifesto'], ['footer', 'pie de página']]) {
            const edit = el('button', 'edit-set', 'Editar ' + name); edit.type = 'button'; edit.addEventListener('click', () => window.NCCContent?.edit(key)); tools.append(edit);
        }
        root.append(tools);
        adminCatalogue(root);
    }
    function renderTracklists() {
        const root = $('tracklists-content'); if (!root) return;
        root.replaceChildren();
        const search = el('div', 'tracklist-search');
        const label = el('label', 'sr-only', 'Buscar en Tracklists'); label.htmlFor = 'tracklist-search-input';
        const input = el('input'); input.type = 'search'; input.id = 'tracklist-search-input'; input.placeholder = 'Buscar artista, track, remix o set…'; input.value = tracklistQuery;
        const clear = el('button', 'tracklist-clear', 'Limpiar'); clear.type = 'button'; clear.hidden = !tracklistQuery;
        const status = el('p', 'tracklist-search-status'); status.setAttribute('role', 'status');
        search.append(label, input, clear, status);
        const tracks = allKnownTracks();
        const result = window.NCCTracklistSearch.search(tracks, tracklistQuery);
        const searching = Boolean(result.tokens.length);
        status.textContent = searching ? `${result.matchCount} coincidencia${result.matchCount === 1 ? '' : 's'} en ${result.sets.length} set${result.sets.length === 1 ? '' : 's'}` : `${result.sets.length} tracklist${result.sets.length === 1 ? ' publicado' : 's publicados'}`;
        input.addEventListener('input', () => {
            tracklistQuery = input.value;
            history.replaceState({ ...(history.state || {}), tracklistQuery, tracklistScroll: window.scrollY }, '');
            renderTracklists(); const next = $('tracklist-search-input'); next.focus(); next.setSelectionRange(next.value.length, next.value.length);
        });
        clear.addEventListener('click', () => { tracklistQuery = ''; history.replaceState({ ...(history.state || {}), tracklistQuery: '' }, ''); renderTracklists(); $('tracklist-search-input').focus(); });
        if (!tracks.length) root.append(el('p', 'empty-state', playerState.loaded ? 'Todavía no hay tracklists publicados.' : 'Cargando tracklists…'));
        else if (!result.sets.length) root.append(el('p', 'empty-state', 'No encontramos tracks o sets con esa búsqueda.'));
        else {
            const archive = el('div', 'tracklist-archive');
            let previousMonth;
            for (const item of result.sets) {
                // Search returns sets in descending ISO date order, then undated sets.
                const month = item.track.date?.slice(0, 7) || '';
                if (month !== previousMonth) {
                    const title = month ? archiveMonth.format(new Date(month + '-01')) + ' ' + month.slice(0, 4) : 'Sin fecha';
                    archive.append(el('h3', 'archive-month', title));
                    previousMonth = month;
                }
                archive.append(archiveRecord(item, result.tokens));
            }
            root.append(archive);
        }
        root.append(search);
        syncSocial();
    }
    const allowSetVideo = () => document.documentElement.dataset.skin !== 'youtube';
    function renderExpandedTempo(track) {
        const duration = $('expanded-duration');
        if (!duration) return;
        const row = duration.parentElement;
        let label = row.querySelector('.expanded-bpm');
        const tempo = bpmDisplayForSet(track);
        if (!tempo) { label?.remove(); return; }
        if (!label) { label = el('small','set-bpm expanded-bpm'); duration.before(label); }
        label.textContent = tempo;
    }
    function momentSelection(track) {
        const current = currentTrack()?.key === track?.key ? audio.currentTime : 0;
        return {format:'story',start:Math.max(0,Math.floor(current || 0)-5),seconds:20,layout:'cover'};
    }
    function renderExpandedMetrics(track) {
        const metrics = $('expanded-set-metrics');
        if (!metrics) return;
        metrics.replaceChildren(playCountBadge(track));
        if (track?.url && track?.slug && track.available !== false && window.NCCInstagram) {
            const moment = el('button','expanded-moment');
            moment.type = 'button';
            moment.innerHTML = icon('wave');
            moment.append(el('span','','Compartir momento'));
            moment.setAttribute('aria-label','Compartir momento');
            moment.addEventListener('click',() => shareSet(track,momentSelection(track)));
            metrics.prepend(moment);
        }
        if (admin) metrics.append(editAction(track));
    }
    function renderNowPlayer() {
        const track = nowPlayerTrack || currentTrack(); if (!track || !nowPlayerOpen) return;
        nowPlayerTrackKey = track.key;
        const poster = $('expanded-skull-poster'), animation = $('expanded-skull-video');
        const posterSource = track.animationPosterUrl || 'assets/social/calavera-metalica.webp';
        const animationSource = document.documentElement.dataset.skin === 'soundcloud'
            ? 'assets/skull-pieces.mp4' : (track.animationVideoUrl || 'assets/skull-pieces.mp4');
        if (poster.getAttribute('src') !== posterSource) poster.src = posterSource;
        animation.poster = posterSource;
        if (allowSetVideo() && animation.getAttribute('src') !== animationSource) { animation.src = animationSource; animation.load(); }
        moveCommunity($('now-player-community-slot'));
        setCommunityExpanded(false);
        $('now-player').setAttribute('aria-label', 'Reproductor ampliado: ' + track.name);
        const list = $('expanded-tracklist'); list.replaceChildren();
        const section = list.parentElement;
        section.querySelector('.set-notes')?.remove();
        appendSetNotes(section, track.notes);
        $('expanded-tracklist-empty').hidden = Boolean(track.tracklist?.length);
        for (const line of track.tracklist || []) { const item = el('li'); appendTracklistLine(item, line); list.append(item); }
        $('expanded-like').dataset.likeId = track.id || '';
        renderExpandedMetrics(track);
        $('expanded-waveform').replaceChildren(); window.NCCDetailWaveform.mount(track, $('expanded-waveform'));
        renderExpandedTempo(track);
        clearCommentPosition();
        $('comment-body').value = ''; $('comment-count').textContent = '0/280'; $('comment-status').textContent = '';
        loadCommunity(track);
        syncNowPlayer();
    }
    function syncNowPlayer() {
        if (!nowPlayerOpen || !$('now-player')) return;
        const track = nowPlayerTrack || currentTrack(); if (!track) { closeNowPlayer(); return; }
        if (track.key !== nowPlayerTrackKey) { renderNowPlayer(); return; }
        const active = currentTrack()?.key === track.key;
        $('expanded-current').textContent = active ? formatTime(audio.currentTime) : '0:00';
        $('expanded-duration').textContent = formatTrackDuration(active ? audio.duration || track.duration : track.duration);
        $('expanded-like').setAttribute('aria-pressed', String(socialLikes.has(track.id)));
        $('expanded-like').disabled = !track.id || pendingLikes.has(track.id);
        $('expanded-like').querySelector('.like-count').textContent = track.likes ?? '—';
        const animation = $('expanded-skull-video'), poster = $('expanded-skull-poster');
        const playing = active && playerState.isPlaying && !playerState.isBuffering && !audio.paused;
        const animate = playing && allowSetVideo();
        animation.hidden = !animate; poster.hidden = animate;
        const mediaToggle = $('expanded-skull-toggle');
        mediaToggle.setAttribute('aria-pressed', String(playing));
        mediaToggle.setAttribute('aria-label', `${playing ? 'Pausar' : 'Reproducir'} ${track.name}`);
        mediaToggle.title = playing ? 'Pausar' : 'Reproducir';
        mediaToggle.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
        if (animate && animation.paused) animation.play().catch(() => { animation.hidden = true; poster.hidden = false; });
        else if (!animate && !animation.paused) animation.pause();
        syncCommentPosition();
    }
    // The expanded player sits on top of the current page, without changing its URL.
    let playerOrigin = '';
    function restoreExpandedPlayer() {
        const key = history.state?.expandedSet;
        if (!key || nowPlayerOpen) return;
        const track = allTracks().find(item => item.key === key) || allKnownTracks().find(item => item.key === key);
        if (track) openNowPlayer(null, track);
    }
    function onPlayerHistoryChange() {
        const samePage = playerOrigin === location.href;
        playerOrigin = '';
        if (nowPlayerOpen) hideNowPlayer();
        if (!samePage && !history.state?.expandedSet) route();
        restoreExpandedPlayer();
    }
    function openNowPlayer(trigger, requestedTrack = null) {
        const track = requestedTrack || currentTrack();
        if (!track) { showMessage('Elegí un set para abrir el reproductor.'); return; }
        nowPlayerTrack = track;
        if (!nowPlayerOpen) {
            playerReturnFocus = trigger || document.activeElement;
            playerOrigin = location.href;
            if (!history.state?.expandedSet) history.pushState({ ...history.state, expandedSet: track.key }, '');
        }
        nowPlayerOpen = true;
        $('now-player-backdrop').hidden = false; $('now-player').hidden = false; document.body.classList.add('player-expanded');
        $('expand-player').setAttribute('aria-expanded', 'true'); renderNowPlayer(); recordAnalytics('expand', track); $('now-player-close').focus({ preventScroll: true });
    }
    function closeNowPlayer() {
        if (!nowPlayerOpen) return;
        hideNowPlayer();
        if (history.state?.expandedSet && playerOrigin === location.href) history.back();
        else playerOrigin = '';
    }
    function hideNowPlayer() {
        const panel = $('now-player');
        resetNowPlayerSwipe();
        panel.classList.remove('is-dragging'); panel.style.removeProperty('transform'); panel.style.removeProperty('transition'); panel.style.removeProperty('animation');
        $('now-player-backdrop').style.removeProperty('opacity');
        nowPlayerOpen = false; nowPlayerTrackKey = ''; nowPlayerTrack = null; communityRequest++; panel.hidden = true; $('now-player-backdrop').hidden = true;
        $('expanded-skull-video').pause(); $('expanded-skull-video').hidden = true; $('expanded-skull-poster').hidden = false;
        document.body.classList.remove('player-expanded'); $('expand-player').setAttribute('aria-expanded', 'false');
        window.NCCDetailWaveform.dispose();
        if (detailTrack && $('detail-waveform-host')?.isConnected) {
            window.NCCDetailWaveform.mount(detailTrack, $('detail-waveform-host'));
            moveCommunity($('detail-community-slot')); loadCommunity(detailTrack);
        }
        playerReturnFocus?.focus?.({ preventScroll: true }); playerReturnFocus = null;
    }
    const originalRoute = route;
    let initialRoute = true;
    route = () => {
        parkWaveform(); originalRoute(); trackSection();
        updateManifesto(!$('manifesto-section').hidden && !location.pathname.startsWith('/set/'), initialRoute);
        initialRoute = false;
        const root = $('set-detail-section'); if (!root) return;
        const adminView = admin && location.hash === '#control' && !location.pathname.startsWith('/set/');
        $('matrix-admin').hidden = !admin;
        $('matrix-admin').setAttribute('aria-pressed', String(adminView));
        $('admin-section').hidden = !adminView;
        if (adminView) {
            ['radio-feature','collections-section','sets-section','tracklists-section','about-section','tour-section','manifesto-section','manifesto-languages','mix-signature','page-quality','collection-filters','favorites-filter'].forEach(id => $(id).hidden = true);
            root.hidden = true;
            $('page-title').textContent = 'CONTROL PANEL';
            document.title = 'Control Panel | NCC';
            document.querySelectorAll('[data-view]').forEach(link => { link.classList.remove('active'); link.removeAttribute('aria-current'); });
            renderAdminPanel();
            return;
        }
        $('admin-section').replaceChildren();
        moveCommunity($('now-player-community-slot'));
        const match = location.pathname.match(/^\/set\/([^/]+)\/?$/);
        root.hidden = !match; detailTrack = null;
        if (!match) {
            document.title = 'NCC Music | Lossless DJ Mixes by Nicolás Cardú';
            if (playerState.loaded && location.hash.startsWith('#ig=')) {
                const selection = window.NCCInstagram?.readClip(location.hash);
                const selected = selection && allTracks().find(item => item.slug === selection.slug && item.available && item.published !== false);
                history.replaceState(history.state, '', '/#sets');
                if (selected) shareSet(selected,selection);
                else showMessage('El enlace del set todavía no está disponible.');
            }
            if (location.hash === '#tracklists') {
                if (typeof history.state?.tracklistQuery === 'string') tracklistQuery = history.state.tracklistQuery;
                renderTracklists();
                if (Number.isFinite(history.state?.tracklistScroll)) requestAnimationFrame(() => window.scrollTo({ top: history.state.tracklistScroll }));
            }
            return;
        }
        ['radio-feature','collections-section','sets-section','tracklists-section','about-section','tour-section','manifesto-section','manifesto-languages','mix-signature','page-quality','collection-filters','favorites-filter'].forEach(id => $(id).hidden = true);
        $('page-title').textContent = 'SET'; root.replaceChildren();
        detailTrack = allKnownTracks().find(track => track.slug === match[1]);
        const fromTracklists = history.state?.fromTracklists;
        const back = el('a', 'back-to-sets', fromTracklists ? '← Tracklists' : '← Sets');
        back.href = fromTracklists ? '/#tracklists' : '/#sets';
        back.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (fromTracklists || history.state?.fromSets) history.back();
            else navigate('/#sets');
        });
        root.append(back);
        if (!detailTrack) { root.append(el('p', 'empty-state', playerState.loaded ? 'Este set no existe o no está publicado.' : 'Cargando set…')); return; }
        root.append(buildCard(detailTrack, true));
        if (!nowPlayerOpen) {
            if (detailTrack.available) window.NCCDetailWaveform.mount(detailTrack, $('detail-waveform-host'));
            clearCommentPosition();
            $('comment-body').value = ''; $('comment-count').textContent = '0/280'; $('comment-status').textContent = ''; loadCommunity(detailTrack);
        }
        const focus = root.querySelector('.tracklist-focus'); if (focus) requestAnimationFrame(() => focus.scrollIntoView({ block: 'center' }));
        document.title = 'CARDÚ — ' + detailTrack.name + ' | NCC Music'; syncSocial();
    };
    function makeDialog(id, title) {
        const dialog = el('dialog', 'set-dialog'); dialog.id = id;
        const header = el('div', 'dialog-heading'); const heading = el('h2', '', title); heading.id = id + '-title';
        dialog.setAttribute('aria-labelledby', heading.id);
        const close = el('button', 'dialog-close', 'Cerrar'); close.type = 'button'; close.addEventListener('click', () => dialog.close()); header.append(heading, close); dialog.append(header); document.body.append(dialog); return dialog;
    }
    function shieldSafeShareSVG(markup) {
        return markup
            .replace(/<filter\b[^>]*>[\s\S]*?<\/filter>/gi, '')
            .replace(/\sfilter="url\(#[^"]+\)"/gi, '');
    }
    const rawSharePlatformSVG = {
        twitter: '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><filter id="share-rough-x" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4"/></filter></defs><g fill="#050505" filter="url(#share-rough-x)"><circle cx="60" cy="60" r="49"/><path d="M10 47h12v4H10zm88 20h12v4H98zM27 17l7 9-4 3-7-9zm59 78 8 9-4 3-8-9z" opacity=".82"/></g><path d="M37 34h13l13 18 16-18h7L67 58l18 28H72L58 67 41 86h-7l20-25Z" fill="#fff"/></svg>',
        facebook: '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><filter id="share-rough-facebook" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="11" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4"/></filter></defs><g fill="#1877F2" filter="url(#share-rough-facebook)"><circle cx="60" cy="60" r="49"/><path d="M9 44h14v4H9zm88 28h14v4H97zM29 14l5 10-5 2-5-10zm54 84 8 7-4 4-8-8z" opacity=".9"/></g><path d="M66 91V64h10l2-12H66v-6c0-6 2-10 10-10h5V25c-3-1-7-1-12-1-13 0-22 8-22 23v5H36v12h11v27Z" fill="#fff"/></svg>',
        instagram: '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><radialGradient id="share-gradient-instagram" cx="28%" cy="104%" r="116%"><stop offset="0" stop-color="#FFD600"/><stop offset=".3" stop-color="#FF7A00"/><stop offset=".52" stop-color="#FF0169"/><stop offset=".74" stop-color="#D300C5"/><stop offset="1" stop-color="#7638FA"/></radialGradient><filter id="share-rough-instagram" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="17" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4"/></filter></defs><g fill="url(#share-gradient-instagram)" filter="url(#share-rough-instagram)"><circle cx="60" cy="60" r="49"/><path d="M8 51h14v4H8zm90 16h13v4H98zM29 14l6 10-5 3-6-10zm54 84 8 7-4 4-8-8z" opacity=".9"/></g><rect x="33" y="33" width="54" height="54" rx="16" fill="none" stroke="#fff" stroke-width="7"/><circle cx="60" cy="60" r="13" fill="none" stroke="#fff" stroke-width="7"/><circle cx="78" cy="42" r="4" fill="#fff"/></svg>',
        whatsapp: '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><filter id="share-rough-whatsapp" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="23" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4"/></filter></defs><g fill="#25D366" filter="url(#share-rough-whatsapp)"><circle cx="60" cy="60" r="49"/><path d="M9 47h13v4H9zm89 22h13v4H98zM28 14l6 10-5 3-6-10zm55 84 8 7-4 4-8-8z" opacity=".9"/></g><path d="M84 78a35 35 0 0 0 5-18 30 30 0 1 0-55 17l-5 17 18-5a35 35 0 0 0 13 3c10 0 19-5 24-14Z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M47 43c2-1 4 0 5 3l3 8c1 2 0 3-2 5l-3 3c4 8 10 13 18 16l3-4c1-2 3-2 5-1l8 4c3 1 3 3 2 5-2 6-7 9-13 8-16-3-32-18-36-34-2-6 3-11 10-13Z" fill="#fff"/></svg>',
        telegram: '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><filter id="share-rough-telegram" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="29" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4"/></filter></defs><g fill="#229ED9" filter="url(#share-rough-telegram)"><circle cx="60" cy="60" r="49"/><path d="M9 45h14v4H9zm89 26h13v4H98zM28 14l6 10-5 3-6-10zm55 84 8 7-4 4-8-8z" opacity=".9"/></g><path d="M29 58 91 34 79 89 60 74 49 84l2-17 28-23-34 19Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>'
    };
    const sharePlatformSVG = Object.fromEntries(Object.entries(rawSharePlatformSVG).map(([platform, markup]) => [platform, shieldSafeShareSVG(markup)]));
    function renderSharePreview(track) {
        $('share-preview-cover').src = track.animationPosterUrl || track.cover || 'assets/social/calavera-metalica.webp';
        $('share-preview-title').textContent = track.name;
        $('share-preview-meta').textContent = ['CARDÚ', track.duration > 0 ? formatTrackDuration(track.duration) : '', 'NCC.AR'].filter(Boolean).join(' · ');
    }
    async function shareSet(track, selection) {
        if (!track?.slug) { showMessage('El enlace del set todavía no está disponible.'); return; }
        $('share-preview-cover').classList.remove('manifesto-share-skull');
        renderSharePreview(track);
        openShareDestinations({ title: 'CARDÚ — ' + track.name, url: setURL(track) }, track, selection);
    }
    function shareManifesto() {
        const spanish = !$('manifesto-es').hidden;
        const title = spanish ? 'Manifiesto Raver' : "A Raver's Manifesto";
        $('share-preview-cover').src = '/assets/cardu-skull-mustard.webp';
        $('share-preview-cover').classList.add('manifesto-share-skull');
        $('share-preview-title').textContent = title;
        $('share-preview-meta').textContent = spanish ? 'Publicado por NCC · Autor desconocido' : 'Published by NCC · Author unknown';
        openShareDestinations({ title: title + ' — Published by NCC', url: 'https://ncc.ar/manifesto/' + (spanish ? '?lang=es' : '') }, null);
    }
    async function copyShareURL(url) {
        try {
            if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); return true; }
        } catch {}
        const field = document.createElement('textarea');
        field.value = url;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
        $('share-dialog').append(field);
        field.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch {}
        field.remove();
        return copied;
    }
    async function shareToInstagram(data) {
        const copied = await copyShareURL(data.url);
        const status = $('share-status');
        status.replaceChildren(document.createTextNode(copied
            ? 'Enlace copiado. Pegalo en una historia o mensaje de Instagram.'
            : 'Seleccioná el enlace y copialo para compartirlo en Instagram.'));
        const open = document.createElement('a');
        open.className = 'instagram-share-open'; open.href = 'https://www.instagram.com/';
        open.target = '_blank'; open.rel = 'noopener noreferrer'; open.textContent = 'Abrir Instagram';
        status.append(open);
        if (!copied) $('share-link-field').select();
    }
    function openShareDestinations(data, track, selection) {
        const reportShare = destination => track ? recordAnalytics('share', track, destination) : recordManifesto('share', destination);
        const dialog = $('share-dialog'), destinations = dialog.querySelector('.destination-grid'); destinations.replaceChildren();
        const primary = dialog.querySelector('.share-link-row'); primary.replaceChildren();
        dialog.querySelector('.share-native')?.remove();
        dialog.querySelector('.ig-shortcut')?.remove();
        const field = el('input','share-link-field');
        field.id = 'share-link-field'; field.type = 'url'; field.readOnly = true; field.value = data.url;
        field.setAttribute('aria-label','Enlace del set'); field.addEventListener('click', () => field.select());
        const copy = el('button', 'share-copy-primary'); copy.type = 'button';
        const copyLabel = el('span','','Copiar enlace');
        copy.innerHTML = icon('link'); copy.append(copyLabel);
        copy.addEventListener('click', async () => {
            if (await copyShareURL(data.url)) {
                reportShare('copy');
                copyLabel.textContent = 'Copiado';
                copy.classList.add('is-copied');
                $('share-status').textContent = 'Enlace copiado.';
            } else {
                field.focus(); field.select();
                $('share-status').textContent = 'No se pudo copiar el enlace.';
            }
        });
        primary.append(field, copy);
        const canClip = track?.url && track.available !== false && window.NCCInstagram;
        function editClip(platform = 'Instagram', facebookURL, chosen = selection) {
            window.NCCInstagram.open({
                dialog, track, url:data.url, player:audio, copy:copyShareURL, platform, facebookURL, selection:chosen,
                position:currentTrack()?.key === track.key ? audio.currentTime : 0
            });
        }
        if (canClip) {
            const clip = el('button','ig-shortcut');
            clip.type = 'button';
            clip.innerHTML = icon('wave');
            clip.append(el('span','','Compartir momento · Story / Reel'));
            clip.addEventListener('click', () => editClip('Instagram / Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(data.url), selection || momentSelection(track)));
            primary.before(clip);
        }
        if (typeof navigator.share === 'function') {
            const native = el('button', 'share-native'); native.type = 'button';
            native.innerHTML = icon('share'); native.append(el('span','','Compartir desde el dispositivo'));
            native.addEventListener('click', async () => {
                try {
                    await navigator.share({ title: data.title, url: data.url });
                    if (track) recordAnalytics('share', track, 'native', false);
                    else recordManifesto('share', 'native');
                } catch (error) {
                    if (error.name !== 'AbortError') $('share-status').textContent = 'Usá Copiar para compartir el enlace.';
                }
            });
            primary.after(native);
        }
        for (const platform of [
            { id: 'whatsapp', name: 'WhatsApp', url: 'https://wa.me/?text=' + encodeURIComponent(data.title + ' ' + data.url) },
            { id: 'telegram', name: 'Telegram', url: 'https://t.me/share/url?url=' + encodeURIComponent(data.url) + '&text=' + encodeURIComponent(data.title) },
            { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/' },
            { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(data.url) },
            { id: 'twitter', name: 'X', url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(data.title) + '&url=' + encodeURIComponent(data.url) }
        ]) {
            const link = el('button', 'destination-choice'); link.type = 'button'; link.setAttribute('aria-label', `Compartir en ${platform.name}`);
            const icon = el('span', 'destination-mark');
            icon.innerHTML = sharePlatformSVG[platform.id];
            link.append(icon, el('span', 'destination-label', platform.name));
            link.addEventListener('click', () => {
                reportShare(platform.id);
                if (platform.id === 'instagram' && canClip) {
                    editClip('Instagram');
                    return;
                }
                if (platform.id !== 'instagram') {
                    window.open(platform.url, '_blank', 'noopener,noreferrer');
                    return;
                }
                shareToInstagram(data);
            });
            destinations.append(link);
        }
        $('share-status').textContent = ''; dialog.showModal();
        dialog.scrollTop = 0;
        copy.focus({preventScroll:true});
        if (canClip && selection) editClip();
    }
    function setAdminTracks(tracks) {
        adminTracks = tracks.map(track => {
            const source = playlistSources.find(source => track.key.startsWith(source.prefix));
            return source && normalizeR2Playlist({ tracks: [track] }, source)[0];
        }).filter(Boolean);
        admin = true;
        if (window.NCCStudio) rememberExclusion();
        document.body.classList.add('admin-mode');
    }
    async function loadAdmin() {
        if (window.NCCStudio) return loadCatalogue();
        try {
            const result = await request('/admin/sets');
            setAdminTracks(result.tracks);
            for (const track of adminTracks) {
                if (Number.isSafeInteger(track.playCount)) updatePlayCount(track.id, track.playCount);
            }
            renderCatalogue(); renderTracklists(); route();
        } catch (error) { showMessage(error.message); }
    }
    async function uploadSetMedia(id, kind, file) {
        const response = await fetch(`${api}/admin/sets/${id}/media/${kind}`, {
            method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file,
            signal: AbortSignal.timeout(kind === 'video' ? 15 * 60 * 1000 : 120000)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'No se pudo subir el archivo.');
        return data;
    }
    async function sendAudio(path, method, body, signal) {
        const binary = body instanceof Blob;
        const response = await fetch(api + path, {
            method, credentials: 'same-origin', signal,
            headers: { 'Content-Type': binary ? 'application/octet-stream' : 'application/json' },
            body: binary ? body : JSON.stringify(body)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
            const error = new Error(data?.error || 'No se pudo subir el audio. Revisá la conexión y la sesión.');
            error.retryable = response.status >= 500;
            throw error;
        }
        return data;
    }
    async function uploadAudio(track, file, signal, report) {
        const format = track.format.toLowerCase();
        if (!file.name.toLowerCase().endsWith('.' + format) || !file.size) throw new Error('Elegí un archivo ' + track.format + ' válido.');
        const localURL = URL.createObjectURL(file);
        let duration, peaks = null;
        try {
            report('Verificando audio…', 0);
            duration = await readAudioDuration(localURL);
            signal.throwIfAborted();
            const progress = percent => report(`Preparando forma de onda · ${percent}%`, percent);
            if (format === 'flac') {
                peaks = await analyzeFLAC({ url: localURL, size: file.size }, signal, progress);
            } else if (format === 'wav') {
                peaks = await analyzeWAV(file, signal, progress);
            } else if (file.size <= 100 * 1024 * 1024 && duration <= 900) {
                const decoded = await getWaveformAudioContext().decodeAudioData(await file.arrayBuffer());
                peaks = buildWaveformPeaks(decoded, 1400);
            }
        } finally { URL.revokeObjectURL(localURL); }
        signal.throwIfAborted();
        const path = '/admin/sets/' + track.id + '/audio';
        report('Iniciando carga…', 0);
        const { revision, partSize } = await sendAudio(path, 'POST', {
            format, size: file.size, previous: track.audioRevision || '', duration, peaks
        }, signal);
        if (!revision || !Number.isSafeInteger(partSize) || partSize <= 0) throw new Error('El servidor no pudo iniciar la carga.');
        const session = path + '/' + revision;
        let finishing = false;
        try {
            for (let start = 0, number = 1; start < file.size; start += partSize, number++) {
                const chunk = file.slice(start, start + partSize);
                for (let attempt = 0; ; attempt++) {
                    signal.throwIfAborted();
                    try {
                        await sendAudio(session + '/' + number, 'PUT', chunk, AbortSignal.any([signal, AbortSignal.timeout(600000)]));
                        break;
                    } catch (error) {
                        if (signal.aborted || attempt >= 2 || !(error.retryable || error instanceof TypeError || error.name === 'TimeoutError')) throw error;
                        report('Reintentando bloque ' + number + '…', 100 * start / file.size);
                        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
                    }
                }
                const progress = Math.floor(100 * (start + chunk.size) / file.size);
                report(`Subiendo audio · ${progress}%`, progress);
            }
            signal.throwIfAborted();
            finishing = true;
            report('Aplicando reemplazo…', 100, true);
            const result = await sendAudio(session, 'POST', undefined, AbortSignal.timeout(120000));
            if (result.replaced !== true) throw new Error('No se pudo confirmar el reemplazo.');
        } catch (error) {
            if (finishing) {
                const data = await request('/admin/sets').catch(() => null);
                if (data?.tracks?.some(item => item.id === track.id && item.audioRevision === revision)) return { audioRevision: revision, duration, peaks };
                if (!data) throw new Error('No se pudo confirmar el reemplazo. Actualizá el catálogo antes de reintentar.');
            }
            await sendAudio(session, 'DELETE', undefined, AbortSignal.timeout(10000)).catch(() => {});
            throw error;
        }
        return { audioRevision: revision, duration, peaks };
    }
    function setupAudioReplacement(editor) {
        const input = $('replacement-file'), choose = $('choose-audio'), replace = $('replace-audio'), cancel = $('cancel-audio');
        const status = $('audio-status'), progress = $('audio-progress'), close = editor.querySelector('.dialog-close');
        let controller;
        function reset() {
            input.value = ''; replace.hidden = replace.disabled = true; cancel.hidden = true; progress.hidden = true;
            $('save-set').disabled = false;
        }
        choose.addEventListener('click', () => input.click());
        input.addEventListener('change', () => {
            const file = input.files[0];
            const valid = file?.size && file.name.toLowerCase().endsWith('.' + editorTrack.format.toLowerCase());
            replace.hidden = replace.disabled = !valid; cancel.hidden = !file; $('save-set').disabled = Boolean(file);
            status.textContent = !file ? '' : valid ? `${file.name} · ${(file.size / 1e6).toFixed(1)} MB. El reemplazo es definitivo. Se conservan la ficha y las estadísticas.` : 'Elegí un archivo ' + editorTrack.format + ' válido.';
        });
        cancel.addEventListener('click', () => {
            if (controller) controller.abort();
            else { reset(); status.textContent = ''; }
        });
        editor.addEventListener('cancel', event => { if (controller) event.preventDefault(); });
        replace.addEventListener('click', async () => {
            const track = editorTrack, file = input.files[0];
            if (!track || track.available === false || !file || controller || !admin) return;
            controller = new AbortController();
            input.disabled = choose.disabled = replace.disabled = close.disabled = true;
            progress.hidden = false;
            try {
                const result = await uploadAudio(track, file, controller.signal, (message, value, finishing = false) => {
                    status.textContent = message; progress.value = value; cancel.disabled = finishing;
                });
                Object.assign(track, result, { size: file.size });
                status.textContent = 'Audio reemplazado. La ficha y las estadísticas se conservaron.';
                await loadCatalogue();
                if (!window.NCCStudio) await loadAdmin();
                reset();
            } catch (error) {
                status.textContent = controller.signal.aborted ? 'Carga cancelada.' : error.message;
                if (controller.signal.aborted) reset();
                else replace.disabled = false;
            } finally {
                controller = null; input.disabled = choose.disabled = close.disabled = cancel.disabled = false; progress.hidden = true;
            }
        });
    }
    // Manual categories are stored as the first uppercase tag in the existing set API.
    const setAlbums = [
        { id: 'PROMO MIXES', title: 'PROMO MIXES', cover: 'assets/albums/promo-mixes-banner.jpg' },
        { id: 'RAW CUTS', title: 'RAW CUTS', cover: 'assets/albums/raw-cuts-banner.jpg' },
        { id: 'DJ SETS', title: 'DJ SETS', cover: 'assets/albums/dj-sets-banner.jpg' }
    ];
    const featuredTag = 'NCC:FAVS';
    const isFeatured = track => (track.tags || []).includes(featuredTag);
    function featuredSetKeys(tracks) {
        const ranked = tracks.filter(track => track.published !== false && track.available !== false && track.key)
            .sort((a,b) => (Number(b.likes) || 0) - (Number(a.likes) || 0)
                || (Number(b.playCount) || 0) - (Number(a.playCount) || 0)
                || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)
                || String(a.key).localeCompare(String(b.key)));
        const chosen = ranked.filter(isFeatured).slice(0,5);
        for (const track of ranked) {
            if (chosen.length >= 3) break;
            if (!chosen.includes(track)) chosen.push(track);
        }
        return new Set(chosen.map(track => track.key));
    }
    function albumForSet(track) {
        const explicit = (track.tags || []).find(value => setAlbums.some(item => item.title.toLowerCase() === value.toLowerCase()));
        if (explicit) return setAlbums.find(item => item.title.toLowerCase() === explicit.toLowerCase());
        const labels = [track.name, track.slug, track.legacySlug, ...(track.tags || [])].filter(Boolean);
        const promo = labels.some(value => /\bpromo(?:\s*mix(?:es)?)?\b/i.test(value.replace(/[_-]+/g, ' ')))
            || /^side b$/i.test(track.name);
        const raw = labels.some(value => /\braw[\s_-]*cut(?:['’]?s)?(?=$|[^a-z])/i.test(value))
            || labels.includes('rorganic-mork') || /^rorganic\s*\/\s*mork$/i.test(track.name);
        return setAlbums.find(item => item.id === (promo ? 'PROMO MIXES' : raw ? 'RAW CUTS' : 'DJ SETS'));
    }
    function belongsToAlbum(track, album) {
        return albumForSet(track)?.id === album;
    }
    function albumCards(onSelect, visibleIds = null) {
        const section = el('section','ncc-albums');
        section.append(el('h3','','Álbumes'));
        const list = el('div','ncc-album-list');
        const cards = setAlbums.filter(album => !visibleIds || visibleIds.includes(album.id)).map(album => {
            const button = el('button','ncc-album-card');
            button.type = 'button'; button.value = album.id; button.setAttribute('aria-pressed','false');
            button.setAttribute('aria-controls','playlist');
            const art = el('img'); art.alt = album.title; art.loading = 'lazy'; art.src = album.cover;
            const info = el('span','ncc-album-copy');
            const count = el('small','','—');
            info.append(count);
            button.append(art,info);
            button.addEventListener('click',() => onSelect(album.id));
            list.append(button);
            return {album,button,art,count};
        });
        section.append(list);
        return {section, update(tracks, selected) {
            for (const {album,button,art,count} of cards) {
                const items = tracks.filter(track => belongsToAlbum(track,album.id));
                art.src = album.cover;
                count.textContent = items.length + (items.length === 1 ? ' set' : ' sets');
                button.setAttribute('aria-pressed',String(selected === album.id));
            }
        }};
    }
    const categories = ['DEEP', 'TECHNO'];
    const subcategories = { DEEP: ['WARM UP','LOUNGE'], TECHNO: ['RAW','GROOVY','INDUSTRIAL'] };
    const categoryLabel = value => value === 'DEEP' ? 'WARM UP' : value;
    const categoryLevel = value => ['I.', 'II.'][categories.indexOf(value)];
    const normalizeTag = value => String(value).trim().toUpperCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
    const legacyCategory = value => ['INDUSTRIAL','PEAK'].includes(value) ? 'TECHNO' : '';
    const legacyIndustrialSets = new Set(['raw-preview-001', 'rorganic-mork', 'cardu-raw-cut-01', 'promo-mix-side-b', '42wick-friends', '45percy']);
    function categoryForSet(track) {
        const tags = track.tags || [];
        if (categories.includes(tags[0])) return tags[0];
        if (legacyCategory(tags[0])) return 'TECHNO';
        const labels = tags.map(normalizeTag);
        if (labels.some(label => /^(INDUSTRIAL|INDUSTRIAL TECHNO|PEAK|RAW|GROOVY)$/.test(label))) return 'TECHNO';
        if (labels.some(label => /^(DEEP|DEEP TECHNO|LOUNGE|OPENING( SET)?|WARM ?UP|CHILL|CHILL ?OUT|AMBIENT)$/.test(label))) return 'DEEP';
        if (labels.includes('TECHNO') || labels.includes('DARK TECHNO')) return 'TECHNO';
        if (/\b(warm[ -]?up|opening|lounge)\b/i.test(track.name)) return 'DEEP';
        return 'TECHNO';
    }
    function subcategoriesForSet(track) {
        const labels = (track.tags || []).map(normalizeTag);
        return (subcategories[categoryForSet(track)] || []).filter(label => {
            if (label === 'WARM UP') return labels.some(value => /^(WARM ?UP|OPENING( SET)?)$/.test(value)) || /\b(warm[ -]?up|opening)\b/i.test(track.name);
            if (label === 'LOUNGE') return labels.includes(label) || /\blounge\b/i.test(track.name);
            if (label === 'INDUSTRIAL') return labels.includes(label) || labels.includes('INDUSTRIAL TECHNO') ||
                legacyCategory((track.tags || [])[0]) === 'TECHNO' ||
                (!categories.includes((track.tags || [])[0]) && !labels.includes('TECHNO') &&
                    (legacyIndustrialSets.has(track.slug) || legacyIndustrialSets.has(track.legacySlug)));
            return labels.includes(label);
        });
    }
    const hashtagPattern = /^#[\p{L}\p{N}_-]{1,31}$/u;
    const noHashtags = 'HASHTAGS:NONE';
    const intensityLabels = { YELLOW:'Amarillo', ORANGE:'Naranja', BLUE:'Azul' };
    const intensityTagPattern = /^INTENSITY:(YELLOW|ORANGE|BLUE)$/;
    function hashtagsForSet(track) {
        const tags = track.tags || [];
        const explicit = tags.filter(tag => hashtagPattern.test(tag));
        if (explicit.length) return [...new Set(explicit.map(tag => tag.toLowerCase()))].slice(0,3);
        if (tags.includes(noHashtags)) return [];
        return ['#' + categoryLabel(categoryForSet(track)).toLowerCase().replace(/\s+/g,'')];
    }
    function parseHashtags(value) {
        const tags = [...new Set(String(value || '').trim().split(/[\s,]+/).filter(Boolean).map(tag => '#' + tag.replace(/^#+/,'').toLowerCase()))];
        if (tags.length > 3) throw new Error('Podés mostrar hasta 3 hashtags por set.');
        if (tags.some(tag => !hashtagPattern.test(tag))) throw new Error('Cada hashtag admite letras, números, guiones y hasta 31 caracteres, sin espacios.');
        return tags.length ? tags : [noHashtags];
    }
    function intensityForSet(track) {
        return (track.tags || []).map(tag => tag.match(intensityTagPattern)).find(Boolean)?.[1] || '';
    }
    function intensityBadge(track) {
        const color = intensityForSet(track);
        if (!color) return null;
        const badge = el('span','set-intensity-dot');
        badge.dataset.intensity = color;
        badge.title = 'Intensidad: ' + intensityLabels[color];
        badge.setAttribute('role','img'); badge.setAttribute('aria-label',badge.title);
        return badge;
    }
    const bpmTagPattern = /^BPM:\s*(\d{2,3}(?:\.\d)?)(?:[-–—](\d{2,3}(?:\.\d)?))?$/i;
    // Tempos measured from the local FLAC exports, matched to the published R2 objects.
    // The API omits duration for older uploads, so use stable keys/slugs and object sizes
    // rather than waiting for audio metadata. A different size invalidates the estimate.
    const measuredTempos = [
        ['45percy','techno-freaks/#45nice-industrial.flac',365486850,'136'],
        ['42wick-friends','techno-freaks/#42wick&friends.flac',670452372,'138'],
        ['promo-mix-side-b','techno-freaks/PROMO MIX - SIDE B.flac',216936238,'134'],
        ['warm-up-promo-mix-dec-2026','techno-freaks/Warm-Up Promo Mix | Dec 2026.flac',380664908,'131.6'],
        ['rawcut12-1-fixvol','techno-freaks/rawcut12-1-fixvol.flac',199200182,'139'],
        ['cardu-raw-cut-01','techno-freaks/CARDÚ - RAW CUT 01.flac',52467639,'130'],
        ['cardu-raw-cut-00','techno-freaks/CARDÚ - RAW CUT 00.flac',96683811,'130'],
        ['rorganic-mork','techno-freaks/#32-rorganic-mork.flac',377990290,'130'],
        ['ncc003-2hs-master','techno-freaks/ncc001-testxone92-2hs_MASTER_24bit-NC edit.flac',742779082,'132.3'],
        ['raw-promo002','techno-freaks/NCC Records - Preview 002.flac',170573224,'125.3'],
        ['raw-preview-001','techno-freaks/NCC Records - RAW Preview 001.flac',286341314,'133.3']
    ];
    function explicitBpmForSet(track) {
        const match = (track.tags || []).map(tag => tag.match(bpmTagPattern)).find(Boolean);
        return match ? match[1] + (match[2] ? '–' + match[2] : '') : '';
    }
    function measuredBpmForSet(track) {
        const key = String(track.key || '').normalize('NFC');
        const slug = String(track.slug || '');
        const actualSize = Number(track.size);
        const matched = measuredTempos.find(([knownSlug,knownKey,size]) =>
            (key === knownKey || slug === knownSlug) &&
            (!Number.isFinite(actualSize) || actualSize <= 0 || actualSize === size));
        return matched?.[3] || '';
    }
    function bpmForSet(track) {
        return explicitBpmForSet(track) || measuredBpmForSet(track);
    }
    function bpmDisplayForSet(track) {
        const bpm = bpmForSet(track);
        if (!bpm) return '';
        // Round only the displayed value. Preserve the precise tag, measured value and editor data.
        const rounded = bpm.split('–').map(value => Math.round(Number(value)));
        return [...new Set(rounded)].join('–') + ' bpm';
    }
    function bpmTag(value) {
        const bpm = String(value || '').trim().replace(/\s+/g, '').replace(/,/g, '.').replace(/[–—]/g, '-');
        if (!bpm) return '';
        const match = ('BPM:' + bpm).match(bpmTagPattern);
        if (!match || +match[1] < 20 || +match[1] > 300 || (match[2] && (+match[2] < +match[1] || +match[2] > 300))) throw new Error('Ingresá un BPM o rango válido, por ejemplo 128 o 125–132.');
        return 'BPM:' + match[1] + (match[2] ? '-' + match[2] : '');
    }
    function refreshSubcategoryEditor(track, chosen) {
        const host = $('edit-subcategories');
        if (!host) return;
        host.replaceChildren();
        const category = $('edit-category').value || categoryForSet(track);
        for (const label of subcategories[category] || []) {
            const item = el('label','edit-subcategory');
            const box = el('input'); box.type = 'checkbox'; box.value = label; box.checked = chosen.includes(label);
            item.append(box, el('span','',label));
            host.append(item);
        }
    }
    function editorTags(value, category, album, bpm, subgenres, hashtags, intensity, featured) {
        let tags = value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean);
        if (album !== undefined) {
            tags = tags.filter(tag => !setAlbums.some(item => item.title.toLowerCase() === tag.toLowerCase()));
            const selection = setAlbums.find(item => item.id === album);
            if (selection) tags.unshift(selection.title);
        }
        if (subgenres !== undefined) {
            const labels = category ? subcategories[category] : Object.values(subcategories).flat();
            tags = tags.filter(tag => !labels.includes(normalizeTag(tag)));
            tags.push(...subgenres.filter(label => labels.includes(label)));
        }
        if (bpm !== undefined) {
            tags = tags.filter(tag => !bpmTagPattern.test(tag));
            const value = bpmTag(bpm);
            if (value) tags.push(value);
        }
        if (hashtags !== undefined) {
            tags = tags.filter(tag => !hashtagPattern.test(tag) && tag !== noHashtags);
            tags.push(...parseHashtags(hashtags));
        }
        if (intensity !== undefined) {
            tags = tags.filter(tag => !intensityTagPattern.test(tag));
            if (intensity && Object.hasOwn(intensityLabels,intensity)) tags.push('INTENSITY:' + intensity);
        }
        if (featured !== undefined) {
            tags = tags.filter(tag => tag !== featuredTag);
            if (featured) tags.push(featuredTag);
        }
        if (categories.includes(category)) tags.unshift(category);
        const unique = [...new Set(tags)];
        if (unique.length > 12) throw new Error('Se admiten hasta 12 etiquetas, incluida la categoría.');
        return unique;
    }
    function editSet(track) {
        editorTrack = { ...(adminTracks.find(item => item.id === track.id) || track) };
        $('edit-cover-preview').src = editorTrack.animationPosterUrl || editorTrack.cover || 'assets/social/calavera-metalica.webp';
        $('edit-current-name').textContent = editorTrack.name;
        $('edit-current-format').textContent = [editorTrack.format, Number.isSafeInteger(editorTrack.playCount) ? editorTrack.playCount + ' reproducciones' : 'Reproducciones —'].filter(Boolean).join(' · ');
        $('edit-title').value = editorTrack.name; $('edit-date').value = editorTrack.date || '';
        $('edit-slug').value = editorTrack.slug || '';
        const tags = [...(editorTrack.tags || [])];
        $('edit-category').value = categories.includes(tags[0]) ? tags.shift() : legacyCategory(tags[0]);
        $('edit-category').options[0].textContent = 'Automática · ' + categoryLabel(categoryForSet({ ...editorTrack, tags }));
        const album = albumForSet(editorTrack);
        $('edit-album').value = album?.id || '';
        $('edit-bpm').value = bpmForSet(editorTrack);
        $('edit-hashtags').value = hashtagsForSet(editorTrack).join(' ');
        $('edit-intensity').value = intensityForSet(editorTrack);
        $('edit-intensity').dataset.intensity = intensityForSet(editorTrack);
        $('edit-featured').checked = isFeatured(editorTrack);
        refreshSubcategoryEditor(editorTrack, subcategoriesForSet(editorTrack));
        $('edit-tags').value = tags.filter(tag => !bpmTagPattern.test(tag) && !hashtagPattern.test(tag) && tag !== noHashtags && tag !== featuredTag && !intensityTagPattern.test(tag) && !(subcategories[categoryForSet(editorTrack)] || []).includes(normalizeTag(tag)) && !setAlbums.some(item => item.title.toLowerCase() === tag.toLowerCase())).join(', ');
        $('edit-notes').value = editorTrack.notes || '';
        $('edit-tracklist').value = editorTrack.tracklist.join('\n'); $('edit-published').checked = editorTrack.published;
        $('edit-animation-poster').value = ''; $('edit-animation-video').value = '';
        $('edit-animation-poster-default').checked = !editorTrack.animationPosterKey;
        $('edit-animation-video-default').checked = !editorTrack.animationVideoKey;
        $('edit-animation-poster-state').textContent = editorTrack.animationPosterKey ? 'Imagen personalizada actual' : 'Imagen predeterminada';
        $('edit-animation-video-state').textContent = editorTrack.animationVideoKey ? 'Video personalizado actual' : 'Video predeterminado';
        const editor = $('edit-dialog');
        const archived = editorTrack.available === false;
        editorTrack.format ||= editorTrack.key.split('.').pop().toUpperCase();
        $('choose-audio').disabled = archived;
        $('replacement-file').accept = '.' + editorTrack.format.toLowerCase();
        $('replacement-file').disabled = archived;
        $('replacement-file').value = ''; $('audio-status').textContent = '';
        $('replace-audio').hidden = $('replace-audio').disabled = true;
        $('cancel-audio').hidden = $('audio-progress').hidden = true; $('save-set').disabled = false;
        $('edit-audio').textContent = archived ? 'Set archivado. No hay audio disponible para reemplazar.'
            : editorTrack.key.split('/').pop() + ' · Elegí otro archivo ' + editorTrack.format + '.';
        $('edit-status').textContent = '';
        for (const id of ['edit-tracklist-section', 'edit-media-section', 'edit-audio-section', 'edit-advanced-section']) $(id).open = false;
        editor.showModal();
        editor.scrollTop = 0;
    }
    async function saveSet(event) {
        event.preventDefault(); if (!editorTrack || $('save-set').disabled) return;
        const button = $('save-set'); button.disabled = $('choose-audio').disabled = true; $('edit-status').textContent = 'Guardando…';
        try {
            const hashtagValue = $('edit-hashtags').value;
            const hadHashtags = (editorTrack.tags || []).some(tag => hashtagPattern.test(tag) || tag === noHashtags);
            const keepAutomaticHashtag = !hadHashtags && hashtagValue.trim() === hashtagsForSet(editorTrack).join(' ');
            const tags = editorTags($('edit-tags').value, $('edit-category').value, $('edit-album').value, $('edit-bpm').value, [...$('edit-subcategories').querySelectorAll('input:checked')].map(input => input.value), keepAutomaticHashtag ? undefined : hashtagValue, $('edit-intensity').value, $('edit-featured').checked);
            if ($('edit-featured').checked && $('edit-published').checked && editorTrack.available !== false) {
                const catalogue = adminTracks.length ? adminTracks : allKnownTracks();
                const others = catalogue.filter(track => track.id !== editorTrack.id && track.published !== false && track.available !== false && isFeatured(track));
                if (others.length >= 5 && !isFeatured(editorTrack)) throw new Error('FAVS admite hasta 5 sets. Quitá uno antes de agregar otro.');
                if (others.length >= 5 && editorTrack.published === false) throw new Error('FAVS admite hasta 5 sets publicados. Quitá uno antes de publicar este.');
            }
            const posterFile = $('edit-animation-poster-default').checked ? null : $('edit-animation-poster').files[0];
            const videoFile = $('edit-animation-video-default').checked ? null : $('edit-animation-video').files[0];
            if (posterFile && (posterFile.type !== 'image/png' || posterFile.size > 5 * 1024 * 1024)) throw new Error('Elegí una imagen PNG de hasta 5 MB.');
            if (videoFile && (videoFile.type !== 'video/mp4' || videoFile.size > maxSetVideoMB * 1_000_000)) throw new Error(`Elegí un video MP4 de hasta ${maxSetVideoMB} MB.`);
            let animationPosterKey = $('edit-animation-poster-default').checked ? '' : editorTrack.animationPosterKey || '';
            let animationVideoKey = $('edit-animation-video-default').checked ? '' : editorTrack.animationVideoKey || '';
            if (posterFile) { $('edit-status').textContent = 'Subiendo imagen…'; animationPosterKey = (await uploadSetMedia(editorTrack.id, 'poster', posterFile)).key; }
            if (videoFile) { $('edit-status').textContent = 'Subiendo video…'; animationVideoKey = (await uploadSetMedia(editorTrack.id, 'video', videoFile)).key; }
            if (editorTrack.available && editorTrack.format === 'FLAC' && !editorTrack.peaks?.length) {
                editorTrack.peaks = await analyzeFLAC(editorTrack, undefined, progress => { $('edit-status').textContent = `Preparando waveform… ${progress}%`; });
            }
            $('edit-status').textContent = 'Guardando…';
            const slug = $('edit-slug').value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const notes = $('edit-notes').value.trim();
            const tracklist = $('edit-tracklist').value.split('\n').map(line => line.trim()).filter(Boolean);
            if (notes && editorTrack.supportsNotes === false) {
                for (const chunk of notes.match(/[\s\S]{1,490}/gu)) tracklist.push('[NCC:notes:v1] ' + chunk);
                if (tracklist.length > 500) throw new Error('El texto y las pistas superan el límite del servidor.');
            }
            await request('/admin/sets/' + editorTrack.id, { method: 'PUT', body: JSON.stringify({ title: $('edit-title').value, slug, date: $('edit-date').value, tags, sortOrder: editorTrack.sortOrder, notes, tracklist, animationPosterKey, animationVideoKey, published: $('edit-published').checked, version: editorTrack.version, peaks: editorTrack.peaks }) });
            $('edit-dialog').close(); await loadCatalogue(); if (!window.NCCStudio) await loadAdmin(); showMessage('Set guardado.');
        } catch (error) { $('edit-status').textContent = error.message; }
        finally { button.disabled = false; $('choose-audio').disabled = editorTrack.available === false; }
    }
    async function moveSet(track, direction) {
        if (!admin || reordering || ![-1, 1].includes(direction)) return;
        const playlist = getPlaylistById(track.playlistId);
        const from = playlist?.tracks.findIndex(item => item.id === track.id) ?? -1;
        const to = from + direction;
        if (!playlist || from < 0 || to < 0 || to >= playlist.tracks.length) return;
        reordering = true;
        [playlist.tracks[from], playlist.tracks[to]] = [playlist.tracks[to], playlist.tracks[from]];
        renderCatalogue(); showMessage('Guardando el nuevo orden…');
        try {
            await request('/admin/order', { method: 'PUT', body: JSON.stringify({ ids: playlist.tracks.map(item => item.id) }) });
            await loadCatalogue(); if (!window.NCCStudio) await loadAdmin(); showMessage('Orden guardado.');
        } catch (error) {
            [playlist.tracks[from], playlist.tracks[to]] = [playlist.tracks[to], playlist.tracks[from]];
            renderCatalogue(); showMessage(error.message);
        } finally { reordering = false; }
    }
    async function exportSets() {
        try {
            const data = await request('/admin/export'); const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            const link = el('a'); link.href = url; link.download = 'ncc-contenido-' + new Date().toISOString().slice(0, 10) + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) { showMessage(error.message); }
    }
    async function showModeration() {
        const dialog = $('moderation-dialog'), root = $('moderation-list');
        root.replaceChildren(el('p', 'empty-state', 'Cargando comentarios…'));
        if (!dialog.open) dialog.showModal();
        try {
            const { comments } = await request('/admin/comments');
            root.replaceChildren();
            if (!comments.length) { root.append(el('p', 'empty-state', 'Todavía no hay comentarios para moderar.')); return; }
            for (const comment of comments) {
                const card = el('article', 'moderation-card' + (comment.hidden ? ' is-hidden' : ''));
                const setName = adminTracks.find(track => track.id === comment.setId)?.name || comment.setId;
                const heading = el('div', 'moderation-card-heading'); heading.append(el('strong', '', comment.author || 'AnonymousFreak'), el('span', '', setName));
                const meta = el('p', 'moderation-meta', [commentDate(comment.createdAt), Number.isFinite(Number(comment.positionSeconds)) ? formatTime(Number(comment.positionSeconds)) : ''].filter(Boolean).join(' · '));
                const controls = el('div', 'moderation-actions');
                const visibility = el('button', 'edit-set', comment.hidden ? 'Volver a mostrar' : 'Ocultar'); visibility.type = 'button';
                visibility.addEventListener('click', async () => {
                    visibility.disabled = true;
                    try { await request('/admin/comments/' + comment.id, { method: 'PUT', body: JSON.stringify({ hidden: !comment.hidden }) }); window.NCCSkins?.refreshComments?.(); await showModeration(); }
                    catch (error) { showMessage(error.message); visibility.disabled = false; }
                });
                const remove = el('button', 'edit-set moderation-delete', 'Eliminar'); remove.type = 'button';
                remove.addEventListener('click', async () => {
                    if (!confirm('¿Eliminar este comentario de forma permanente?')) return;
                    remove.disabled = true;
                    try { await request('/admin/comments/' + comment.id, { method: 'DELETE' }); window.NCCSkins?.refreshComments?.(); await showModeration(); }
                    catch (error) { showMessage(error.message); remove.disabled = false; }
                });
                controls.append(visibility, remove); card.append(heading, meta, el('p', 'moderation-body', comment.body), controls); root.append(card);
            }
        } catch (error) { root.replaceChildren(el('p', 'empty-state', error.message)); }
    }
    let dashboard;
    async function showAnalytics() {
        if (!admin) return;
        try {
            const { createDashboard } = await import('/js/analytics.js?v=20261231insights');
            dashboard ??= createDashboard(makeDialog('analytics-dialog', 'Métricas de la web'), request);
            dashboard.open(adminTracks);
        } catch { showMessage('No se pudo abrir el panel de métricas. Volvé a intentarlo.'); }
    }
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('[data-like-manifesto]').forEach(button => button.addEventListener('click', () => toggleLike(manifesto)));
        document.querySelectorAll('[data-manifesto-lang]').forEach(button => button.addEventListener('click', () => {
            if (manifestoLanguage) updateManifesto(true);
        }));
        document.querySelectorAll('[data-share-manifesto]').forEach(button => button.addEventListener('click', shareManifesto));
        const share = action('Compartir set actual', 'share', () => shareSet(currentTrack())); share.id = 'player-share'; document.querySelector('.player-preferences').append(share);
        $('track-name').addEventListener('click', event => openNowPlayer(event.currentTarget));
        $('now-cover').addEventListener('click', event => openNowPlayer(event.currentTarget));
        $('now-cover').addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); openNowPlayer(event.currentTarget); } });
        $('now-info').addEventListener('click', event => { if (!event.target.closest('#track-name')) openNowPlayer(event.currentTarget); });
        $('expand-player').addEventListener('click', event => openNowPlayer(event.currentTarget));
        const miniPlayer = document.querySelector('.player-dock');
        miniPlayer.addEventListener('click', event => {
            if (event.target.closest('.now-info, .now-cover, button, a, input, label, canvas, .waveform-panel')) return;
            openNowPlayer(miniPlayer);
        });
        const expandedPlayer = $('now-player'), expandedBackdrop = $('now-player-backdrop');
        let swipe = null, suppressExpandedClick = false, expandedClickStart = null;
        let swipeTimer = null, dismissing = false;
        resetNowPlayerSwipe = () => {
            clearTimeout(swipeTimer); swipeTimer = null;
            swipe = null; dismissing = false;
            expandedPlayer.classList.remove('is-dragging');
            expandedPlayer.style.removeProperty('transform');
            expandedPlayer.style.removeProperty('transition');
            expandedBackdrop.style.removeProperty('opacity');
        };
        const resetSwipe = () => {
            swipe = null;
            expandedPlayer.style.transition = 'transform .18s ease-out';
            expandedPlayer.style.transform = 'translateY(0)';
            expandedBackdrop.style.removeProperty('opacity');
            swipeTimer = setTimeout(resetNowPlayerSwipe, 180);
        };
        const beginSwipe = (id, x, y, target) => {
            if (dismissing) return;
            suppressExpandedClick = false;
            expandedClickStart = { x, y };
            resetNowPlayerSwipe();
            if (!nowPlayerOpen || !matchMedia('(max-width: 760px)').matches) return;
            const handle = target.closest('#now-player-close');
            if (!handle && expandedPlayer.scrollTop > 1) return;
            // The artwork is also a play button: taps play, downward drags minimize.
            if (!handle && !target.closest('#expanded-skull-toggle') && target.closest('button, input, textarea, select, canvas, a, label, [contenteditable]')) return;
            swipe = { id, x, y, offset: 0, dragging: false, startedAt: performance.now(), movedAt: 0 };
        };
        const moveSwipe = (id, x, y, event) => {
            if (!swipe || id !== swipe.id) return;
            const dx = x - swipe.x, dy = y - swipe.y;
            if (!swipe.dragging) {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                // Commit to native scrolling or horizontal gestures for this touch.
                if (dy < 0 || Math.abs(dx) > dy || !event.cancelable) { swipe = null; return; }
                swipe.dragging = true; expandedPlayer.classList.add('is-dragging');
                // Keep the entrance animation disabled until the panel closes.
                expandedPlayer.style.animation = 'none';
                expandedPlayer.style.transition = 'none';
                if (id !== 'touch') expandedPlayer.setPointerCapture(id);
            }
            if (event.cancelable) event.preventDefault();
            swipe.offset = Math.max(0, dy);
            swipe.movedAt = performance.now();
            expandedPlayer.style.transform = `translateY(${swipe.offset}px)`;
            expandedBackdrop.style.opacity = String(Math.max(0, 1 - swipe.offset / expandedPlayer.clientHeight));
        };
        const finishSwipe = (id, cancelled = false) => {
            if (!swipe || id !== swipe.id) return;
            const { offset, dragging, startedAt, movedAt } = swipe;
            if (id !== 'touch' && expandedPlayer.hasPointerCapture(id)) expandedPlayer.releasePointerCapture(id);
            if (!dragging) { swipe = null; return; }
            suppressExpandedClick = true;
            const now = performance.now();
            const quickFlick = offset >= 24 && offset / Math.max(1, movedAt - startedAt) >= .45 && now - movedAt < 100;
            const distance = Math.min(72, Math.max(48, expandedPlayer.clientHeight * .08));
            if (!cancelled && (offset >= distance || quickFlick)) {
                swipe = null; dismissing = true;
                const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
                expandedPlayer.style.transition = reducedMotion ? 'none' : 'transform .18s ease-out';
                expandedPlayer.style.transform = `translateY(${expandedPlayer.clientHeight}px)`;
                expandedBackdrop.style.opacity = '0';
                swipeTimer = setTimeout(closeNowPlayer, reducedMotion ? 0 : 180);
            } else resetSwipe();
        };
        expandedPlayer.addEventListener('pointerdown', event => {
            if (event.pointerType !== 'touch' && event.isPrimary && event.button === 0) beginSwipe(event.pointerId, event.clientX, event.clientY, event.target);
        });
        expandedPlayer.addEventListener('pointermove', event => {
            if (event.pointerType !== 'touch') moveSwipe(event.pointerId, event.clientX, event.clientY, event);
        }, { passive: false });
        expandedPlayer.addEventListener('pointerup', event => finishSwipe(event.pointerId));
        expandedPlayer.addEventListener('pointercancel', event => finishSwipe(event.pointerId, true));
        expandedPlayer.addEventListener('touchstart', event => {
            if (event.touches.length === 1) {
                beginSwipe('touch', event.touches[0].clientX, event.touches[0].clientY, event.target);
            } else finishSwipe('touch', true);
        }, { passive: true });
        expandedPlayer.addEventListener('touchmove', event => {
            if (event.touches.length === 1) moveSwipe('touch', event.touches[0].clientX, event.touches[0].clientY, event);
        }, { passive: false });
        expandedPlayer.addEventListener('touchend', () => finishSwipe('touch'));
        expandedPlayer.addEventListener('touchcancel', () => finishSwipe('touch', true));
        // Capture the synthetic click before it can toggle playback on the artwork.
        expandedPlayer.addEventListener('click', event => {
            const moved = expandedClickStart && event.detail !== 0
                ? Math.hypot(event.clientX - expandedClickStart.x, event.clientY - expandedClickStart.y) : 0;
            expandedClickStart = null;
            if (dismissing || (event.detail !== 0 && (suppressExpandedClick || moved > 8))) {
                event.preventDefault(); event.stopImmediatePropagation();
                suppressExpandedClick = false;
            }
        }, true);
        expandedPlayer.addEventListener('click', event => {
            if (event.target.closest('.now-player-tracklist, .now-player-community, .expanded-waveform, .now-player-actions, button, input, textarea, canvas, a, label')) return;
            closeNowPlayer();
        });
        $('now-player-backdrop').addEventListener('click', closeNowPlayer);
        $('now-player-close').addEventListener('click', closeNowPlayer);
        $('expanded-like').addEventListener('click', () => toggleLike(activeCommunityTrack() || currentTrack()));
        $('expanded-share').addEventListener('click', () => shareSet(activeCommunityTrack() || currentTrack()));
        $('expanded-skull-toggle').addEventListener('click', () => playSet(nowPlayerTrack || currentTrack()));
        $('tracklist-scroll').addEventListener('click', () => {
            const player = $('now-player');
            const target = $('expanded-tracklist-title');
            const destination = player.scrollTop + target.getBoundingClientRect().top - player.getBoundingClientRect().top - 18;
            const start = player.scrollTop;
            const distance = Math.max(0, destination) - start;
            const startedAt = performance.now();
            const animate = now => {
                const progress = Math.min((now - startedAt) / 420, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                player.scrollTop = start + distance * eased;
                if (progress < 1) requestAnimationFrame(animate);
            };
            requestAnimationFrame(animate);
        });
        $('community-toggle').addEventListener('click', () => setCommunityExpanded($('community-toggle').getAttribute('aria-expanded') !== 'true'));
        initCommentReactions();
        document.addEventListener('ncc:comment-position', event => selectCommentPosition(event.detail?.seconds));
        $('comment-form').addEventListener('submit', submitComment);
        $('comment-body').addEventListener('input', event => { $('comment-count').textContent = `${event.target.value.length}/280`; });
        try {
            const savedCommentName = localStorage.getItem('ncc-comment-name-v1') || '';
            $('comment-name').value = savedCommentName === 'AnonymousFreak' ? '' : savedCommentName;
        } catch { $('comment-name').value = ''; }
        for (const eventName of ['play', 'pause', 'playing', 'waiting', 'timeupdate', 'loadedmetadata', 'durationchange']) audio.addEventListener(eventName, syncNowPlayer);
        audio.addEventListener('playing', trackPlayback);
        audio.addEventListener('ended', trackEnd);
        audio.addEventListener('timeupdate', sampleListening);
        for (const event of ['seeking','pause','waiting','ended','emptied']) audio.addEventListener(event, resetListeningSample);
        document.addEventListener('keydown', event => { if (event.key === 'Escape' && nowPlayerOpen && !document.querySelector('dialog[open]')) { event.preventDefault(); closeNowPlayer(); } });
        document.querySelectorAll('a[href^="#"]').forEach(link => link.addEventListener('click', event => {
            if (link.classList.contains('skip-link')) return;
            event.preventDefault(); navigate('/' + link.getAttribute('href'));
        }));
        window.addEventListener('popstate', onPlayerHistoryChange);
        const sharing = makeDialog('share-dialog', 'Compartir'); sharing.classList.add('share-dialog');
        const preview = el('section', 'share-preview'); preview.setAttribute('aria-label', 'Vista previa del set');
        const cover = el('img', 'share-preview-cover'); cover.id = 'share-preview-cover'; cover.alt = '';
        const previewBody = el('div', 'share-preview-body');
        const previewTitle = el('strong', 'share-preview-title'); previewTitle.id = 'share-preview-title';
        const previewMeta = el('span','share-preview-meta'); previewMeta.id = 'share-preview-meta';
        previewBody.append(previewTitle, previewMeta); preview.append(cover, previewBody); sharing.append(preview);
        const status = el('p'); status.id = 'share-status'; status.setAttribute('role', 'status');
        const shareHeading = el('p', 'share-section-label', 'Compartir en');
        sharing.append(el('div','share-link-row'), status, shareHeading, el('div', 'destination-grid'));
        const moderationDialog = makeDialog('moderation-dialog', 'Moderar comentarios'); const moderationList = el('div', 'moderation-list'); moderationList.id = 'moderation-list'; moderationDialog.append(moderationList);
        const editor = makeDialog('edit-dialog', 'Editar ficha');
        editor.classList.add('set-editor');
        const identity = el('div','editor-identity');
        identity.innerHTML = '<img id="edit-cover-preview" alt=""><div><strong id="edit-current-name"></strong><span id="edit-current-format"></span></div>';
        editor.append(identity);
        const replacement = el('section'); replacement.id = 'audio-replacement';
        replacement.innerHTML = `<button type="button" class="primary-button" id="choose-audio" aria-describedby="edit-audio">${icon('wave')}Reemplazar audio</button>
            <input id="replacement-file" type="file" aria-label="Archivo corregido" hidden>
            <p class="audio-reference" id="edit-audio"></p>
            <progress id="audio-progress" aria-label="Progreso del reemplazo" max="100" hidden></progress>
            <p role="status" id="audio-status"></p>
            <div class="audio-actions"><button type="button" class="primary-button" id="replace-audio" disabled hidden>Confirmar reemplazo</button>
            <button type="button" class="edit-set" id="cancel-audio" hidden>Cancelar</button></div>`;
        const form = el('form', 'set-form');
        form.innerHTML = `
            <section class="editor-quick" aria-label="Datos del set">
                <label for="edit-title">Nombre del set</label>
                <input id="edit-title" required maxlength="240">
                <div class="editor-field-grid">
                    <div><label for="edit-category">Categoría</label><select id="edit-category"><option value="">Automática</option></select></div>
                    <div><label for="edit-album">Álbum</label><select id="edit-album"><option value="">Automático</option><option value="PROMO MIXES">PROMO MIXES</option><option value="RAW CUTS">RAW CUTS</option><option value="DJ SETS">DJ SETS</option></select></div>
                    <div><label for="edit-date">Fecha</label><input id="edit-date" type="date"></div>
                    <div><label for="edit-bpm">BPM</label><input id="edit-bpm" maxlength="16" placeholder="128 o 125–132" autocomplete="off"></div>
                </div>
                <fieldset class="edit-subcategory-field"><legend>Subcategorías</legend><div id="edit-subcategories"></div></fieldset>
                <label for="edit-hashtags">Hashtags · hasta 3</label>
                <input id="edit-hashtags" maxlength="100" placeholder="#techno #groovy #dark" autocomplete="off">
                <div class="editor-field-grid editor-last-row">
                    <div><label for="edit-intensity">Intensidad</label><select id="edit-intensity"><option value="">Sin color</option><option value="YELLOW">Amarillo</option><option value="ORANGE">Naranja</option><option value="BLUE">Azul</option></select></div>
                    <div class="editor-toggles"><label class="published-label"><input type="checkbox" id="edit-published"> Publicado</label><label class="published-label" title="Destacar este set en FAVS (máximo 5)"><input type="checkbox" id="edit-featured"> FAVS</label></div>
                </div>
            </section>
            <details class="editor-fold" id="edit-tracklist-section">
                <summary>Tracklist y descripción</summary>
                <div class="editor-fold-body">
                    <label for="edit-tracklist">Tracklist · una pista por línea</label>
                    <textarea id="edit-tracklist" rows="6"></textarea>
                    <label for="edit-notes">Texto y contacto · opcional</label>
                    <textarea id="edit-notes" rows="4" maxlength="4000" placeholder="Descripción, créditos o contacto. Se muestra debajo del tracklist, sin numeración."></textarea>
                    <button type="button" class="track-action" id="insert-contact">Agregar contacto y redes</button>
                </div>
            </details>
            <details class="editor-fold" id="edit-media-section">
                <summary>Portada y animación</summary>
                <div class="editor-fold-body">
                    <fieldset class="set-media-editor">
                        <legend class="sr-only">Imagen del reproductor ampliado</legend>
                        <div class="set-media-field"><label for="edit-animation-poster">Imagen fija · PNG</label><span id="edit-animation-poster-state"></span><input id="edit-animation-poster" type="file" accept="image/png"><label class="set-media-default"><input type="checkbox" id="edit-animation-poster-default"> Usar imagen predeterminada</label></div>
                        <div class="set-media-field"><label for="edit-animation-video">Animación al reproducir · MP4</label><span id="edit-animation-video-state"></span><input id="edit-animation-video" type="file" accept="video/mp4"><label class="set-media-default"><input type="checkbox" id="edit-animation-video-default"> Usar video predeterminado</label></div>
                    </fieldset>
                </div>
            </details>
            <details class="editor-fold" id="edit-audio-section"><summary>Reemplazar audio</summary></details>
            <details class="editor-fold" id="edit-advanced-section">
                <summary>Enlace y etiquetas internas</summary>
                <div class="editor-fold-body">
                    <label for="edit-slug">Enlace corto · ncc.ar/set/</label>
                    <input id="edit-slug" required minlength="3" maxlength="80" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" spellcheck="false" autocomplete="off" placeholder="preview-002">
                    <p class="slug-help">Los enlaces anteriores redirigen al nuevo. Usá minúsculas, números y guiones.</p>
                    <label for="edit-tags">Etiquetas internas · separadas por comas</label>
                    <input id="edit-tags" maxlength="400" placeholder="techno, live, warehouse">
                </div>
            </details>
            <footer class="editor-footer"><p id="edit-status" role="status"></p><button id="save-set" class="primary-button" type="submit">Guardar cambios</button></footer>`;
        form.querySelector('#edit-audio-section').append(replacement);
        form.addEventListener('invalid', event => {
            const section = event.target.closest('details');
            if (section) section.open = true;
        }, true);
        for (const kind of ['poster', 'video']) {
            const file = form.querySelector(`#edit-animation-${kind}`), useDefault = form.querySelector(`#edit-animation-${kind}-default`), state = form.querySelector(`#edit-animation-${kind}-state`);
            file.addEventListener('change', () => { if (file.files.length) { useDefault.checked = false; state.textContent = 'Nuevo archivo seleccionado'; } });
            useDefault.addEventListener('change', () => {
                if (useDefault.checked) { file.value = ''; state.textContent = kind === 'poster' ? 'Imagen predeterminada' : 'Video predeterminado'; }
                else state.textContent = editorTrack?.[kind === 'poster' ? 'animationPosterKey' : 'animationVideoKey'] ? `${kind === 'poster' ? 'Imagen' : 'Video'} personalizado actual` : 'Elegí un archivo para personalizar';
            });
        }
        form.querySelector('#insert-contact').addEventListener('click', () => {
            const field = $('edit-notes');
            const email = document.querySelector('.about-section .booking-link strong')?.textContent.trim() || 'zara@ncc.ar';
            const contact = [
                'Booking & contact · ' + email,
                ...['Instagram', 'SoundCloud'].map(name => document.querySelector('.social-btn[aria-label="' + name + '"]')?.href).filter(Boolean)
            ].join('\n');
            if (!field.value.includes(contact)) {
                const next = [field.value.trimEnd(), contact].filter(Boolean).join('\n\n');
                if (next.length > field.maxLength) {
                    $('edit-status').textContent = 'El contacto supera el límite de 4000 caracteres. Acortá el texto.';
                    return;
                }
                field.value = next;
            }
            $('edit-status').textContent = '';
            field.focus();
        });
        for (const category of categories) form.querySelector('#edit-category').add(new Option(categoryLabel(category), category));
        form.querySelector('#edit-intensity').addEventListener('change', event => { event.target.dataset.intensity = event.target.value; });
        form.querySelector('#edit-category').addEventListener('change', () => {
            const chosen = [...$('edit-subcategories').querySelectorAll('input:checked')].map(input => input.value);
            refreshSubcategoryEditor(editorTrack, chosen);
        });
        form.addEventListener('submit', saveSet); editor.append(form); setupAudioReplacement(editor);
        $('admin-entry').addEventListener('click', async () => {
            if (admin) { navigate('/#control'); return; }
            sessionCheck = null;
            if (!await checkSession()) { location.href = api + '/admin/login'; return; }
            await loadAdmin();
            if (admin) navigate('/#control');
        });
        $('matrix-admin').addEventListener('click', () => { if (admin) navigate('/#control'); });
        if (!window.NCCStudio) checkSession().then(active => { if (active) loadAdmin(); });
        else if (window.NCCStudio.editing) window.NCCStudio.connect({ showAnalytics, showModeration, exportSets, loadAdmin });
        window.addEventListener('storage', event => {
            if (event.key !== 'ncc-public-likes-v1') return;
            try { socialLikes = new Set(JSON.parse(event.newValue || '[]')); } catch { return; }
            syncSocial();
            if (manifestoLanguage) loadManifestoLikes();
        });
    });
    window.NCCSets = { categories, subcategories, subcategoriesForSet, bpmForSet, bpmDisplayForSet, hashtagsForSet, intensityForSet, intensityBadge, categoryLevel, categoryLabel, categoryForSet, setAlbums, belongsToAlbum, albumForSet, albumCards, featuredSetKeys, open: openSet, toggleLike, favoriteChanged, share: shareSet, expand: openNowPlayer, collapse: closeNowPlayer, isAdmin: () => admin, excludeTraffic, edit: editSet, editAction, playCountBadge, move: moveSet };
})();
