// A separate media element keeps clip seeking and recording off the main player's timeline.
(() => {
    const recommended = 20, minimum = 15, maximum = 60;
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
    const inks = {ncc:'#9fbe7a', mustard:'#9d7c23'};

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

    // Print the supplied poster in two inks. Map warm metal to the skull's
    // mustard, neutral metal to NCC green, leaving the recesses nearly black.
    function printCover(ctx,image) {
        const skull = image.src?.includes('calavera-metalica.webp');
        const scale = (skull ? 496 : 404) / Math.max(image.naturalWidth,image.naturalHeight);
        const w = image.naturalWidth*scale, h = image.naturalHeight*scale;
        const x = Math.floor(360-w/2), y = Math.floor(517-h/2);
        const plate = document.createElement('canvas');
        plate.width = Math.ceil(w); plate.height = Math.ceil(h);
        const c = plate.getContext('2d');
        c.drawImage(image,0,0,w,h);
        const copy = c.getImageData(0,0,plate.width,plate.height);
        const pixels = copy.data;
        const [green,ochre] = Object.values(inks).map(hex => hex.match(/\w\w/g).map(part => parseInt(part,16)));
        for (let p=0; p<pixels.length; p+=4) {
            if (!pixels[p+3]) continue;
            const r = pixels[p], g = pixels[p+1], b = pixels[p+2];
            const warm = r > g && g-b > 20;
            const tone = warm ? ochre : green;
            const exposure = warm ? (r-52)/122 : (.28*r+.59*g+.13*b-58)/148;
            const grain = ((p*71 >>> 2)%97/97-.5)*.12;
            const amount = Math.max(0,Math.min(1,exposure+grain));
            for (let k=0;k<3;k++) pixels[p+k] = 5+(tone[k]-5)*amount;
        }
        c.putImageData(copy,0,0);
        ctx.drawImage(plate,x,y);
    }

    // The static layer is printed once, so the grain stays fixed through the
    // recording and dragging the cue does not have to reprocess the cover.
    function printSleeve(track,image,ink) {
        const layer = document.createElement('canvas');
        layer.width = 720; layer.height = 1280;
        const ctx = layer.getContext('2d'), black = '#070806';
        const accent = inks[ink], second = ink === 'ncc' ? inks.mustard : inks.ncc;
        let seed = 83711;
        const rnd = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
        const rule = (x,y,w,h,color) => { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); };
        const mono = 'bold 23px "Courier New",monospace';
        ctx.textBaseline = 'middle';
        rule(0,0,720,1280,black);

        // Torn edges and broad dry roller passes behind the metal mask.
        ctx.save();
        ctx.translate(360,518); ctx.rotate(-.04);
        ctx.beginPath();
        for (let i=-305;i<=305;i+=4) ctx.lineTo(i,-199+rnd()*10+Math.sin(i*.08)*3);
        for (let i=305;i>=-305;i-=4) ctx.lineTo(i,202-rnd()*12+Math.sin(i*.07)*4);
        ctx.closePath(); ctx.clip();
        rule(-306,-208,612,420,accent+'29');
        ctx.transform(1,0,-.42,1,0,0);
        for (let i=-432;i<440;i+=152) {
            rule(i,-210,84,420,accent+'58');
            rule(i+91,-210,5,420,accent+'88');
            for (let n=0;n<70;n++) {
                rule(i+rnd()*90,-215+rnd()*410,1+rnd()*5,8+rnd()*190,black+'68');
            }
        }
        ctx.restore();
        // Register marks at the edges of the print.
        for (const x of [48,672]) for (const y of [113,1104]) {
            rule(x-10,y,21,2,accent); rule(x,y-10,2,22,accent);
        }
        rule(72,113,576,2,accent);
        ctx.fillStyle = accent; ctx.font = mono;
        ctx.fillText('MIXED BY',58,143);
        ctx.textAlign = 'right'; ctx.fillText('BUENOS AIRES',662,143);
        for (let i=0;i<5;i++) rule(334+i*12,135,6,15,second);

        // Keep the actual artist wordmark clear of the upper edge of the cover.
        ctx.save();
        ctx.translate(360,231); ctx.rotate(-.026);
        ctx.textAlign = 'center'; ctx.font = '166px "Road Rage",Impact,sans-serif';
        const word = 'CARDÚ', metrics = ctx.measureText(word);
        const ascent = metrics.actualBoundingBoxAscent || 0;
        const descent = metrics.actualBoundingBoxDescent || 0;
        ctx.scale(572/Math.max(1,metrics.width),136/(ascent+descent || 136));
        ctx.fillStyle = accent;
        ctx.fillText(word,0,(ascent-descent)/2);
        ctx.restore();
        if (image) printCover(ctx,image);

        // Rubber-stamped title on an uneven strip of ink.
        ctx.save();
        ctx.translate(360,793); ctx.rotate(-.023);
        ctx.font = '900 67px Arial,sans-serif';
        const lines = titleLines(ctx,track.name,559);
        const double = lines.length > 1, half = double ? 60 : 47;
        rule(-313,-half,626,2*half,accent);
        for (let i=0;i<500;i++) {
            const side = rnd()>.5 ? 1 : -1;
            rule(-313+rnd()*610,side*half-2,rnd()*19,1+rnd()*4,rnd()>.45 ? black : accent);
        }
        ctx.fillStyle = black;
        ctx.beginPath(); ctx.moveTo(-290,-17); ctx.lineTo(-263,0); ctx.lineTo(-290,17); ctx.fill();
        ctx.textAlign = 'left';
        ctx.font = '900 '+(double ? 51 : 67)+'px Arial,sans-serif';
        lines.forEach((line,i) => ctx.fillText(line,-237,4+(i-(lines.length-1)/2)*53,534));
        ctx.restore();

        // Set the listening address beside the printed barcode.
        rule(49,998,622,2,accent);
        ctx.fillStyle = accent; ctx.font = 'bold 24px "Courier New",monospace';
        ctx.textAlign = 'left';
        ctx.fillText('FULL SET',50,1045);
        for (let x=189;x<427;) {
            const width = 1+Math.floor(rnd()*6);
            rule(x,1022,width,43,accent); x += width+2+Math.floor(rnd()*5);
        }
        ctx.font = '99px "Road Rage",Impact,sans-serif'; ctx.textAlign = 'right';
        ctx.fillText('NCC.AR',669,1045,208);
        rule(72,1104,576,2,accent);

        // Stable flecks, scratched emulsion and seams like a photocopied sleeve.
        for (let i=0;i<118;i++) {
            const x=rnd()*720, y=rnd()*1280;
            const width = rnd()>.5 ? 1 : 2;
            rule(x,y,width,8+rnd()*165,rnd()<.65 ? black+'80' : accent+'2a');
        }
        for (let i=0;i<40;i++) {
            const x=rnd()*720, y=rnd()*1280;
            for (let j=0;j<85;j++) rule(x+(rnd()-.5)*98,y+(rnd()-.5)*8,rnd()*5,rnd()*2,black+'99');
        }
        for (let i=0;i<22000;i++) {
            const size = rnd()**4*2+.7;
            rule(rnd()*720,rnd()*1280,size,size*.8,i%3 ? black+'c7' : accent+'44');
        }
        return layer;
    }

    function drawCard(canvas,track,image,start,seconds = recommended,ink = 'ncc') {
        const layer = printSleeve(track,image,ink), screen = canvas.getContext('2d');
        const accent = inks[ink], second = ink === 'ncc' ? inks.mustard : inks.ncc;
        const peaks = track.peaks || [];
        const bars = Array.from({length:104}, (_,i) => {
            const from = Math.floor(i*peaks.length/104), to = Math.ceil((i+1)*peaks.length/104);
            let peak = 0;
            for (let j=from;j<to;j++) peak = Math.max(peak,Math.abs(peaks[j]) || 0);
            return 4+Math.round(42*Math.min(1,peak));
        });
        return (fraction,bins,from=start,length=seconds) => {
            screen.drawImage(layer,0,0);
            // Left and right frequency meters, facing the mask.
            screen.lineWidth = 3;
            screen.strokeStyle = accent; screen.beginPath();
            for (let i=0;i<55;i++) {
                const bin = Math.round(2+(i/54)**2*166);
                const level = bins ? bins[bin]/255 : .35;
                const y = 682-i*6, width = (i%5 ? 7 : 14)+Math.round(29*level);
                screen.moveTo(52,y); screen.lineTo(52+width,y);
                screen.moveTo(668,y); screen.lineTo(668-width,y);
            }
            screen.stroke();
            bars.forEach((height,i) => {
                const h = peaks.length ? height : 5+((bins?.[i+2] || 0)/255)*39;
                screen.fillStyle = i < fraction*bars.length ? accent : second;
                screen.fillRect(50+i*6,920-h,4,h);
                screen.globalAlpha = .45; screen.fillRect(50+i*6,924,4,Math.round(h*.5)); screen.globalAlpha = 1;
            });
            screen.fillStyle = accent;
            screen.fillRect(49+fraction*624,870,3,83);
            screen.textAlign = 'left'; screen.font = 'bold 22px monospace';
            screen.fillText(time(from+fraction*length),50,979);
            screen.textAlign = 'right';
            screen.fillText(time(from+length),672,979);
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

    // Transfer only an edit decision, never a private blob URL or an arbitrary media URL.
    function clipHash(slug, format, start, seconds, ink = 'ncc') {
        const fields = [format, start, seconds, encodeURIComponent(slug)];
        if (ink === 'mustard') fields.push(ink);
        return '#ig=' + fields.join(',');
    }
    function readClip(hash) {
        const m = /^#ig=(story|reel),(\d{1,6}),(\d{1,4}),([^,]{1,600})(?:,(ncc|mustard|acid|heat|ice))?$/.exec(hash);
        if (!m || +m[3] < minimum || +m[3] > maximum) return null;
        try { return { slug:decodeURIComponent(m[4]), format:m[1], start:+m[2], seconds:+m[3], ink:m[5] === 'mustard' || m[5] === 'heat' ? 'mustard' : 'ncc' }; }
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
            <div class="ig-art"><canvas width="720" height="1280" aria-label="Vista previa de la historia"></canvas>
                <video controls playsinline hidden></video></div>
            <div class="ig-tools">
                <div class="ig-heading"><strong class="ig-name"></strong>
                    <div class="ig-inks" role="group" aria-label="Color de portada"></div>
                </div>
                <div class="ig-length">
                    <select class="ig-format" aria-label="Formato de publicación">
                        <option value="story">Story · 15–60 s</option>
                        <option value="reel">Reel · 15–60 s</option>
                    </select>
                    <label><input type="number" class="ig-seconds" min="15" max="60" step="1" inputmode="numeric" aria-label="Duración en segundos"> s</label>
                </div>
                <div class="ig-presets" role="group" aria-label="Duraciones rápidas"></div>
                <p class="ig-tip">Recomendado · 20 s</p>
                <div class="ig-wave"><span aria-hidden="true"></span><input class="ig-range" type="range" min="0" step="1" value="0" aria-label="Inicio del recorte en segundos"></div>
                <div class="ig-timing"><button type="button" data-step="-1" aria-label="Retroceder un segundo">−1 s</button>
                    <input class="ig-start" type="text" aria-label="Inicio en minutos y segundos" maxlength="10" spellcheck="false">
                    <button type="button" data-step="1" aria-label="Avanzar un segundo">+1 s</button></div>
                <p class="ig-window"></p>
                <button type="button" class="ig-phone" aria-expanded="false" hidden>Instagram en el celular · QR</button>
                <p class="ig-note" role="status"></p>
                <div class="ig-actions"><button type="button" class="ig-preview"></button>
                <button type="button" class="ig-export">Crear video</button></div>
                <div class="ig-result" hidden>
                    <button type="button" class="ig-share">Compartir video…</button>
                    <a class="ig-save">Descargar video</a>
                    <a class="ig-open" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" hidden>Abrir Instagram</a>
                </div>
                <div class="ig-transfer" hidden>
                    <img alt="QR" width="164" height="164" hidden>
                    <p>Escaneá el QR y creá el video en el celular. Se conservan el inicio, la duración y el formato.</p>
                    <button type="button" class="ig-copy-clip">Copiar enlace del recorte</button>
                </div>
                <div class="ig-links"><button type="button" class="ig-copy">Copiar enlace del set</button>
                <a class="ig-facebook" hidden target="_blank" rel="noopener noreferrer">Compartir solo el enlace en Facebook</a>
                <button type="button" class="ig-back">Volver a compartir</button></div>
            </div>`;
        const find = selector => box.querySelector(selector);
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
        let ink = selection?.ink === 'mustard' ? 'mustard' : 'ncc';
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
            const values = [15,20,30,45,60];
            find('.ig-presets').replaceChildren(...values.map(n => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.seconds = n;
                button.textContent = n + ' s';
                button.onclick = () => { requested = n; choose(start); };
                return button;
            }));
        }
        presets();
        const source = new Audio();
        source.preload = 'metadata';
        source.crossOrigin = 'anonymous';
        const sources = [...new Set([track.url, track.waveformUrl].filter(Boolean))];
        let duration = Number(track.duration) || 0, start = selection?.start ?? Math.floor(position || 0);
        let image, paint, context, output, monitor, analyser, level, bins, graph, file, objectURL;
        let operation, closed = false, resumeMain = false, cueTimer;
        const originalAudio = player.currentSrc;
        const phoneLink = () => new URL('/',url).href + clipHash(track.slug,format.value,start,seconds,ink);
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
                // The dialog is its own scroll container on narrow displays.
                dialog.scrollTop = dialog.scrollHeight;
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
        let printed, printedImage, printedInk;
        function draw() {
            if (!printed || printedImage !== image || printedInk !== ink) {
                printed = drawCard(canvas,track,image,start,seconds,ink);
                printedImage = image;
                printedInk = ink;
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
            const length = clipLength(requested,duration);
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
            note.textContent = !known ? 'Leyendo duración…' : !valid ? 'Este audio dura menos de 15 segundos.'
                : !supported ? 'Este navegador solo permite compartir el enlace.'
                : mime.startsWith('video/webm') ? 'Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.' : '';
            draw();
        }
        function loadSource() {
            source.src = sources.shift();
            source.load();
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
            if (sources.length) {
                if (operation && !operation.clock) return retrySource(operation);
                if (operation) cancel('No se pudo leer el audio. Volvé a intentar.');
                loadSource(); return;
            }
            if (operation) cancel('No se pudo leer el audio. Volvé a intentar.');
            preview.disabled = generate.disabled = true;
            note.textContent = 'No pudimos cargar el audio. Podés copiar el enlace del set.';
        };
        choose(start);
        loadSource();
        let fontPending = Boolean(document.fonts && !document.fonts.check('166px "Road Rage"'));
        if (fontPending) document.fonts.load('166px "Road Rage"').catch(() => {}).finally(() => {
            fontPending = false;
            printed = null;
            if (!closed && !operation?.clock) draw();
        });
        const cover = new Image();
        cover.crossOrigin = 'anonymous';
        cover.onload = () => {
            if (closed) return;
            image = cover;
            if (!operation?.clock) draw();
        };
        cover.onerror = () => { cover.onerror = null; cover.src = '/assets/social/calavera-metalica.webp'; };
        cover.src = track.animationPosterUrl || '/assets/social/calavera-metalica.webp';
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
            for (const button of swatches) button.disabled = busy;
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
            const encoded = new File(run.chunks, 'CARDU-' + track.slug + '-' + start + 's-' + seconds + 's-' + ink + '.' + ext, { type });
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
                recentClip = {track, url:track.url, start, seconds, ink, encoded};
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
            dialog.scrollTop = dialog.scrollHeight;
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
            if (!sources.length) return cancel('No se pudo ubicar ese momento del audio.');
            clearTimeout(run.startTimer);
            run.tries = 0;
            loadSource();
            playSource(run);
        }
        function cue(run) {
            if (!run || closed || operation !== run || run.ended || run.clock) return;
            clearTimeout(run.startTimer);
            if (run.recording && (fontPending || (!image && !cover.complete))) {
                run.startTimer = setTimeout(() => cue(run),40);
                return;
            }
            const state = cueState(source,start);
            if (state === 'seek') {
                if (run.tries >= 2) return retrySource(run);
                run.tries++;
                try { source.currentTime = start; }
                catch { return retrySource(run); }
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
        function playSource(run) {
            run.playing = false;
            source.muted = true;
            // Keep play() in the click gesture, but don't expose or record pre-roll.
            const attempt = ++run.attempt;
            try {
                if (source.readyState && Math.abs(source.currentTime - start) > .04) source.currentTime = start;
                source.play().catch(() => {
                    if (operation === run && attempt === run.attempt && !run.ended) retrySource(run);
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
            const run = { chunks:[], sound:false, recording, quick, direct:recording && !quick && direct(), tries:0, attempt:0 };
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
            dialog.scrollTop = dialog.scrollHeight;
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
                dialog.scrollTop = dialog.scrollHeight;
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
                    recentClip.start === start && recentClip.seconds === seconds && recentClip.ink === ink) {
                displayFile(recentClip.encoded,false);
            } else {
                runClip(true,true);
            }
        }
    }
    window.NCCInstagram = { open, recordingType, readClip, drawCard };
})();
