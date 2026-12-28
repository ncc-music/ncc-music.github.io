// A separate media element keeps clip seeking and recording off the main player's timeline.
(() => {
    const seconds = 20;
    const clampStart = (value, duration) => Math.max(0, Math.min(value, Math.max(0, Math.floor(duration - seconds))));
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
    function drawCard(canvas, track, image, start) {
        const ctx = canvas.getContext('2d');
        const green = '#adc98a';
        ctx.fillStyle = '#0b0c0c'; ctx.fillRect(0,0,720,1280);
        const glow = ctx.createRadialGradient(360,455,30,360,480,600);
        glow.addColorStop(0,'#34462c'); glow.addColorStop(1,'#0b0c0c');
        ctx.fillStyle = glow; ctx.fillRect(0,0,720,1080);
        ctx.textAlign = 'center';
        ctx.fillStyle = green; ctx.font = 'bold 26px Arial, sans-serif';
        ctx.fillText('C A R D Ú',360,178);
        if (image) {
            const scale = 470 / Math.max(image.naturalWidth, image.naturalHeight);
            const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
            ctx.drawImage(image,360-w/2,465-h/2,w,h);
        }
        ctx.fillStyle = '#fafafa'; ctx.font = 'bold 50px Arial, sans-serif';
        const words = track.name.split(/\s+/);
        const lines = [''];
        for (const word of words) {
            const i = lines.length-1, next = (lines[i] + ' ' + word).trim();
            if (i === 0 && lines[i] && ctx.measureText(next).width > 590) lines.push(word);
            else lines[i] = next;
        }
        lines.forEach((line,i) => ctx.fillText(line,360,799-(lines.length-1)*27+i*56,600));
        ctx.font = '22px monospace'; ctx.fillStyle = '#bec1b9';
        ctx.fillText(time(start) + '  —  ' + time(start + seconds),360,894);
        ctx.fillStyle = green; ctx.font = '54px "Road Rage", Impact, sans-serif';
        ctx.fillText('NCC.AR',360,1100);
        // Reuse the static artwork. Only the progress strip changes on each frame.
        const peaks = track.peaks || [];
        return fraction => {
            ctx.fillStyle = '#0b0c0c'; ctx.fillRect(0,920,720,122);
            for (let i = 0; i < 100; i++) {
                const peak = peaks[Math.floor(i * peaks.length / 100)];
                const h = Math.min(94, 6 + (Number(peak) || 0) * 88);
                ctx.fillStyle = i < fraction * 100 ? green : '#64685f';
                ctx.fillRect(61 + i*6,981 - h/2,4,h);
            }
        };
    }

    function open({ dialog, track, url, player, position, copy }) {
        const box = document.createElement('section');
        box.className = 'ig-clip';
        box.innerHTML = `
            <div class="ig-art"><canvas width="720" height="1280" aria-label="Vista previa de la historia"></canvas>
                <video controls playsinline hidden></video></div>
            <div class="ig-tools">
                <strong class="ig-name"></strong>
                <p class="ig-tip">Elegí el inicio. El recorte dura 20 segundos.</p>
                <input class="ig-range" type="range" min="0" step="1" value="0" aria-label="Inicio del recorte en segundos">
                <div class="ig-timing"><button type="button" data-step="-1" aria-label="Retroceder un segundo">−1 s</button>
                    <input class="ig-start" type="text" aria-label="Inicio en minutos y segundos" maxlength="10" spellcheck="false">
                    <button type="button" data-step="1" aria-label="Avanzar un segundo">+1 s</button></div>
                <p class="ig-window"></p>
                <button type="button" class="ig-preview">Escuchar 20 s</button>
                <button type="button" class="ig-export">Crear video</button>
                <div class="ig-result" hidden>
                    <button type="button" class="ig-share">Compartir video…</button>
                    <a class="ig-save">Descargar video</a>
                </div>
                <p class="ig-note" role="status"></p>
                <button type="button" class="ig-copy">Copiar enlace del set</button>
                <button type="button" class="ig-back">Volver a compartir</button>
            </div>`;
        const find = selector => box.querySelector(selector);
        const canvas = find('canvas'), video = find('video'), slider = find('.ig-range'), input = find('.ig-start');
        const preview = find('.ig-preview'), generate = find('.ig-export'), result = find('.ig-result');
        const note = find('.ig-note'), send = find('.ig-share'), save = find('.ig-save');
        const heading = dialog.querySelector('h2'), oldTitle = heading.textContent;
        heading.textContent = 'Instagram';
        find('.ig-name').textContent = track.name;
        dialog.classList.add('ig-mode');
        dialog.append(box);
        dialog.scrollTop = 0;
        const mime = recordingType();
        const supported = Boolean(mime && canvas.captureStream && (window.AudioContext || window.webkitAudioContext));
        const exportLabel = mime.startsWith('video/mp4') ? 'Crear MP4 · 20 s' : 'Crear video · 20 s';
        generate.textContent = exportLabel;
        const source = new Audio();
        source.preload = 'metadata';
        source.crossOrigin = 'anonymous';
        const sources = [...new Set([track.url, track.waveformUrl].filter(Boolean))];
        let duration = Number(track.duration) || 0, start = Math.floor(position || 0);
        let image, paint, context, output, analyser, level, graph, file, objectURL;
        let operation, closed = false, resumeMain = false;
        const originalAudio = player.currentSrc;
        function resetFile() {
            video.pause();
            if (objectURL) {
                video.removeAttribute('src'); video.load();
                URL.revokeObjectURL(objectURL);
                objectURL = null; file = null;
            }
            result.hidden = video.hidden = true;
            canvas.hidden = false;
            generate.hidden = false;
        }
        function draw() {
            paint = drawCard(canvas, track, image, start);
            paint(0);
        }
        function choose(value) {
            if (operation) return;
            resetFile();
            const known = Number.isFinite(duration) && duration > 0;
            const valid = known && duration >= seconds;
            if (known) start = clampStart(Math.round(value),duration);
            slider.max = valid ? Math.floor(duration - seconds) : 0;
            slider.value = start;
            slider.setAttribute('aria-valuetext',time(start));
            input.value = time(start);
            find('.ig-window').textContent = valid ? time(start) + ' – ' + time(start+seconds) + '  /  ' + time(duration) : '';
            for (const control of box.querySelectorAll('input,[data-step],.ig-preview')) control.disabled = !valid;
            generate.disabled = !supported || !valid;
            note.textContent = !known ? 'Leyendo duración…' : !valid ? 'Este audio dura menos de 20 segundos.'
                : !supported ? 'Este navegador solo permite compartir el enlace.'
                : mime.startsWith('video/webm') ? 'Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.' : '';
            draw();
        }
        function loadSource() {
            source.src = sources.shift();
            source.load();
        }
        source.onloadedmetadata = () => {
            if (closed || operation || file || !Number.isFinite(source.duration)) return;
            duration = source.duration;
            choose(start);
        };
        source.onerror = () => {
            if (closed) return;
            if (operation) cancel('No se pudo leer el audio. Volvé a intentar.');
            if (sources.length) { loadSource(); return; }
            preview.disabled = generate.disabled = true;
            note.textContent = 'No pudimos cargar el audio. Podés copiar el enlace del set.';
        };
        choose(start);
        loadSource();
        const cover = new Image();
        cover.crossOrigin = 'anonymous';
        cover.onload = () => { if (!closed && !operation) { image = cover; draw(); } };
        cover.onerror = () => { cover.onerror = null; cover.src = '/assets/social/calavera-metalica.webp'; };
        cover.src = track.animationPosterUrl || '/assets/social/calavera-metalica.webp';
        slider.oninput = () => choose(+slider.value);
        input.onchange = () => {
            const value = parseTime(input.value);
            choose(value ?? start);
            if (value == null) note.textContent = 'Usá mm:ss o hh:mm:ss.';
        };
        input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } };
        for (const step of box.querySelectorAll('[data-step]')) step.onclick = () => choose(start + Number(step.dataset.step));
        function lock(busy, recording) {
            for (const item of box.querySelectorAll('input,[data-step]')) item.disabled = busy;
            preview.disabled = busy && recording;
            generate.disabled = !supported || (busy && !recording);
            preview.textContent = busy && !recording ? 'Detener escucha' : 'Escuchar 20 s';
            generate.textContent = busy && recording ? 'Cancelar video' : exportLabel;
        }
        function stop(run) {
            clearInterval(run.clock);
            clearTimeout(run.timeout);
            source.pause();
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
        function showFile(run) {
            if (closed || operation !== run) return;
            if (!run.ended || !run.sound || !run.chunks.length) return cancel('No se pudo completar el video con sonido. Probá otro tramo o navegador.');
            operation = null;
            lock(false,false);
            const type = mime.split(';')[0];
            const ext = type === 'video/mp4' ? 'mp4' : 'webm';
            file = new File(run.chunks, 'CARDU-' + track.slug + '-' + start + 's.' + ext, { type });
            objectURL = URL.createObjectURL(file);
            video.src = save.href = objectURL;
            save.download = file.name;
            save.textContent = 'Descargar ' + ext.toUpperCase();
            try { send.hidden = !(navigator.share && navigator.canShare?.({ files:[file] })); }
            catch { send.hidden = true; }
            canvas.hidden = generate.hidden = true;
            video.hidden = result.hidden = false;
            note.textContent = send.hidden ? 'Guardá el video y elegilo desde Instagram.' : 'Elegí Instagram en el menú del teléfono. Para agregar el enlace usá el sticker Enlace.';
        }
        function prepareRecording(run) {
            if (!context) {
                context = new (window.AudioContext || window.webkitAudioContext)();
                graph = context.createMediaElementSource(source);
                analyser = context.createAnalyser();
                analyser.fftSize = 1024;
                level = new Float32Array(analyser.fftSize);
                output = context.createMediaStreamDestination();
                graph.connect(analyser);
                analyser.connect(output);
                analyser.connect(context.destination);
            }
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
            paint(Math.min(1, Math.max(0,elapsed / seconds)));
            const remaining = Math.max(0,Math.ceil(seconds - elapsed));
            if (remaining !== run.remaining) {
                run.remaining = remaining;
                note.textContent = (run.recorder ? 'Creando video · ' : 'Escuchando · ') + remaining + ' s';
            }
            if (elapsed >= seconds || source.ended) {
                run.ended = true;
                if (elapsed < seconds - 0.25) return cancel('El audio terminó antes de completar el recorte.');
                if (!run.recorder) return cancel();
                stop(run);
                note.textContent = 'Preparando el archivo…';
            }
        }
        source.onwaiting = () => {
            const rec = operation?.recorder;
            if (rec?.state === 'recording') rec.pause();
        };
        source.onplaying = () => {
            const run = operation;
            if (!run || run.ended || source.seeking) return;
            try {
                if (Math.abs(source.currentTime - start) > 0.5 && !run.clock) return cancel('No se pudo ubicar ese momento del audio.');
                if (run.recorder?.state === 'inactive') run.recorder.start();
                else if (run.recorder?.state === 'paused') run.recorder.resume();
                if (!run.clock) run.clock = setInterval(() => tick(run),40);
                tick(run);
            } catch { cancel('El navegador no pudo iniciar la grabación.'); }
        };
        source.onended = () => { if (operation) tick(operation); };
        async function runClip(recording) {
            if (operation) { cancel(); return; }
            if (!player.paused) { resumeMain = true; player.pause(); }
            video.pause();
            const run = { chunks:[], sound:false };
            operation = run;
            lock(true,recording);
            note.textContent = 'Cargando el fragmento…';
            try {
                if (recording) prepareRecording(run);
                run.timeout = setTimeout(() => { if (operation === run) cancel('La carga tardó demasiado. Volvé a intentar.'); },90000);
                source.currentTime = start;
                await Promise.all([context?.resume(),source.play()]);
            } catch {
                if (operation === run) cancel('No se pudo iniciar el recorte. Revisá el audio o probá otro navegador.');
            }
        }
        preview.onclick = () => runClip(false);
        generate.onclick = () => runClip(true);
        send.onclick = async () => {
            try { await navigator.share({ files:[file] }); }
            catch (err) { if (err.name !== 'AbortError') note.textContent = 'Descargá el archivo y abrilo desde Instagram.'; }
        };
        find('.ig-copy').onclick = async () => {
            note.textContent = await copy(url) ? 'Enlace copiado para el sticker de Instagram.' : url;
        };
        function visibility() {
            if (document.hidden && operation) cancel('Mantené la página visible durante el recorte.');
        }
        function dispose() {
            if (closed) return;
            closed = true;
            dialog.removeEventListener('close',dispose);
            document.removeEventListener('visibilitychange',visibility);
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
            dialog.querySelector('[aria-label="Compartir en Instagram"]')?.focus();
        };
    }
    window.NCCInstagram = { open, recordingType };
})();
