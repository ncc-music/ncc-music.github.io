// A separate media element keeps clip seeking and recording off the main player's timeline.
(() => {
    const recommended = 20, minimum = 15, maximum = 60, presetLengths = [20,45,60];
    function clipLength(requested, duration) {
        const max = Math.min(maximum, Math.floor(duration));
        if (!Number.isFinite(max) || max < minimum) return 0;
        const value = Number.isFinite(requested) ? Math.round(requested) : recommended;
        return Math.min(max, Math.max(minimum, value));
    }
    const clampStart = (value, duration, seconds = recommended) => Math.max(0, Math.min(value, Math.max(0, Math.floor(duration - seconds))));
    const time = value => {
        const n = Math.max(0, Math.floor(value));
        return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
            .slice(n >= 3600 ? 0 : 1).map(v => String(v).padStart(2, '0')).join(':');
    };
    function parseTime(text) {
        const fields = text.trim().split(':');
        if (fields.length > 3 || fields.some((s,i) => !/^\d{1,5}$/.test(s) || (i && +s > 59))) return null;
        return fields.reduce((n,s) => n * 60 + Number(s),0);
    }
    function recordingType() {
        if (!window.MediaRecorder?.isTypeSupported) return '';
        return ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus']
            .find(type => MediaRecorder.isTypeSupported(type)) || '';
    }
    // Skip the video payload so a longer reel doesn't require a second copy in RAM.
    async function checkAudio(file) {
        for (let offset=0; offset+8<=file.size;) {
            const view = new DataView(await file.slice(offset,offset+16).arrayBuffer());
            let size = view.getUint32(0);
            if (size === 1) size = Number(view.getBigUint64(8));
            if (!size) size = file.size-offset;
            if (size < 8 || size > file.size-offset) return false;
            if (view.getUint32(4) === 0x6d6f6f76) { // moov
                return hasAacTrack(await file.slice(offset,offset+size).arrayBuffer());
            }
            offset += size;
        }
        return false;
    }
    // Read the sample descriptions, not arbitrary bytes in the compressed frames.
    function hasAacTrack(buffer) {
        const view = new DataView(buffer);
        const path = ['moov','trak','mdia','minf','stbl','stsd','mp4a'];
        function scan(start, end, depth) {
            for (let i=start; i+8<=end;) {
                let size = view.getUint32(i), header = 8;
                const type = String.fromCharCode(...new Uint8Array(buffer,i+4,4));
                if (size === 1) {
                    if (i+16 > end) return false;
                    size = Number(view.getBigUint64(i+8)); header = 16;
                }
                if (!size) size = end-i;
                if (size < header || i+size > end) return false;
                if (type === path[depth]) {
                    if (type === 'mp4a') return size >= header+28;
                    if (scan(i+header+(type === 'stsd' ? 8 : 0), i+size, depth+1)) return true;
                }
                i += size;
            }
            return false;
        }
        return scan(0,buffer.byteLength,0);
    }
    const inks = {ncc:'#86a969', mustard:'#bf9e53'};
    const layouts = {cover:'COVER',noir:'NOIR',signal:'SIGNAL',archive:'ARCHIVE',paper:'PAPER',club:'CLUB'};
    const safeLayout = value => Object.hasOwn(layouts,value) ? value : 'cover';

    // Choose a balanced line break without ever truncating the set name.
    function titleLines(ctx, name, width) {
        const title = name.trim().toUpperCase().replace(/\s+/g,' ');
        const measure = text => ctx.measureText(text).width;
        if (measure(title) <= width) return [title];
        const words = title.split(' ');
        let lines = [title], best = Infinity;
        for (let i=1; i<words.length; i++) {
            const pair = [words.slice(0,i).join(' '), words.slice(i).join(' ')];
            const score = Math.max(...pair.map(measure));
            if (score < best) { best = score; lines = pair; }
        }
        return lines;
    }

    // Use the real set artwork at its original aspect ratio. No filters or replacement art.
    function printCover(ctx,image,x=110,y=222,size=500) {
        if (!image?.naturalWidth || !image?.naturalHeight) return;
        const scale = size / Math.max(image.naturalWidth,image.naturalHeight);
        const w = image.naturalWidth*scale, h = image.naturalHeight*scale;
        ctx.drawImage(image,x+(size-w)/2,y+(size-h)/2,w,h);
    }

    // Six independently composed 9:16 sleeves, with text inside the social-video safe area.
    const sleeveSpecs = {
        cover:   { waveY:930, clockY:993, cursor:100, scale:.9, bars:100 },
        noir:    { waveY:934, clockY:993, cursor:76, scale:.7, bars:100, mono:true },
        signal:  { waveY:701, clockY:840, cursor:208, scale:2.65, bars:100 },
        archive: { waveY:930, clockY:993, cursor:86, scale:.9, bars:100 },
        paper:   { waveY:941, clockY:1000, cursor:80, scale:.85, bars:100, light:true },
        club:    { waveY:944, clockY:1000, cursor:82, scale:.9, bars:100 }
    };
    function printEdition(track,image,ink,layout) {
        const layer = document.createElement('canvas');
        layer.width = 720; layer.height = 1280;
        const ctx = layer.getContext('2d'), accent = inks[ink] || inks.ncc;
        const dark = '#101210', white = '#f1f0eb', mono = 'ui-monospace,monospace';
        const rect = (x,y,w,h,color) => { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); };
        const text = (value,x,y,size,color,weight=700,align='left',family='Arial,Helvetica,sans-serif') => {
            ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillStyle=color;
            ctx.font=weight+' '+size+'px '+family;
            ctx.fillText(value,x,y);
        };
        function frame(x,y,size,color='#454841',mat='#0a0b0a') {
            rect(x-1,y-1,size+2,size+2,color);
            rect(x,y,size,size,mat);
            printCover(ctx,image,x,y,size);
        }
        function title(x,centerY,width,maxSize,maxHeight,weight=800,color=white,align='left') {
            const name=String(track.name || 'DJ SET');
            ctx.font=weight+' '+maxSize+'px Arial,Helvetica,sans-serif';
            const lines=titleLines(ctx,name,width);
            const widest=Math.max(1,...lines.map(line=>ctx.measureText(line).width));
            const size=Math.max(1,Math.floor(Math.min(maxSize,maxSize*width/widest,maxHeight/(lines.length*1.1))));
            const lineHeight=size*1.12;
            lines.forEach((line,i)=>text(line,x,centerY+(i-(lines.length-1)/2)*lineHeight,size,color,weight,align));
        }
        const rule = (y,color='#323631') => rect(60,y,600,1,color);
        function heading(color=white,small='#aaaFA6') {
            text('CARDÚ',60,168,48,color,900);
            text('DJ SET',660,168,19,small,650,'right',mono);
        }
        function footer(y=1052,color=accent,small='#b6b9b0') {
            text('FULL SET',60,y,19,small,650,'left',mono);
            text('NCC.AR',660,y,42,color,900,'right');
        }
        rect(0,0,720,1280,dark);
        if(layout==='cover') {
            // Independent-label release artwork: generous margins and one restrained colour.
            rect(0,0,720,1280,'#101210');
            rect(60,126,600,3,accent);
            heading();
            frame(95,216,530,'#585d54');
            title(60,821,600,62,108,850);
            rule(879); rule(1020);
            footer();
        } else if(layout==='noir') {
            // Gallery poster: oversized title, asymmetric artwork and monochrome typography.
            rect(0,0,720,1280,'#080808');
            rule(127,'#d8d8d4');
            text('CARDÚ',60,169,44,white,850);
            title(60,315,600,112,202,900);
            rule(434,'#d8d8d4');
            frame(240,451,420,'#777772','#080808');
            rect(60,451,2,420,'#d8d8d4');
            text('FULL SET',77,785,18,'#a0a09c',650,'left',mono);
            text('NCC.AR',77,827,38,white,900);
            rule(887,'#444'); rule(1020,'#444');
        } else if(layout==='signal') {
            // Mastering-room aesthetic: the audio waveform is the hero, not an ornamental strip.
            rect(0,0,720,1280,'#101510');
            rect(60,127,8,72,accent);
            text('CARDÚ',83,164,47,white,900);
            text('DJ SET',660,163,18,'#b0b6a9',650,'right',mono);
            rule(204,'#455044');
            frame(60,240,258,'#4b5548');
            title(344,365,316,54,210,850);
            rule(519,'#455044');
            rect(60,552,600,300,'#0a0e0b');
            for(let x=60;x<=660;x+=60) rect(x,572,1,240,'#263027');
            for(let y=581;y<=821;y+=40) rect(60,y,600,1,'#263027');
            rect(60,552,600,2,accent);
            rule(877,'#455044');
            text('FULL SET',60,946,20,'#b5baaf',650,'left',mono);
            text('NCC.AR',60,1018,96,accent,900);
        } else if(layout==='archive') {
            // Record-collector obi sleeve: a narrow vertical colour band and unmodified art.
            rect(0,0,720,1280,'#181b18');
            rule(127,'#535851');
            text('DJ SET',60,167,22,white,700,'left',mono);
            if (/^\d{4}-\d{2}-\d{2}$/.test(track.date || '')) text(track.date,660,167,18,'#b5b9b0',650,'right',mono);
            frame(60,216,480,'#686e64');
            rect(540,216,120,480,accent);
            ctx.save();
            ctx.translate(600,456);
            ctx.rotate(-Math.PI/2);
            text('CARDÚ',0,0,80,dark,900,'center');
            ctx.restore();
            rect(60,696,600,3,accent);
            title(60,787,600,72,140,850);
            rule(876,'#565a53'); rule(1020,'#565a53');
            footer(1052,white,'#b5b9b0');
        } else if(layout==='paper') {
            // Printed programme: warm off-white paper and dark ink, deliberately different from the dark website.
            const paper='#ece9e1', printed='#1b211b', muted='#62665d';
            rect(0,0,720,1280,paper);
            rect(60,126,600,2,printed);
            heading(printed,muted);
            title(60,254,600,76,126,900,printed);
            frame(105,333,510,'#343a32','#171917');
            rule(867,'#b5b8ad'); rule(1024,'#b5b8ad');
            rect(60,1040,7,32,ink==='mustard'?'#74591b':'#405d32');
            text('FULL SET',80,1056,19,muted,650,'left',mono);
            text('NCC.AR',660,1056,42,printed,900,'right');
        } else if(layout==='club') {
            // Nightclub flyer: an edge-to-edge field, oversized artwork and a bold typographic footer.
            rect(0,0,720,1280,'#080a09');
            rect(0,120,720,620,accent);
            rect(50,120,620,620,'#080a09');
            printCover(ctx,image,65,135,590);
            rect(0,740,720,7,accent);
            title(60,831,600,81,144,900);
            rule(906,'#3b473a'); rule(1025,'#3b473a');
            text('CARDÚ',60,1061,50,white,900);
            text('FULL SET',660,1044,16,'#b5b9b0',650,'right',mono);
            text('NCC.AR',660,1076,39,accent,900,'right');
        }
        return layer;
    }

    function drawCard(canvas,track,image,start,seconds = recommended,ink = 'ncc',layout = 'cover') {
        layout=safeLayout(layout);
        const spec=sleeveSpecs[layout], layer=printEdition(track,image,ink,layout), screen=canvas.getContext('2d');
        const accent=inks[ink] || inks.ncc, peaks=track.peaks || [], count=spec.bars;
        const played=spec.light ? (ink==='mustard'?'#74591b':'#405d32') : spec.mono ? '#f1f0eb' : accent;
        const unplayed=spec.light ? '#aeb1a6' : spec.mono ? '#62625f' : '#667064';
        const ruleColor=spec.light ? '#c3c6ba' : '#ffffff17';
        const endColor=spec.light ? '#5f665b' : '#bfc3ba';
        let cachedFrom,cachedLength,bars;
        return (fraction,bins,from=start,length=seconds) => {
            fraction=Math.max(0,Math.min(1,fraction || 0));
            if (!bars || from!==cachedFrom || length!==cachedLength) {
                cachedFrom=from; cachedLength=length;
                const total=Number(track.duration)||0;
                const left=total ? Math.max(0,Math.min(1,from/total)):0;
                const right=total ? Math.min(1,(from+length)/total):1;
                bars=Array.from({length:count},(_,i)=>{
                    const a=Math.floor((left+(right-left)*i/count)*peaks.length);
                    const b=Math.ceil((left+(right-left)*(i+1)/count)*peaks.length);
                    let peak=0;
                    for(let j=a;j<b;j++) peak=Math.max(peak,Math.abs(peaks[j])||0);
                    return 2+Math.round(34*Math.min(1,peak));
                });
            }
            screen.drawImage(layer,0,0);
            const x0=60,baseline=spec.waveY,barWidth=spec.mono?2:3;
            screen.fillStyle=ruleColor; screen.fillRect(x0,baseline,600,1);
            bars.forEach((height,i)=>{
                const amplitude=peaks.length ? height : 2+Math.round((bins?.[i+2]||0)/255*34);
                const h=Math.max(2,Math.round(amplitude*spec.scale));
                screen.fillStyle=i<fraction*count?played:unplayed;
                screen.fillRect(x0+i*6,baseline-h,barWidth,h*2);
            });
            screen.fillStyle=played;
            screen.fillRect(x0+fraction*596,baseline-spec.cursor/2,2,spec.cursor);
            screen.font='600 '+(layout==='signal'?32:19)+'px ui-monospace,monospace'; screen.textBaseline='middle';
            screen.textAlign='left'; screen.fillStyle=played; screen.fillText(time(from+fraction*length),60,spec.clockY);
            screen.textAlign='right'; screen.fillStyle=endColor; screen.fillText(time(from+length),660,spec.clockY);
        };
    }

    // Do not trust a pre-metadata currentTime assignment or a stale playing event.
    function cueState(media, target) {
        if (media.readyState < 1 || media.seeking) return 'wait';
        const delta = media.currentTime - target;
        if (delta < -2 || delta > .35) return 'seek';
        if (delta < -.04) return 'preroll';
        return media.readyState >= 2 ? 'ready' : 'wait';
    }

    // Range seeks on long lossless files are asynchronous. Never exhaust retries before
    // the browser has had time to fetch and decode the requested position.
    function cueDecision(media,target,now,run) {
        const state = cueState(media,target);
        if (state === 'wait') {
            const since = run.lastSeekAt ?? run.sourceSince;
            return now - since >= 20000 ? 'retry' : 'wait';
        }
        if (state !== 'seek') return state;
        if (run.lastSeekAt != null && now - run.lastSeekAt < 1800) return 'wait';
        return run.tries >= 4 ? 'retry' : 'seek';
    }
    function nextClipSource(sources,used,reloads) {
        const next = sources.findIndex((_,i) => !used.has(i));
        if (next >= 0) return {index:next,reload:false};
        return sources.length && reloads === 0 ? {index:0,reload:true} : null;
    }

    // Transfer only an edit decision, never a private blob URL or an arbitrary media URL.
    function clipHash(slug, format, start, seconds, ink = 'ncc', layout = 'cover') {
        const fields = [format, start, seconds, encodeURIComponent(slug)];
        layout = safeLayout(layout);
        if (ink === 'mustard' || layout !== 'cover') fields.push(ink === 'mustard' ? 'mustard' : 'ncc');
        if (layout !== 'cover') fields.push(layout);
        return '#ig=' + fields.join(',');
    }
    function readClip(hash) {
        const m = /^#ig=(story|reel),(\d{1,6}),(\d{1,4}),([^,]{1,600})(?:,(ncc|mustard|acid|heat|ice)(?:,(cover|noir|signal|archive|paper|club))?)?$/.exec(hash);
        if (!m || +m[3] < minimum || +m[3] > maximum) return null;
        try { return { slug:decodeURIComponent(m[4]), format:m[1], start:+m[2], seconds:+m[3], ink:m[5] === 'mustard' || m[5] === 'heat' ? 'mustard' : 'ncc', layout:safeLayout(m[6]) }; }
        catch { return null; }
    }
    function canSend(nav, file) {
        try {
            return typeof nav.share === 'function' &&
                (typeof nav.canShare !== 'function' || nav.canShare({files:[file]}));
        } catch { return false; }
    }
    async function shareVideo(nav, file) {
        // Call synchronously from the button click. Adding text or a URL can remove
        // Instagram from the list of apps that accept the video.
        if (!file || !canSend(nav,file)) return 'unsupported';
        try { await nav.share({files:[file]}); return 'sent'; }
        catch (error) { return error.name === 'AbortError' ? 'cancelled' : 'failed'; }
    }
    // Keep the most recent short clip in memory for retries in this tab only.
    let recentClip;
    function acceptsVideo(nav, mime) {
        if (!mime.startsWith('video/mp4') || typeof nav.share !== 'function') return false;
        try { return canSend(nav,new File([new Uint8Array(1)],'NCC.mp4',{type:'video/mp4'})); }
        catch { return false; }
    }
    function directStory(bridge, platform, format, seconds, mime) {
        return typeof bridge?.postMessage === 'function' && platform === 'Instagram' &&
            format === 'story' && seconds >= minimum && seconds <= 20 && mime.split(';')[0] === 'video/mp4';
    }
    // WebKit acknowledges each block to keep memory bounded on older iPhones.
    async function handOffStory(bridge, file, active) {
        if (file.type !== 'video/mp4' || !file.size || file.size > 50000000) return false;
        const block = 384 * 1024;
        try {
            for (let offset = 0; offset < file.size; offset += block) {
                const bytes = new Uint8Array(await file.slice(offset,offset+block).arrayBuffer());
                let binary = '';
                for (let i = 0; i < bytes.length; i += 8192) {
                    binary += String.fromCharCode(...bytes.subarray(i,i+8192));
                }
                if (!active() || !await bridge.postMessage({offset, size:file.size, data:btoa(binary)})) return false;
            }
            return active() && await bridge.postMessage({open:true, size:file.size}) === true;
        } catch { return false; }
    }
    function open({ dialog, track, url, player, position, copy, platform = 'Instagram', facebookURL, selection }) {
        const box = document.createElement('section');
        box.className = 'ig-clip';
        box.innerHTML = `
            <div class="ig-stage">
            <div class="ig-art"><canvas width="720" height="1280" aria-label="Vista previa de la historia"></canvas>
                <video controls playsinline hidden></video></div>
            <div class="ig-tools">
                <div class="ig-heading"><strong class="ig-name"></strong>
                    <div class="ig-inks" role="group" aria-label="Color de portada"></div>
                </div>
                <div class="ig-layouts" role="group" aria-label="Diseño del video"></div>
                <div class="ig-length">
                    <select class="ig-format" aria-label="Formato de publicación">
                        <option value="story">Story · 20–60 s</option>
                        <option value="reel">Reel · 20–60 s</option>
                    </select>
                    <label hidden><input type="number" class="ig-seconds" min="15" max="60" step="1" inputmode="numeric" aria-label="Duración en segundos"> s</label>
                </div>
                <div class="ig-presets" role="group" aria-label="Duraciones rápidas"></div>
                <p class="ig-tip">Recomendado · 20 s</p>
                <label class="ig-cue-label" for="ig-audio-cue">Seleccioná el fragmento de audio</label>
                <div class="ig-wave"><span aria-hidden="true"></span><input id="ig-audio-cue" class="ig-range" type="range" min="0" step="1" value="0" aria-label="Inicio del recorte en segundos"></div>
                <div class="ig-timing"><button type="button" data-step="-1" aria-label="Retroceder un segundo">−1 s</button>
                    <input class="ig-start" type="text" aria-label="Inicio en minutos y segundos" maxlength="10" spellcheck="false">
                    <button type="button" data-step="1" aria-label="Avanzar un segundo">+1 s</button></div>
                <p class="ig-window"></p>
                <button type="button" class="ig-phone" aria-expanded="false" hidden>Instagram en el celular · QR</button>
                <div class="ig-transfer" hidden>
                    <img alt="QR" width="164" height="164" hidden>
                    <p>Escaneá el QR y creá el video en el celular. Se conservan el inicio, la duración y el formato.</p>
                    <button type="button" class="ig-copy-clip">Copiar enlace del recorte</button>
                </div>
                <div class="ig-links"><button type="button" class="ig-copy">Copiar enlace del set</button>
                <a class="ig-facebook" hidden target="_blank" rel="noopener noreferrer">Compartir solo el enlace en Facebook</a>
                <button type="button" class="ig-back">Volver a compartir</button></div>
            </div>
            </div>
            <div class="ig-footer">
                <p class="ig-note" role="status"></p>
                <div class="ig-actions"><button type="button" class="ig-preview"></button>
                <button type="button" class="ig-export">Crear video</button></div>
                <div class="ig-result" hidden>
                    <button type="button" class="ig-share">Compartir video…</button>
                    <a class="ig-save">Descargar video</a>
                    <a class="ig-open" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" hidden>Abrir Instagram</a>
                </div>
            </div>`;
        const find = selector => box.querySelector(selector);
        const stage = find('.ig-stage');
        const canvas = find('canvas'), video = find('video'), slider = find('.ig-range'), input = find('.ig-start');
        const preview = find('.ig-preview'), generate = find('.ig-export'), result = find('.ig-result');
        const note = find('.ig-note'), send = find('.ig-share'), save = find('.ig-save');
        const phone = find('.ig-phone'), transfer = find('.ig-transfer'), qrImage = transfer.querySelector('img');
        const instagram = platform === 'Instagram';
        const social = instagram || platform === 'Instagram / Facebook';
        const openInstagram = find('.ig-open');
        const bridge = window.webkit?.messageHandlers?.nccStories;
        const direct = () => directStory(bridge,platform,format.value,seconds,mime);
        const heading = dialog.querySelector('h2'), oldTitle = heading.textContent;
        heading.textContent = platform;
        const wave = find('.ig-wave');
        if (track.peaks?.length && window.NCCSkins?.waveformPath) {
            wave.style.setProperty('--bars', window.NCCSkins.waveformPath(track.peaks,380));
        }
        if (facebookURL) {
            find('.ig-facebook').hidden = false;
            find('.ig-facebook').href = facebookURL;
        }
        find('.ig-name').textContent = track.name;
        dialog.classList.add('ig-mode');
        dialog.append(box);
        dialog.scrollTop = 0;
        const mime = recordingType();
        const supported = Boolean(mime && canvas.captureStream && (window.AudioContext || window.webkitAudioContext));
        const format = find('.ig-format'), lengthInput = find('.ig-seconds');
        if (selection) format.value = selection.format;
        let requested = selection?.seconds ?? recommended, seconds = recommended;
        let legacyDuration = Boolean(selection && !presetLengths.includes(requested));
        let ink = selection?.ink === 'mustard' ? 'mustard' : 'ncc';
        let layout = safeLayout(selection?.layout);
        const layoutButtons = Object.entries(layouts).map(([value,label]) => {
            const button = document.createElement('button');
            button.type = 'button'; button.dataset.layout = value;
            button.setAttribute('aria-label', label);
            const thumbnail = document.createElement('canvas');
            thumbnail.width = 72; thumbnail.height = 128;
            thumbnail.setAttribute('aria-hidden','true');
            const name = document.createElement('span'); name.textContent = label;
            button.append(thumbnail,name);
            button.onclick = () => {
                if (value === layout || (operation && !operation.quick)) return;
                const restart = operation?.quick || (file && instagram && shareable && !bridge);
                layout = value;
                choose(start);
                if (restart && !generate.disabled) runClip(true,true);
            };
            find('.ig-layouts').append(button);
            return button;
        });
        const swatches = Object.entries(inks).map(([name,color]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('aria-label',name === 'ncc' ? 'Verde NCC' : 'Mostaza oscuro');
            button.style.setProperty('--ink',color);
            button.dataset.ink = name;
            button.onclick = () => {
                if (name === ink || (operation && !operation.quick)) return;
                const restart = operation?.quick || (file && instagram && shareable && !bridge);
                ink = name;
                choose(start);
                if (restart && !generate.disabled) runClip(true,true);
            };
            find('.ig-inks').append(button);
            return button;
        });
        const shareable = social && supported && acceptsVideo(navigator,mime);
        box.classList.toggle('ig-qr-first',social && !shareable && !bridge);
        const exportLabel = () => direct() ? 'Crear historia en Instagram'
            : shareable ? 'Preparar para Instagram'
            : (mime.startsWith('video/mp4') ? 'Crear MP4 · ' : 'Crear video · ') + seconds + ' s';
        function presets() {
            const values = presetLengths;
            find('.ig-presets').replaceChildren(...values.map(n => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.seconds = n;
                button.textContent = n + ' s';
                button.onclick = () => { requested = n; legacyDuration = false; choose(start); };
                return button;
            }));
        }
        presets();
        const source = new Audio();
        source.preload = 'metadata';
        source.crossOrigin = 'anonymous';
        const sources = [...new Set([track.url, track.waveformUrl].filter(Boolean))];
        let sourceIndex = 0;
        let duration = Number(track.duration) || 0, start = selection?.start ?? Math.floor(position || 0);
        let image, paint, context, output, monitor, analyser, level, bins, graph, file, objectURL;
        let operation, closed = false, resumeMain = false, cueTimer;
        const originalAudio = player.currentSrc;
        const phoneLink = () => new URL('/',url).href + clipHash(track.slug,format.value,start,seconds,ink,layout);
        function hideTransfer() {
            transfer.hidden = true;
            phone.setAttribute('aria-expanded','false');
        }
        phone.onclick = async () => {
            if (!transfer.hidden) return hideTransfer();
            phone.setAttribute('aria-expanded','true');
            transfer.hidden = false;
            qrImage.hidden = true;
            const link = phoneLink();
            try {
                const {qrcode} = await import('/assets/vendor/qrcode-2.0.4.mjs');
                if (closed || transfer.hidden || link !== phoneLink()) return;
                const code = qrcode(0,'M');
                code.addData(link); code.make();
                qrImage.src = code.createDataURL(5,20);
                qrImage.hidden = false;
            } catch {
                if (!closed && link === phoneLink()) {
                    hideTransfer();
                    note.textContent = await copy(link) ? 'Enlace copiado.' : link;
                }
            }
            if (!closed && !transfer.hidden) {
                // Reveal the QR within the scrollable editor, while export remains visible.
                stage.scrollTop = stage.scrollHeight;
            }
        };
        find('.ig-copy-clip').onclick = async () => {
            const link = phoneLink();
            note.textContent = await copy(link) ? 'Enlace copiado.' : link;
        };
        function resetFile() {
            video.pause();
            if (objectURL) {
                video.removeAttribute('src'); video.load();
                URL.revokeObjectURL(objectURL);
                objectURL = null; file = null;
            }
            openInstagram.hidden = true;
            result.hidden = video.hidden = true;
            canvas.hidden = false;
            generate.hidden = false;
        }
        let printed, printedImage, printedInk, printedLayout, thumbnailImage, thumbnailInk;
        function refreshThumbnails() {
            if (thumbnailImage === image && thumbnailInk === ink) return;
            thumbnailImage = image; thumbnailInk = ink;
            const buffer = document.createElement('canvas');
            buffer.width = 720; buffer.height = 1280;
            for (const button of layoutButtons) {
                const thumb = button.querySelector('canvas');
                drawCard(buffer,track,image,start,seconds,ink,button.dataset.layout)(.42);
                thumb.getContext('2d').drawImage(buffer,0,0,thumb.width,thumb.height);
            }
            buffer.width = 1; buffer.height = 1;
        }
        function draw() {
            refreshThumbnails();
            if (!printed || printedImage !== image || printedInk !== ink || printedLayout !== layout) {
                printed = drawCard(canvas,track,image,start,seconds,ink,layout);
                printedImage = image;
                printedInk = ink;
                printedLayout = layout;
            }
            paint = (fraction,spectrum) => printed(fraction,spectrum,start,seconds);
            paint(0);
        }
        function prime() {
            clearTimeout(cueTimer);
            if (closed || operation || !source.readyState || !start && !source.currentTime) return;
            if (Math.abs(source.currentTime - start) > .04) {
                try { source.currentTime = start; } catch { /* Retry on playback. */ }
            }
        }
        function choose(value) {
            if (operation?.quick) cancel();
            if (operation) return;
            hideTransfer();
            resetFile();
            const known = Number.isFinite(duration) && duration > 0;
            for (const button of swatches) button.setAttribute('aria-pressed', String(ink === button.dataset.ink));
            for (const button of layoutButtons) button.setAttribute('aria-pressed',String(layout === button.dataset.layout));
            const length = legacyDuration ? clipLength(requested,duration) : [...presetLengths].reverse().find(n=>n<=requested && n<=duration) || 0;
            const valid = length > 0;
            seconds = length || recommended;
            lengthInput.max = known ? Math.max(minimum,Math.min(maximum,Math.floor(duration))) : maximum;
            lengthInput.value = seconds;
            for (const button of box.querySelectorAll('[data-seconds]')) {
                button.disabled = !valid || Number(button.dataset.seconds) > Number(lengthInput.max);
                button.setAttribute('aria-pressed', String(valid && Number(button.dataset.seconds) === seconds));
            }
            preview.textContent = 'Escuchar ' + seconds + ' s';
            generate.textContent = exportLabel();
            find('.ig-tip').textContent = valid && bridge && instagram && format.value === 'story'
                ? 'Hasta 20 s se abre Instagram con el video. Para más duración usá Compartir.'
                : !valid || duration < recommended ? '' : 'Recomendado · 20 s';
            if (known) start = clampStart(Math.round(value),duration,seconds);
            slider.max = valid ? Math.floor(duration - seconds) : 0;
            slider.value = start;
            wave.style.setProperty('--cue', (100 * start / (duration || 1)) + '%');
            wave.style.setProperty('--length', (100 * seconds / (duration || seconds)) + '%');
            clearTimeout(cueTimer);
            if (valid) cueTimer = setTimeout(prime,180);
            slider.setAttribute('aria-valuetext',time(start));
            input.value = time(start);
            find('.ig-window').textContent = valid ? time(start) + ' – ' + time(start+seconds) + '  /  ' + time(duration) : '';
            for (const control of box.querySelectorAll('input,[data-step],.ig-preview')) control.disabled = !valid;
            generate.disabled = !supported || !valid;
            phone.hidden = !(social && valid && track.slug && track.published !== false);
            note.textContent = !known ? 'Leyendo duración…' : !valid ? 'Este audio dura menos de 20 segundos.'
                : !supported ? 'Este navegador solo permite compartir el enlace.'
                : mime.startsWith('video/webm') ? 'Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.' : '';
            draw();
        }
        function loadSource(index = sourceIndex) {
            if (!sources[index]) return false;
            sourceIndex = index;
            source.src = sources[index];
            source.load();
            return true;
        }
        source.onloadedmetadata = () => {
            if (closed || file) return;
            if (operation) { cue(operation); return; }
            if (!Number.isFinite(source.duration)) return;
            const restoreTransfer = !transfer.hidden;
            duration = source.duration;
            choose(start);
            if (restoreTransfer && !phone.hidden) phone.click();
        };
        source.onerror = () => {
            if (closed) return;
            if (operation && !operation.clock) return retrySource(operation);
            if (operation) cancel('No se pudo leer el audio. Volvé a intentar.');
            if (sourceIndex + 1 < sources.length) {
                loadSource(sourceIndex + 1); return;
            }
            preview.disabled = generate.disabled = true;
            note.textContent = 'No pudimos cargar el audio. Podés copiar el enlace del set.';
        };
        choose(start);
        loadSource();
        const cover = new Image();
        cover.crossOrigin = 'anonymous';
        cover.onload = () => {
            if (closed) return;
            image = cover;
            if (!operation?.clock) draw();
        };
        cover.onerror = () => { cover.onerror = null; cover.src = '/assets/social/calavera-metalica.webp'; };
        cover.src = track.animationPosterUrl || track.cover || '/assets/social/calavera-metalica.webp';
        format.onchange = () => choose(start);
        lengthInput.onchange = () => {
            requested = clipLength(lengthInput.valueAsNumber,duration);
            choose(start);
        };
        lengthInput.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); lengthInput.blur(); } };
        slider.oninput = () => choose(+slider.value);
        input.onchange = () => {
            const value = parseTime(input.value);
            choose(value ?? start);
            if (value == null) note.textContent = 'Usá mm:ss o hh:mm:ss.';
        };
        input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } };
        for (const step of box.querySelectorAll('[data-step]')) step.onclick = () => choose(start + Number(step.dataset.step));
        function lock(busy, recording) {
            if (busy) hideTransfer();
            if (operation?.quick) {
                generate.textContent = 'Cancelar video';
                return;
            }
            for (const item of box.querySelectorAll('input,select,[data-step]')) item.disabled = busy;
            for (const button of [...swatches,...layoutButtons]) button.disabled = busy;
            phone.disabled = busy;
            preview.disabled = busy && recording;
            generate.disabled = !supported || (busy && !recording);
            for (const item of box.querySelectorAll('[data-seconds]')) item.disabled = busy || +item.dataset.seconds > +lengthInput.max;
            preview.textContent = busy && !recording ? 'Detener escucha' : 'Escuchar ' + seconds + ' s';
            generate.textContent = busy && recording ? 'Cancelar video' : exportLabel();
        }
        function stop(run) {
            clearTimeout(run.startTimer);
            clearTimeout(run.finishTimer);
            clearInterval(run.clock);
            clearTimeout(run.timeout);
            source.pause(); source.muted = false;
            if (run.recorder && run.recorder.state !== 'inactive') run.recorder.stop();
            run.stream?.getTracks().forEach(track => track.stop());
            paint(0);
        }
        function cancel(message = '') {
            const run = operation;
            operation = null;
            if (run) stop(run);
            lock(false,false);
            note.textContent = message;
        }
        async function showFile(run) {
            if (closed || operation !== run) return;
            if (!run.ended || !run.sound || !run.chunks.length) return cancel('No se pudo completar el video con sonido. Probá otro tramo o navegador.');
            const type = mime.split(';')[0];
            const ext = type === 'video/mp4' ? 'mp4' : 'webm';
            const encoded = new File(run.chunks, 'CARDU-' + track.slug + '-' + start + 's-' + seconds + 's-' + ink + '-' + layout + '.' + ext, { type });
            run.chunks.length = 0;
            if (ext === 'mp4') {
                // Reject a video-only recording even when the input analyser saw sound.
                let hasAAC = false;
                try {
                    hasAAC = await checkAudio(encoded);
                } catch { /* Discard unreadable output. */ }
                if (closed || operation !== run) return;
                if (!hasAAC) return cancel('No se pudo completar el video con sonido. Probá otro tramo o navegador.');
            }
            operation = null;
            lock(false,false);
            if (shareable && seconds <= 20 && encoded.size < 16000000) {
                recentClip = {track, url:track.url, start, seconds, ink, layout, encoded};
            }
            displayFile(encoded,run.direct);
        }
        function displayFile(encoded,native) {
            const ext = encoded.type === 'video/mp4' ? 'mp4' : 'webm';
            file = encoded;
            objectURL = URL.createObjectURL(file);
            video.src = save.href = objectURL;
            save.download = file.name;
            save.textContent = 'Descargar ' + ext.toUpperCase();
            send.dataset.direct = String(native);
            send.hidden = !canSend(navigator,file) && !native;
            send.disabled = false;
            if (social) send.textContent = native ? 'Abrir historia en Instagram' : 'Compartir en Instagram…';
            canvas.hidden = generate.hidden = true;
            video.hidden = result.hidden = false;
            if (social) {
                note.textContent = send.hidden ? 'Este navegador no comparte archivos. Abrí el recorte en el celular o guardá el video y elegilo desde Instagram.'
                    : format.value === 'story' ? 'Elegí Instagram → Historias. Si solo aparecen chats, elegí Guardar video y después Abrir Instagram.'
                    : 'Elegí Instagram y luego Reels si aparece.';
            } else {
                note.textContent = send.hidden ? 'Guardá el video y subilo a Instagram o Facebook.' : 'Compartí el video con Instagram o Facebook. Si la app no aparece, descargalo.';
            }
            const primary = send.hidden ? (phone.getClientRects().length ? phone : save) : send;
            primary.focus({preventScroll:true});
            stage.scrollTop = 0;
            if (native) openStory();
        }
        async function openStory() {
            const current = file;
            const active = () => !closed && file === current && !document.hidden;
            video.pause();
            send.disabled = true;
            note.textContent = 'Abriendo Instagram con el video…';
            const opened = await handOffStory(bridge,current,active);
            if (closed || file !== current) return;
            send.disabled = false;
            if (opened) {
                note.textContent = 'Terminá de publicar en Instagram.';
            } else {
                send.dataset.direct = 'false';
                send.hidden = !canSend(navigator,current);
                send.textContent = 'Compartir video…';
                note.textContent = 'No se pudo abrir Historias. El video sigue listo para compartir.';
            }
        }
        function prepareAudio() {
            if (!context) {
                context = new (window.AudioContext || window.webkitAudioContext)();
                graph = context.createMediaElementSource(source);
                analyser = context.createAnalyser();
                analyser.fftSize = 1024;
                analyser.smoothingTimeConstant = .72;
                bins = new Uint8Array(analyser.frequencyBinCount);
                level = new Float32Array(analyser.fftSize);
                output = context.createMediaStreamDestination();
                graph.connect(analyser);
                analyser.connect(output);
                // Monitoring is separate from the audio track sent to MediaRecorder.
                monitor = context.createGain();
                analyser.connect(monitor);
                monitor.connect(context.destination);
            }
        }
        function prepareRecording(run) {
            const stream = canvas.captureStream(25);
            run.stream = stream;
            stream.addTrack(output.stream.getAudioTracks()[0].clone());
            run.recorder = new MediaRecorder(stream, { mimeType:mime, videoBitsPerSecond:3500000, audioBitsPerSecond:192000 });
            run.recorder.ondataavailable = event => { if (event.data.size) run.chunks.push(event.data); };
            run.recorder.onerror = () => { if (operation === run) cancel('No se pudo codificar el video. Probá en otro navegador.'); };
            run.recorder.onstop = () => showFile(run);
        }
        function tick(run) {
            if (closed || operation !== run || run.ended) return;
            const elapsed = source.currentTime - start;
            if (run.recorder) {
                if (run.recorder.state !== 'recording') return;
                if (!run.sound) {
                    analyser.getFloatTimeDomainData(level);
                    run.sound = level.some(sample => Math.abs(sample) > .0001);
                }
            }
            if (analyser) analyser.getByteFrequencyData(bins);
            paint(Math.min(1, Math.max(0,elapsed / seconds)),bins);
            const remaining = Math.max(0,Math.ceil(seconds - elapsed));
            if (remaining !== run.remaining) {
                run.remaining = remaining;
                note.textContent = (run.quick ? 'Preparando para Instagram · ' : run.recorder ? 'Creando video · ' : 'Escuchando · ') + remaining + ' s';
            }
            // Leave two frames for encoder rounding at platform boundaries.
            const end = run.direct && seconds === 20 ? 19.92 :
                seconds === maximum && run.recorder ? seconds - .16 : seconds;
            if (elapsed >= end || source.ended) {
                run.ended = true;
                if (elapsed < seconds - 0.25) return cancel('El audio terminó antes de completar el recorte.');
                if (!run.recorder) return cancel();
                // Pad only the last frame at the minimum, never include the next audio cue.
                if (seconds === minimum) {
                    source.pause();
                    paint(1,bins);
                    run.finishTimer = setTimeout(() => stop(run),160);
                } else stop(run);
                note.textContent = 'Preparando el archivo…';
            }
        }
        source.onwaiting = () => {
            const rec = operation?.recorder;
            if (rec?.state === 'recording') rec.pause();
        };
        function retrySource(run) {
            if (closed || operation !== run || run.ended) return;
            const next = nextClipSource(sources,run.triedSources,run.reloads);
            if (!next) return cancel('No se pudo ubicar ese momento del audio.');
            clearTimeout(run.startTimer);
            run.triedSources.add(next.index);
            if (next.reload) run.reloads++;
            run.attempt++; // Ignore the old play promise when changing the source.
            run.tries = run.playFailures = 0;
            run.lastSeekAt = null;
            run.sourceSince = Date.now();
            source.pause();
            loadSource(next.index);
            playSource(run);
        }
        function requestCue(run) {
            run.tries++;
            run.lastSeekAt = Date.now();
            try { source.currentTime = start; }
            catch { /* A metadata or range update can make the same seek possible. */ }
        }
        function cue(run) {
            if (!run || closed || operation !== run || run.ended || run.clock) return;
            clearTimeout(run.startTimer);
            if (run.recording && !image && !cover.complete) {
                run.startTimer = setTimeout(() => cue(run),80);
                return;
            }
            const state = cueDecision(source,start,Date.now(),run);
            if (state === 'retry') return retrySource(run);
            if (state === 'seek') {
                requestCue(run);
            } else if (state === 'ready' && !source.paused && run.playing &&
                    (!run.recording || (context.state === 'running' && source.currentTime > start))) {
                source.muted = false;
                try {
                    if (run.recording) {
                        prepareRecording(run);
                        run.recorder.start();
                    }
                    run.clock = setInterval(() => tick(run),40);
                    tick(run);
                } catch { cancel('El navegador no pudo iniciar la grabación.'); }
                return;
            }
            run.startTimer = setTimeout(() => cue(run),state === 'preroll' || state === 'ready' ? 10 : 80);
        }
        source.onseeked = () => cue(operation);
        source.onplaying = () => {
            const run = operation;
            if (!run || run.ended) return;
            if (run.recorder?.state === 'paused') run.recorder.resume();
            run.playing = true;
            cue(run);
        };
        source.onended = () => { if (operation) tick(operation); };
        function playSource(run, seek = true) {
            run.playing = false;
            source.muted = true;
            source.preload = 'auto';
            // Keep play() in the click gesture, but don't expose or record pre-roll.
            const attempt = ++run.attempt;
            const current = () => operation === run && attempt === run.attempt && !run.ended;
            try {
                if (seek && source.readyState && !source.seeking && Math.abs(source.currentTime - start) > .04) requestCue(run);
                source.play().then(() => {
                    if (!current()) return;
                    run.playing = !source.paused;
                    cue(run);
                }).catch(error => {
                    if (!current()) return;
                    // A seek can abort an in-flight play() on Safari. Retry the same source first.
                    if (error?.name === 'AbortError' && run.playFailures++ < 2) {
                        clearTimeout(run.startTimer);
                        run.startTimer = setTimeout(() => { if (current()) playSource(run,false); },450);
                    } else retrySource(run);
                });
                cue(run);
            } catch { retrySource(run); }
        }
        function runClip(recording,quick = false) {
            if (operation) { cancel(); return; }
            clearTimeout(cueTimer);
            if (!quick && !player.paused) { resumeMain = true; player.pause(); }
            video.pause();
            paint(0);
            const now = Date.now();
            const run = { chunks:[], sound:false, recording, quick, direct:recording && !quick && direct(),
                tries:0, attempt:0, playFailures:0, lastSeekAt:null, sourceSince:now,
                triedSources:new Set([sourceIndex]), reloads:0 };
            operation = run;
            lock(true,recording);
            note.textContent = quick ? 'Preparando para Instagram · ' + seconds + ' s' : 'Cargando el fragmento…';
            try {
                if (recording) prepareAudio();
                if (monitor) monitor.gain.value = quick ? 0 : 1;
                context?.resume().catch(() => {
                    if (operation === run) cancel('El navegador no pudo iniciar la grabación.');
                });
                run.timeout = setTimeout(() => { if (operation === run) cancel('La carga tardó demasiado. Volvé a intentar.'); },(seconds+70)*1000);
                playSource(run);
            } catch {
                if (operation === run) cancel('No se pudo iniciar el recorte. Revisá el audio o probá otro navegador.');
            }
        }
        preview.onclick = () => {
            if (operation?.quick) cancel();
            // For short custom clips, one listen also prepares the shareable file.
            const listenAndPrepare = instagram && !bridge && shareable && !file && seconds <= 60;
            runClip(listenAndPrepare);
        };
        video.onplay = () => {
            if (!player.paused) { resumeMain = true; player.pause(); }
        };
        generate.onclick = () => runClip(true);
        // A website can share a file via the system picker. Opening Instagram by URL
        // cannot attach the MP4, so only offer that shortcut after a manual save.
        save.onclick = () => {
            if (!social || !file) return;
            openInstagram.hidden = false;
            note.textContent = format.value === 'story'
                ? 'En Instagram, elegí Tu historia y seleccioná el video guardado.'
                : 'En Instagram, creá un reel y seleccioná el video guardado.';
            stage.scrollTop = 0;
        };
        send.onclick = async () => {
            if (send.disabled || !file) return;
            if (send.dataset.direct === 'true') return openStory();
            video.pause();
            send.disabled = true;
            const current = file;
            const outcome = await shareVideo(navigator,current);
            if (closed || file !== current) return;
            send.disabled = false;
            // iOS does not disclose the chosen target. If the user picked Save
            // Video, let them continue to Instagram without downloading it again.
            if (outcome === 'sent' && social && !bridge) {
                openInstagram.hidden = false;
                note.textContent = format.value === 'story'
                    ? 'Si elegiste Guardar video, abrí Instagram y seleccioná el último video en Tu historia.'
                    : 'En Instagram, creá un reel y seleccioná el video guardado.';
                stage.scrollTop = 0;
            }
            if (outcome === 'failed' || outcome === 'unsupported') {
                note.textContent = social ? 'Guardá el video y elegilo desde Instagram.' : 'Guardá el video y subilo a Instagram o Facebook.';
            }
        };
        find('.ig-copy').onclick = async () => {
            note.textContent = await copy(url) ? 'Enlace copiado.' : url;
        };
        function visibility() {
            if (document.hidden && operation) cancel('Mantené la página visible durante el recorte.');
        }
        function dispose() {
            if (closed) return;
            closed = true;
            dialog.removeEventListener('close',dispose);
            document.removeEventListener('visibilitychange',visibility);
            clearTimeout(cueTimer);
            cancel(); resetFile();
            source.pause(); source.removeAttribute('src'); source.load();
            output?.stream.getTracks().forEach(t => t.stop());
            context?.close().catch(() => {});
            box.remove();
            dialog.classList.remove('ig-mode');
            heading.textContent = oldTitle;
            if (resumeMain && player.currentSrc === originalAudio && player.paused) player.play().catch(() => {});
        }
        dialog.addEventListener('close', dispose, {once:true});
        document.addEventListener('visibilitychange',visibility);
        find('.ig-back').onclick = () => {
            dispose();
            dialog.querySelector('.ig-shortcut')?.focus();
        };

        // Only a tap on the Instagram destination starts preparation. Incoming QR
        // links, exports and native handoffs must wait for an explicit action.
        if (instagram && !selection && !bridge && shareable && !generate.disabled &&
                !document.hidden && navigator.userActivation?.isActive !== false) {
            if (recentClip?.track === track && recentClip.url === track.url &&
                    recentClip.start === start && recentClip.seconds === seconds && recentClip.ink === ink && recentClip.layout === layout) {
                displayFile(recentClip.encoded,false);
            } else {
                runClip(true,true);
            }
        }
    }
    window.NCCInstagram = { open, recordingType, readClip, drawCard };
})();
