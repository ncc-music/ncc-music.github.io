// One saved document supplies the editable public sections.
(() => {
    let snapshot, editor, section, saving = false;
    const fields = {
        sets: [['title', 'Nombre de la colección', 120], ['genres', 'Descripción musical', 200], ['description', 'Texto de presentación', 500]],
        about: [['title', 'Nombre', 120], ['body', 'Biografía · Español', 10000, true], ['body_en', 'Biografía · English', 10000, true], ['body_ja', 'Biografía · 日本語', 10000, true], ['bookingEmail', 'Correo de BOOK ME', 254]],
        tour: [['title', 'Título', 120], ['body', 'Fechas y lugares · una fecha por línea', 10000, true]],
        footer: [['text_es', 'Leyenda · Español', 240], ['text_en', 'Leyenda · English', 240], ['text_ja', 'Leyenda · 日本語', 240]],
        manifesto: [['title_en', 'Título · English', 160], ['author_en', 'Autor · English', 200], ['body_en', 'Texto · English', 20000, true], ['title_es', 'Título · Español', 160], ['author_es', 'Autor · Español', 200], ['body_es', 'Texto · Español', 20000, true]]
    };
    const names = { sets: 'Sets', about: 'About', tour: 'Tour Dates', manifesto: 'Manifesto', footer: 'pie de página' };
    // Use the new bio only for the previous placeholder and the original site default.
    const previousBios = new Set([
        'Buenos Aires, Argentina. Does it matter? ENJOY THE MUSIC! x) Loosless Quality Flac 16-bit. 44.1kHz',
        'Does it matter? Enjoy the music! x) Sets en audio lossless, FLAC y WAV.'
    ]);
    const defaultFooter = Object.fromEntries(['es','en','ja','de'].map(lang => ['text_' + lang, document.getElementById('footer-dedication-' + lang)?.textContent || '']));
    const langs = ['es', 'en', 'ja', 'de'];
    const defaultBios = Object.fromEntries(langs.map(lang => [lang, Array.from(document.querySelectorAll(`.about-language[lang="${lang}"] p`), p => p.textContent).join('\n\n')]));
    const defaultBio = defaultBios.es;
    const normalize = text => String(text ?? '').replace(/\s+/g, ' ').trim();
    const previousLocalizedBios = {
    "es": "Conocí la música electrónica a principios de 2003 y desde entonces no la pude dejar.\n\nCasi 24 años después, desde Buenos Aires, quiero compartir con ustedes algunos de los temas que más me marcaron en todo este tiempo.\n\nPara mí, la música electrónica se hizo para escucharla con todos sus detalles. Por eso creé NCC. Acá pueden escuchar mis sets en FLAC y WAV, sin pérdida de calidad, tal como los grabé.\n\n¡Que lo disfruten!",
    "en": "I discovered electronic music in early 2003 and I’ve been hooked ever since.\n\nNearly 24 years later, from Buenos Aires, I want to share some of the tracks that have stayed with me all these years.\n\nTo me, electronic music is meant to be heard in full detail. That’s why I built NCC. Here you can stream my sets in lossless FLAC and WAV, just as I recorded them.\n\nEnjoy!",
    "ja": "2003年の初めにエレクトロニック・ミュージックと出会って以来、ずっと夢中です。\n\nあれからもうすぐ24年。今も心に残っている曲を、ブエノスアイレスから皆さんに届けたいと思っています。\n\nエレクトロニック・ミュージックは、細かな音まで聴いてこそだと思います。そんな思いでNCCを作りました。ここでは僕のDJセットを、録音したままの音質で、ロスレスのFLACとWAVで聴けます。\n\n楽しんでください！"
};
    previousBios.add(normalize(previousLocalizedBios.es));
    previousBios.add(normalize(previousLocalizedBios.es.replace('¡Que lo disfruten!', 'Enjoy!')));
    const previousFooter = {
        text_es: 'Creado con ❤️ para los amantes de la música.',
        text_en: 'Made with ❤️ for music lovers.',
        text_ja: '音楽を愛する人たちのために、愛を込めて。'
    };
    async function request(path, options = {}) {
        const response = await fetch('/api/' + path, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000) });
        let result;
        try { result = await response.json(); } catch { throw new Error('La edición todavía no está disponible.'); }
        if (!response.ok) throw new Error(result.error || 'No pudimos guardar los cambios.');
        if (['info@ncc.ar', 'bookings@ncc.ar'].includes(result.content?.about?.bookingEmail)) {
            result.content.about.bookingEmail = 'zara@ncc.ar';
        }
        const bio = result.content?.about?.body;
        if (defaultBio && previousBios.has(normalize(bio))) result.content.about.body = defaultBio;
        if (result.content?.about) {
            const about = result.content.about;
            // Keep existing localized edits; give previously monolingual records a language-specific default.
            for (const lang of ['en','ja']) {
                if (typeof about['body_' + lang] !== 'string' || !about['body_' + lang].trim() || normalize(about['body_' + lang]) === normalize(previousLocalizedBios[lang])) about['body_' + lang] = defaultBios[lang];
            }
        }
        if (result.content?.footer) for (const field of Object.keys(previousFooter)) {
            if (result.content.footer[field] === previousFooter[field]) result.content.footer[field] = defaultFooter[field];
        }
        return result;
    }
    function node(tag, text, className) {
        const element = document.createElement(tag); if (text !== undefined) element.textContent = text;
        if (className) element.className = className; return element;
    }
    function paragraphs(parent, text) {
        text.split(/\n\s*\n/).filter(Boolean).forEach(part => parent.append(node('p', part, 'content-paragraph')));
    }
    function renderTourDates(list, body) {
        list.replaceChildren();
        const datePattern = /^(?:[•*–—-]\s*)?((?:(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2})|(?:\d{1,2}[-/.]\d{1,2}(?:[-/.]\d{2,4})?)|(?:\d{1,2}\s+(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(?:de\s+)?\d{4})?)|(?:\d{4})))(?=$|\s|[–—:|,])/i;
        const monthPattern = /^(?:[•*–—-]\s*)?((?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(?:de\s+)?\d{4})?)(?=$|\s|[–—:|,.-])/i;
        const bookingPattern = /\bopen\s+for\s+bookings?\b/i;
        function bookingStatus(value) {
            const label = node('span', value, 'tour-booking-status');
            return label;
        }
        let active = null;
        String(body || '').split(/\r?\n/).forEach(line => {
            const value = line.trim();
            if (!value) { active = null; return; }
            const month = value.match(monthPattern);
            if (month) {
                active = null;
                const header = node('div', '', 'tour-month-heading');
                header.append(node('h3', month[1], 'tour-month-name'));
                const rest = value.slice(month[0].length).replace(/^[\s–—:|,.-]+/, '');
                if (rest) header.append(bookingPattern.test(rest) ? bookingStatus(rest) : node('span', rest, 'tour-month-note'));
                list.append(header);
                return;
            }
            if (bookingPattern.test(value) && !datePattern.test(value)) {
                active = null;
                list.append(bookingStatus(value));
                return;
            }
            const match = value.match(datePattern);
            if (match) {
                const row = node('article', '', 'tour-date-row');
                const date = node('div', match[1], 'tour-date-value');
                active = node('div', '', 'tour-date-details');
                const detail = value.slice(match[0].length).replace(/^[\s–—:|,-]+/, '');
                if (detail) active.append(bookingPattern.test(detail) ? bookingStatus(detail) : node('p', detail, 'tour-date-title'));
                row.append(date, active); list.append(row);
            } else if (active) {
                active.append(node('p', value, active.childElementCount ? 'tour-date-note' : 'tour-date-title'));
            } else {
                list.append(node('p', value, 'tour-date-copy'));
            }
        });
    }
    function proofreadManifesto(text, lang) {
        let value = String(text || '');
        const fixes = lang === 'en' ? [
            [/\beach of was\b/g, 'each of us was'], [/\bin it's purest\b/g, 'in its purest'],
            [/\bdistopian\b/g, 'dystopian'], [/\b35Hz\b/g, '35 Hz'], [/\bpigeon hole\b/g, 'pigeonhole'],
            [/\bre-write\b/g, 'rewrite'], [/no matter what you may think\.\./g, 'no matter what you may think.']
        ] : [
            [/nuestras propias manos capaces/g, 'nuestras propias manos'],
            [/Soy un raver, y este/g, 'Soy un raver y este']
        ];
        for (const [pattern, replacement] of fixes) value = value.replace(pattern, replacement);
        return value;
    }
    function manifestoParagraphs(article, text, lang) {
        const words = lang === 'en' ? ['ECSTASY','LOVE','TECHNOLOGY','MUSIC','KNOWLEDGE','NONE'] : ['ÉXTASIS','AMOR','TECNOLOGÍA','MÚSICA','CONOCIMIENTO','NINGUNA'];
        const pattern = lang === 'en' ? /^(Our .+? is\s+)(Ecstasy|Love|Technology|Music|Knowledge|None)([.!]?)$/i : /^(Nuestr.+?\s+)(éxtasis|amor|tecnología|música|conocimiento|ninguna)([.!]?)$/i;
        proofreadManifesto(text, lang).split(/\n\s*\n/).filter(Boolean).forEach(part => {
            const p = node('p', '', 'content-paragraph');
            const match = part.trim().match(pattern);
            if (match && words.includes(match[2].toUpperCase())) {
                p.append(document.createTextNode(match[1]), node('b', match[2].toUpperCase()), document.createTextNode(match[3]));
            } else p.textContent = part.trim();
            article.append(p);
        });
    }
    function currentManifesto() {
        const value = {};
        for (const lang of ['en', 'es']) {
            const article = $('manifesto-' + lang);
            value['title_' + lang] = article.querySelector('h2').textContent;
            value['author_' + lang] = article.querySelector('.manifesto-author').textContent;
            value['body_' + lang] = [...article.querySelectorAll('p:not(.manifesto-author)')].map(p => p.textContent.trim()).join('\n\n');
        }
        return value;
    }
    function render() {
        const content = snapshot?.content; if (!content) return;
        for (const lang of langs) {
            const label = $('footer-dedication-' + lang);
            const text = content.footer?.['text_' + lang];
            if (label) label.textContent = typeof text === 'string' ? text : defaultFooter['text_' + lang];
        }
        if (content.manifesto) for (const lang of ['en', 'es']) {
            const article = $('manifesto-' + lang);
            const title = node('h2', content.manifesto['title_' + lang]); title.id = 'manifesto-title-' + lang;
            article.replaceChildren(title, node('p', content.manifesto['author_' + lang], 'manifesto-author'));
            manifestoParagraphs(article, content.manifesto['body_' + lang], lang);
        }
        const collection = document.querySelector('[data-collection="techno-freaks"] .collection-copy');
        collection.querySelector('h2').textContent = content.sets.title;
        collection.querySelector('.collection-genres').textContent = content.sets.genres;
        collection.querySelector('p:last-child').textContent = content.sets.description;
        const collectionLink = document.querySelector('[data-collection="techno-freaks"]');
        collectionLink.setAttribute('aria-label', `Abrir la lista ${content.sets.title}: ${content.sets.genres}, ${content.sets.description}`);
        $('about-title').textContent = content.about.title;
        for (const lang of langs) {
            const about = document.querySelector(`.about-language[lang="${lang}"]`);
            const body = content.about[lang === 'es' ? 'body' : 'body_' + lang];
            about.replaceChildren();
            paragraphs(about, typeof body === 'string' && body.trim() ? body : defaultBios[lang]);
        }

        $('tour-title').textContent = content.tour.title;
        renderTourDates(document.querySelector('.tour-dates-list'), content.tour.body);

        const bookingEmail = content.about.bookingEmail || 'zara@ncc.ar';
        const profileLink = document.querySelector('.sc-booking a');
        if (profileLink) {
            profileLink.href = 'mailto:' + bookingEmail;
            profileLink.textContent = bookingEmail;
        }
        for (const booking of document.querySelectorAll('.about-section .booking-link, .tour-section .booking-link')) {
            booking.href = 'mailto:' + bookingEmail;
            booking.querySelector('strong').textContent = bookingEmail;
        }
    }
    async function edit(key) {
        if (!fields[key] || saving) return;
        try {
            snapshot = await request('admin/content'); section = key;
            if (key === 'manifesto' && !snapshot.content.manifesto) snapshot.content.manifesto = currentManifesto();
            if (key === 'footer') snapshot.content.footer = { ...defaultFooter, ...snapshot.content.footer };
            editor.querySelector('h2').textContent = 'Editar ' + names[key];
            const form = editor.querySelector('form'); form.replaceChildren();
            for (const [name, label, limit, multiline] of fields[key]) {
                const id = 'content-' + name, title = node('label', label); title.htmlFor = id;
                const input = node(multiline ? 'textarea' : 'input'); input.id = id; input.name = name; input.maxLength = limit;
                if (name === 'title') input.required = true;
                if (name === 'bookingEmail') input.type = 'email';
                if (multiline) input.rows = 10;
                input.value = snapshot.content[key][name]; form.append(title, input);
            }
            const status = node('p'); status.id = 'content-status'; status.setAttribute('role', 'status');
            const save = node('button', 'Guardar', 'primary-button'); save.type = 'submit'; form.append(status, save);
            editor.showModal();
        } catch (error) { showMessage(error.message); }
    }
    document.addEventListener('DOMContentLoaded', () => {
        editor = node('dialog', undefined, 'set-dialog'); editor.id = 'content-dialog'; editor.setAttribute('aria-labelledby', 'content-dialog-title');
        const header = node('div', undefined, 'dialog-heading'), heading = node('h2', 'Editar'); heading.id = 'content-dialog-title';
        const close = node('button', 'Cerrar', 'dialog-close'); close.type = 'button'; close.addEventListener('click', () => { if (!saving) editor.close(); });
        header.append(heading, close); editor.append(header);
        const form = node('form', undefined, 'set-form');
        form.addEventListener('submit', async event => {
            event.preventDefault(); if (saving) return;
            const content = structuredClone(snapshot.content);
            fields[section].forEach(([name]) => { content[section][name] = form.elements.namedItem(name).value.trim(); });
            saving = true; const save = form.querySelector('[type=submit]'); save.disabled = true; close.disabled = true;
            $('content-status').textContent = 'Guardando…';
            try {
                const result = await request('admin/content', { method: 'PUT', body: JSON.stringify({ content, version: snapshot.version }) });
                snapshot = { content, version: result.version }; render(); editor.close(); showMessage('Cambios guardados.');
            } catch (error) { $('content-status').textContent = error.message; }
            finally { saving = false; save.disabled = false; close.disabled = false; }
        });
        editor.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
        editor.append(form); document.body.append(editor);
        request('content').then(data => { snapshot = data; render(); }).catch(() => {});
    });
    window.NCCContent = { edit };
})();
