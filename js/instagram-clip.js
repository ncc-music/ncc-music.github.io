// A separate media element keeps clip seeking and recording off the main player's timeline.
(() => {
    const recommended = 20, minimum = 3;
    const formatLimit = format => format === 'reel' ? 1200 : 60;
    function clipLength(requested, duration, format) {
        const max = Math.min(formatLimit(format), Math.floor(duration));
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
    // Original 9:16 motion scenes. Playback time drives motion even if frames are skipped.
    function motionCard(canvas, track, image, start, style, seconds = recommended) {
        const c = canvas.getContext('2d');
        const tau = Math.PI*2, sin = Math.sin, cos = Math.cos;
        const accent = {techno:'#baff72',industrial:'#ffc04f',anime:'#ff4768'}[style];
        const rand = n => { const r = sin(n*63.37+123)*6174; return r-Math.floor(r); };
        function rect(x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
        function disc(x,y,r,color) {
            c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=color; c.fill();
        }
        function ring(r,width,color) {
            c.beginPath(); c.arc(0,0,r,0,tau); c.strokeStyle=color; c.lineWidth=width; c.stroke();
        }
        function line(x,y,u,v,width,color) {
            c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.lineWidth=width; c.strokeStyle=color; c.stroke();
        }
        function label(text,x,y,font,color,max=590) {
            c.fillStyle=color; c.font=font; c.textAlign='center'; c.fillText(text,x,y,max);
        }
        function gradient(y,end,colors) {
            const g=c.createLinearGradient(0,y,0,end);
            colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
            return g;
        }
        function skull(size) {
            if (!image) return;
            const a=size/Math.max(image.naturalWidth,image.naturalHeight);
            const w=image.naturalWidth*a,h=image.naturalHeight*a;
            c.save(); c.beginPath(); c.arc(0,0,size*.49,0,tau); c.clip();
            c.drawImage(image,-w/2,-h/2,w,h); c.restore();
        }
        function tunnel(t,bass) {
            rect(0,0,720,1280,'#050c0a');
            c.save(); c.translate(360,474); c.rotate(.14*sin(t*.72));
            for(let i=0;i<20;i++) {
                const z=((i+t*3.2)%20)/20, r=78*Math.pow(8,z);
                c.save(); c.rotate(z*1.16+.25*sin(t+z*4));
                c.beginPath();
                for(let j=0;j<8;j++) {
                    const a=(j+.5)*tau/8;
                    c.lineTo(r*cos(a),r*sin(a));
                }
                c.closePath(); c.strokeStyle=i%4?'#42867b':accent;
                c.globalAlpha=(1-z*z)*Math.min(1,z*6);
                c.lineWidth=i%4?1.6:3+bass*5; c.stroke(); c.restore();
            }
            for(let i=0;i<90;i++) {
                const a=i*2.4, z=(rand(i)+t*.38)%1, r=95+450*z*z;
                line(r*cos(a),r*sin(a),(r+30*z*z)*cos(a),(r+30*z*z)*sin(a),1.5,'#cdffda99');
            }
            disc(0,0,128,'#050a08'); ring(126,2,accent); skull(220);
            c.restore();
        }
        function gear(x,y,r,teeth,angle) {
            c.save(); c.translate(x,y); c.rotate(angle);
            const steel=gradient(-r,r,['#191817','#898276','#292929','#625e53','#191919']);
            c.beginPath();
            for(let j=0;j<teeth*4;j++) {
                const a=j*tau/(teeth*4),d=j%4<2?r:r-14;
                c.lineTo(d*cos(a),d*sin(a));
            }
            c.closePath(); c.fillStyle=steel; c.fill(); c.strokeStyle='#a79c80'; c.lineWidth=1.5; c.stroke();
            ring(r-25,4,'#151412'); ring(r-32,1,'#ddd1ac');
            for(let j=0;j<12;j++) {
                c.rotate(tau/12);
                disc(0,r-48,7,'#100f0c'); disc(0,r-49,4,'#968775');
            }
            disc(0,0,r-62,'#100f0e'); ring(r-61,3,'#6f5b42'); c.restore();
        }
        function machine(t,bass) {
            rect(0,0,720,1280,gradient(0,960,['#0f0e0c','#423327','#100e0c']));
            for(let i=0;i<16;i++) rect(i*48,0,5,1050,'#03040588');
            for(let i=0;i<2;i++){
                const x=i?660:36, y=300+sin(t*3+i*Math.PI)*120;
                rect(x,0,24,860,'#24201b'); rect(x+6,0,6,860,'#897a60');
                rect(x-12,y,48,174,'#171514');
                for(let j=0;j<6;j++) line(x-10,y+30+j*22,x+34,y+4+j*22,9,'#cc882c');
            }
            gear(76,231,143,24,-t*.72);
            gear(644,709,143,24,-t*.72);
            gear(360,470,239,40,t*.432);
            c.save(); c.translate(360,470); ring(161,3+bass*5,accent);
            for(let i=0;i<60;i++){c.rotate(tau/60);rect(-1,144,2,i%5?5:10,'#fda94d');}
            skull(266); c.restore();
            for(let i=0;i<95;i++) {
                const a=(t*.87+rand(i))%1, vx=rand(i+130)*540-190;
                const x=142+vx*a, y=521-350*a*rand(i+300)+590*a*a;
                line(x,y,x-vx*.018,y+(350*rand(i+300)-1180*a)*.018,1+rand(i),i%4?'#ff8c37':'#fff7bc');
            }
        }
        function night(t,bass) {
            rect(0,0,720,1280,gradient(0,830,['#09081a','#382255','#ae305e','#141029']));
            disc(515,343,141,'#fe5566'); disc(560,312,117,'#321932');
            for(let j=0;j<3;j++){
                for(let i=0;i<21;i++){
                    const seed=i+50*j,x=(i*61+1260-(t*(10+j*25))%1281)%1281-90;
                    const y=390+100*j+rand(seed)*170;
                    rect(x,y,64,950,['#38203d','#1a1530','#0b0b1c'][j]);
                    rect(x+26,y-58,2,60,'#141225');
                    if(i%3===0) disc(x+27,y-58,2+bass*2,accent);
                    for(let k=0;k<24;k++) if(rand(seed*34+k)>.63)
                        rect(x+6+k%4*13,y+12+Math.floor(k/4)*21,6,3,k%3?'#fd7173':'#88e4ee');
                }
            }
            // Cel-shaded eye, moving iris and hair in the foreground.
            c.save(); c.translate(272,470+sin(t*1.7)*5); c.rotate(-.14);
            const blink=1-.98*Math.pow(Math.max(0,cos(t*1.54+1)),120);
            c.save(); c.scale(1,blink);
            c.beginPath(); c.moveTo(-225,-46); c.quadraticCurveTo(-18,-124,195,-18);
            c.quadraticCurveTo(18,139,-225,-46); c.closePath();
            c.fillStyle='#f0bcc4'; c.fill(); c.save(); c.clip();
            c.translate(5+sin(t*.9)*25,-13);
            disc(0,0,87,'#100921');disc(0,0,75,gradient(-70,66,['#270e3a','#ef225d','#ffb185']));
            disc(0,0,37+bass*8,'#0e071c'); ring(55,2,'#ffa897');
            disc(-25,-20,14,'#fff');disc(29,36,6,'#fff0ec');c.restore();
            c.lineWidth=8;c.strokeStyle='#0c0818';c.stroke();c.restore();
            c.beginPath(); c.moveTo(-290,-95*blink); c.quadraticCurveTo(-30,-132*blink,215,-12*blink);
            c.quadraticCurveTo(-24,-90*blink,-226,-23*blink); c.fillStyle='#090615';c.fill();
            line(-213,-163,-1,-110,13,'#100820');
            for(let k=0;k<6;k++){
                const x=-382+k*78,wind=sin(t*2.4+k*.6)*23;
                c.beginPath(); c.moveTo(x,-610);c.quadraticCurveTo(x+48,-218,x-78+wind,150-k*34);
                c.quadraticCurveTo(x+137,-139,x+120,-615);c.fillStyle=k%2?'#171028':'#090918';c.fill();
                c.strokeStyle='#573362';c.lineWidth=2;c.stroke();
            }
            c.restore();
            for(let i=0;i<100;i++){
                const y=(rand(i)*1280+t*(380+rand(i+132)*470))%1280,x=(rand(i+91)*900-y*.135+900)%900;
                line(x,y,x-5,y+34,1.5,'#d6c8ff55');
            }
            for(let y=0;y<1000;y+=6)rect(0,y,720,2,'#09072330');
        }
        const scene={techno:tunnel,industrial:machine,anime:night}[style];
        const shade=gradient(630,960,['#08090a00','#08090ae0','#08090a']);
        const title=track.name.toUpperCase();
        return (fraction,bass=0,bins) => {
            const t=fraction*seconds;
            scene(t,bass);
            rect(0,0,720,290,gradient(0,290,['#08090af0','#08090a00']));
            rect(0,630,720,330,shade);rect(0,960,720,320,'#08090a');
            label('C A R D Ú',360,182,'bold 32px Arial', '#ffffff');
            label(title,360,834,'bold 53px Arial', '#fff',582);
            label(time(start+t)+'   /   '+time(start+seconds),360,887,'22px monospace','#d6d7da');
            for(let i=0;i<84;i++){
                const bin=Math.floor(Math.pow(i/84,2)*215);
                const h=6+(bins?bins[bin]*.27:12+26*rand(i));
                rect(110+i*6,955-h/2,4,h,i/84<=fraction?accent:'#676669');
            }
            label('NCC.AR',360,1065,'58px "Road Rage",Impact,sans-serif',accent);
        };
    }

    function drawCard(canvas, track, image, start, seconds = recommended) {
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

    function open({ dialog, track, url, player, position, copy, platform = 'Instagram', facebookURL }) {
        const box = document.createElement('section');
        box.className = 'ig-clip';
        box.innerHTML = `
            <div class="ig-art"><canvas width="720" height="1280" aria-label="Vista previa de la historia"></canvas>
                <video controls playsinline hidden></video></div>
            <div class="ig-tools">
                <strong class="ig-name"></strong>
                <select class="ig-style" aria-label="Animación">
                    <option value="techno">Techno · Tunnel</option>
                    <option value="industrial">Industrial · Reactor</option>
                    <option value="anime">Dark Anime · Neon Rain</option>
                    <option value="classic">NCC · Original</option>
                </select>
                <div class="ig-length">
                    <select class="ig-format" aria-label="Formato de publicación">
                        <option value="story">Story · 60 s máx.</option>
                        <option value="reel">Reel · 20 min máx.</option>
                    </select>
                    <label><input type="number" class="ig-seconds" min="3" step="1" inputmode="numeric" aria-label="Duración en segundos"> s</label>
                </div>
                <div class="ig-presets" role="group" aria-label="Duraciones rápidas"></div>
                <p class="ig-tip">Recomendado · 20 s</p>
                <input class="ig-range" type="range" min="0" step="1" value="0" aria-label="Inicio del recorte en segundos">
                <div class="ig-timing"><button type="button" data-step="-1" aria-label="Retroceder un segundo">−1 s</button>
                    <input class="ig-start" type="text" aria-label="Inicio en minutos y segundos" maxlength="10" spellcheck="false">
                    <button type="button" data-step="1" aria-label="Avanzar un segundo">+1 s</button></div>
                <p class="ig-window"></p>
                <button type="button" class="ig-preview"></button>
                <button type="button" class="ig-export">Crear video</button>
                <div class="ig-result" hidden>
                    <button type="button" class="ig-share">Compartir video…</button>
                    <a class="ig-save">Descargar video</a>
                </div>
                <p class="ig-note" role="status"></p>
                <button type="button" class="ig-copy">Copiar enlace del set</button>
                <a class="ig-facebook" hidden target="_blank" rel="noopener noreferrer">Compartir solo el enlace en Facebook</a>
                <button type="button" class="ig-back">Volver a compartir</button>
            </div>`;
        const find = selector => box.querySelector(selector);
        const canvas = find('canvas'), video = find('video'), slider = find('.ig-range'), input = find('.ig-start');
        const preview = find('.ig-preview'), generate = find('.ig-export'), result = find('.ig-result');
        const note = find('.ig-note'), send = find('.ig-share'), save = find('.ig-save');
        const heading = dialog.querySelector('h2'), oldTitle = heading.textContent;
        heading.textContent = platform;
        const style = find('.ig-style');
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
        let requested = recommended, seconds = recommended;
        const exportLabel = () => (mime.startsWith('video/mp4') ? 'Crear MP4 · ' : 'Crear video · ') + seconds + ' s';
        function presets() {
            const values = format.value === 'story' ? [10,15,20,30,60] : [20,30,60,90,180];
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
        let duration = Number(track.duration) || 0, start = Math.floor(position || 0);
        let image, paint, context, output, analyser, level, graph, file, objectURL;
        let operation, closed = false, resumeMain = false, bins, idle;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
            clearInterval(idle);
            const animated = style.value !== 'classic';
            paint = animated ? motionCard(canvas,track,image,start,style.value,seconds) : drawCard(canvas,track,image,start,seconds);
            paint(0);
            if (animated && !reduceMotion.matches) {
                const began = performance.now();
                idle = setInterval(() => {
                    if (!closed && !operation && !file && !document.hidden) paint(((performance.now()-began)/(seconds*1000))%1);
                }, 66);
            }
        }
        function choose(value) {
            if (operation) return;
            resetFile();
            const known = Number.isFinite(duration) && duration > 0;
            const length = clipLength(requested,duration,format.value);
            const valid = length > 0;
            seconds = length || recommended;
            lengthInput.max = known ? Math.max(minimum,Math.min(formatLimit(format.value),Math.floor(duration))) : formatLimit(format.value);
            lengthInput.value = seconds;
            for (const button of box.querySelectorAll('[data-seconds]')) {
                button.disabled = !valid || Number(button.dataset.seconds) > Number(lengthInput.max);
                button.setAttribute('aria-pressed', String(valid && Number(button.dataset.seconds) === seconds));
            }
            preview.textContent = 'Escuchar ' + seconds + ' s';
            generate.textContent = exportLabel();
            find('.ig-tip').textContent = !valid || duration < recommended ? '' : seconds > 60
                ? 'La exportación se hace en tiempo real. Mantené la pantalla activa.'
                : 'Recomendado · 20 s';
            if (known) start = clampStart(Math.round(value),duration,seconds);
            slider.max = valid ? Math.floor(duration - seconds) : 0;
            slider.value = start;
            slider.setAttribute('aria-valuetext',time(start));
            input.value = time(start);
            find('.ig-window').textContent = valid ? time(start) + ' – ' + time(start+seconds) + '  /  ' + time(duration) : '';
            for (const control of box.querySelectorAll('input,[data-step],.ig-preview')) control.disabled = !valid;
            generate.disabled = !supported || !valid;
            note.textContent = !known ? 'Leyendo duración…' : !valid ? 'Este audio dura menos de 3 segundos.'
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
        format.onchange = () => {
            requested = Math.min(seconds,formatLimit(format.value));
            presets();
            choose(start);
        };
        lengthInput.onchange = () => {
            requested = clipLength(lengthInput.valueAsNumber,duration,format.value);
            choose(start);
        };
        lengthInput.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); lengthInput.blur(); } };
        style.onchange = () => choose(start);
        slider.oninput = () => choose(+slider.value);
        input.onchange = () => {
            const value = parseTime(input.value);
            choose(value ?? start);
            if (value == null) note.textContent = 'Usá mm:ss o hh:mm:ss.';
        };
        input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } };
        for (const step of box.querySelectorAll('[data-step]')) step.onclick = () => choose(start + Number(step.dataset.step));
        function lock(busy, recording) {
            for (const item of box.querySelectorAll('input,select,[data-step]')) item.disabled = busy;
            preview.disabled = busy && recording;
            generate.disabled = !supported || (busy && !recording);
            for (const item of box.querySelectorAll('[data-seconds]')) item.disabled = busy || +item.dataset.seconds > +lengthInput.max;
            preview.textContent = busy && !recording ? 'Detener escucha' : 'Escuchar ' + seconds + ' s';
            generate.textContent = busy && recording ? 'Cancelar video' : exportLabel();
        }
        function stop(run) {
            clearTimeout(run.startTimer);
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
        async function showFile(run) {
            if (closed || operation !== run) return;
            if (!run.ended || !run.sound || !run.chunks.length) return cancel('No se pudo completar el video con sonido. Probá otro tramo o navegador.');
            const type = mime.split(';')[0];
            const ext = type === 'video/mp4' ? 'mp4' : 'webm';
            const encoded = new File(run.chunks, 'CARDU-' + track.slug + '-' + start + 's-' + seconds + 's-' + style.value + '.' + ext, { type });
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
            file = encoded;
            objectURL = URL.createObjectURL(file);
            video.src = save.href = objectURL;
            save.download = file.name;
            save.textContent = 'Descargar ' + ext.toUpperCase();
            try { send.hidden = !(navigator.share && navigator.canShare?.({ files:[file] })); }
            catch { send.hidden = true; }
            canvas.hidden = generate.hidden = true;
            video.hidden = result.hidden = false;
            note.textContent = send.hidden ? 'Guardá el video y subilo a Instagram o Facebook.' : 'Compartí el video con Instagram o Facebook. Si la app no aparece, descargalo.';
        }
        function prepareAudio() {
            if (!context) {
                context = new (window.AudioContext || window.webkitAudioContext)();
                graph = context.createMediaElementSource(source);
                analyser = context.createAnalyser();
                analyser.fftSize = 1024;
                level = new Float32Array(analyser.fftSize);
                bins = new Uint8Array(analyser.frequencyBinCount);
                output = context.createMediaStreamDestination();
                graph.connect(analyser);
                analyser.connect(output);
                analyser.connect(context.destination);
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
            if (analyser && style.value !== 'classic') analyser.getByteFrequencyData(bins);
            const bass = bins ? (bins[1]+bins[2]+bins[3])/765 : 0;
            paint(Math.min(1, Math.max(0,elapsed / seconds)),bass,bins);
            const remaining = Math.max(0,Math.ceil(seconds - elapsed));
            if (remaining !== run.remaining) {
                run.remaining = remaining;
                note.textContent = (run.recorder ? 'Creando video · ' : 'Escuchando · ') + remaining + ' s';
            }
            // Leave two frames for encoder rounding at platform boundaries.
            const end = seconds === formatLimit(format.value) && run.recorder ? seconds - .08 : seconds;
            if (elapsed >= end || source.ended) {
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
        function begin(run) {
            if (!run || operation !== run || run.ended || source.seeking) return;
            clearTimeout(run.startTimer);
            // A cold audio device can fire "playing" before the media clock advances.
            if (run.recorder && !run.clock && (context.state !== 'running' || source.currentTime <= start)) {
                run.startTimer = setTimeout(() => begin(run), 10);
                return;
            }
            try {
                if (Math.abs(source.currentTime - start) > 0.5 && !run.clock) return cancel('No se pudo ubicar ese momento del audio.');
                if (run.recorder?.state === 'inactive') {
                    paint(0);
                    run.recorder.start();
                }
                else if (run.recorder?.state === 'paused') run.recorder.resume();
                if (!run.clock) run.clock = setInterval(() => tick(run),40);
                tick(run);
            } catch { cancel('El navegador no pudo iniciar la grabación.'); }
        };
        source.onplaying = () => begin(operation);
        source.onended = () => { if (operation) tick(operation); };
        async function runClip(recording) {
            if (operation) { cancel(); return; }
            if (!player.paused) { resumeMain = true; player.pause(); }
            video.pause();
            paint(0);
            const run = { chunks:[], sound:false };
            operation = run;
            lock(true,recording);
            note.textContent = 'Cargando el fragmento…';
            try {
                if (recording || (style.value !== 'classic' && (window.AudioContext || window.webkitAudioContext))) prepareAudio();
                if (recording) prepareRecording(run);
                run.timeout = setTimeout(() => { if (operation === run) cancel('La carga tardó demasiado. Volvé a intentar.'); },(seconds+70)*1000);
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
            catch (err) { if (err.name !== 'AbortError') note.textContent = 'Guardá el video y subilo a Instagram o Facebook.'; }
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
            clearInterval(idle);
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
    }
    window.NCCInstagram = { open, recordingType };
})();
