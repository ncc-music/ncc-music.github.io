// Loaded only when an administrator opens the dashboard.
const audienceMetrics = [
    ['unique', 'Redes únicas estimadas', 'user'],
    ['new', 'Redes nuevas', 'user'],
    ['known', 'Redes recurrentes', 'clock'],
    ['listeners', 'Oyentes únicos', 'wave']
];
const metrics = [
    ['visit', 'Visitas', 'user'],
    ['play_start', 'Reproducciones', 'play'],
    ['like_add', 'Likes recibidos', 'heart'],
    ['favorite_add', 'Favoritos añadidos', 'star']
];
const manifestoMetrics = [
    ['manifesto_view', 'Aperturas', 'user'],
    ['manifesto_end', 'Final visible', 'collapse'],
    ['manifesto_like_add', 'Likes recibidos', 'heart'],
    ['manifesto_share', 'Compartidos', 'share']
];
const columns = [
    ['name', 'Set'], ['play_start', 'Reproducciones'], ['play_complete', 'Al final'],
    ['like_add', 'Likes +'], ['like_remove', 'Likes −'], ['likes', 'Likes vigentes'],
    ['favorite_add', 'Favoritos +'], ['favorite_remove', 'Favoritos −'], ['share', 'Compartidos'], ['expand', 'Ampliaciones']
];
const platforms = {
    native: 'Menú del sistema', twitter: 'X', instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', soundcloud: 'SoundCloud', whatsapp: 'WhatsApp',
    telegram: 'Telegram', copy: 'Copiar enlace', google: 'Google', internal: 'Dentro de la web', manifesto: 'Enlace de Manifesto',
    direct: 'Directo o sin referencia', other: 'Otros sitios'
};
const number = value => value == null ? '—' : value.toLocaleString('es-AR');
const shortDate = day => new Date(day + 'T00:00:00Z').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const percent = (n, total) => total ? Math.round(100 * n / total) + '%' : '—';
const node = (tag, cls, text) => {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text != null) item.textContent = text;
    return item;
};
function control(label, onClick, cls = '') {
    const button = node('button', cls, label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
}

export function reportModel(data, tracks) {
    if (!data.visits || !data.daily || !data.sources || !data.likes) {
        throw new Error('El servicio de métricas todavía no está actualizado.');
    }
    const totals = Object.fromEntries(data.totals.map(({ event, count }) => [event, count]));
    const byId = new Map(tracks.map(track => [track.id, track.name]));
    const sets = new Map();
    function row(id) {
        if (!sets.has(id)) sets.set(id, { id, name: byId.get(id) || 'Set ' + id });
        return sets.get(id);
    }
    for (const track of tracks) {
        if (track.published && track.available && track.playlistId === 'techno-freaks') row(track.id);
    }
    for (const item of data.sets) row(item.setId)[item.event] = item.count;
    for (const like of data.likes) row(like.setId).likes = like.count;
    totals.likes = data.likes.reduce((n, like) => n + like.count, 0);
    const end = Date.parse(data.visits.today + 'T00:00:00Z');
    const days = new Map();
    for (let back = data.days - 1; back >= 0; back--) {
        const day = new Date(end - back * 86400000).toISOString().slice(0, 10);
        days.set(day, { day });
    }
    for (const item of data.daily) {
        if (days.has(item.day)) days.get(item.day)[item.event] = item.count;
    }
    if (data.audience) {
        const { visits, audience } = data;
        // Period uniques come from distinct tokens, never the sum of the daily bars.
        totals.unique = visits.unique;
        totals.new = visits.new;
        totals.known = visits.unique - visits.new;
        totals.listeners = audience.listeners;
        for (const item of audience.daily) {
            if (days.has(item.day)) days.get(item.day)[item.event] = item.count;
        }
        for (const row of days.values()) {
            row.known = (row.unique || 0) - (row.new || 0);
            if (row.day < visits.started) row.unique = row.new = row.known = null;
            if (row.day < audience.listeningSince) row.listeners = null;
        }
    }
    return { ...data, totals, days: [...days.values()], sets: [...sets.values()] };
}

export function rankSets(sets, key, descending) {
    return [...sets].sort((a, b) => {
        const byName = a.name.localeCompare(b.name, 'es', { numeric: true });
        const diff = key === 'name' ? byName : (a[key] || 0) - (b[key] || 0);
        return (descending ? -diff : diff) || byName;
    });
}

export function setsCSV(rows) {
    const cell = value => {
        const text = String(value ?? 0);
        const safe = /^\s*[=+\-@]/.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + [columns.map(([, label]) => label), ...rows.map(row => columns.map(([key]) => row[key]))]
        .map(row => row.map(cell).join(';')).join('\r\n');
}

function downloadSets(model, rows) {
    const file = new Blob([setsCSV(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = node('a');
    link.href = url;
    link.download = `NCC-sets-${model.days[0].day}-${model.visits.today}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function drawChart(root, model, metric) {
    const title = [...audienceMetrics, ...metrics, ...manifestoMetrics].find(([key]) => key === metric)[1];
    const head = node('div', 'metrics-line'), readout = node('strong', 'metrics-readout');
    head.append(node('h3', '', title + ' por día'), readout);
    const canvas = node('div', 'metrics-plot');
    const bars = node('div', 'metrics-bars');
    const values = model.days.map(day => day[metric] === null ? null : day[metric] || 0);
    const max = Math.max(...values);
    const top = Math.max(2, Math.ceil(max / 2) * 2);
    const dates = node('div', 'metrics-dates');
    const indexes = [0, Math.floor(values.length / 2), values.length - 1];
    for (const i of new Set(indexes)) dates.append(node('span', '', shortDate(model.days[i].day)));
    for (const n of [top, top / 2, 0]) {
        const line = node('span', 'metrics-guide', number(n));
        line.style.bottom = (n / top * 100) + '%';
        canvas.append(line);
    }
    let previous;
    const highlight = button => {
        if (previous) { previous.tabIndex = -1; previous.classList.remove('current'); }
        button.tabIndex = 0;
        button.classList.add('current');
        readout.textContent = button.title;
        previous = button;
    };
    values.forEach((n, i) => {
        const bar = control('', () => highlight(bar));
        bar.title = shortDate(model.days[i].day) + ' · ' + (n === null ? 'Sin datos' : number(n));
        if (n === null) bar.classList.add('unmeasured');
        bar.setAttribute('aria-label', bar.title);
        bar.tabIndex = -1;
        const fill = node('i');
        fill.style.height = 100 * n / top + '%';
        bar.append(fill);
        bar.addEventListener('pointerenter', () => highlight(bar));
        bar.addEventListener('focus', () => highlight(bar));
        bar.addEventListener('keydown', e => {
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            bars.children[i + (e.key === 'ArrowRight' ? 1 : -1)]?.focus();
        });
        bars.append(bar);
    });
    if (max) highlight(bars.lastElementChild);
    else bars.replaceChildren(node('span', 'metrics-empty', 'Sin registros en este período'));
    canvas.append(bars);
    root.replaceChildren(head, canvas, dates);
}

function visitBreakdown(model) {
    const { visits: v, totals: t } = model;
    const panel = node('section', 'metrics-box metrics-visits');
    const head = node('div', 'metrics-line');
    head.append(node('h3', '', 'Visitas por red'), node('strong', '', number(t.visit || 0) + ' visitas'));
    const strip = node('div', 'metrics-split');
    const list = node('div', 'metrics-legend');
    for (const [key, label] of [['new','Primera visita'], ['return','Reingresos'], ['unknown','Sin IP disponible']]) {
        if (key === 'unknown' && !v[key]) continue;
        const part = node('i', 'segment-' + key);
        part.style.flexGrow = v[key];
        strip.append(part);
        const line = node('div', 'metrics-line');
        line.append(node('span', 'segment-' + key, label), node('b', '', number(v[key])),
            node('small', '', percent(v[key], t.visit)));
        list.append(line);
    }
    const foot = node('div', 'metrics-loads');
    for (const [label, value] of [['Cargas', t.page_view || 0], ['Recargas', t.reload || 0], ['Total histórico', v.total]]) {
        const cell = node('div');
        cell.append(node('span', '', label), node('b', '', number(value)));
        foot.append(cell);
    }
    const grouped = (t.page_view || 0) - (t.visit || 0);
    panel.append(head, strip, list, foot);
    if (grouped > 0) panel.append(node('p', 'metrics-merged', grouped === 1
        ? '1 carga se agrupó en una visita anterior.'
        : number(grouped) + ' cargas se agruparon en visitas anteriores.'));
    return panel;
}

function languageBreakdown(model) {
    const { views, switches } = model.manifesto;
    const panel = node('section', 'metrics-box metrics-languages');
    panel.append(node('h3', '', 'Idioma del manifiesto'));
    const list = node('div', 'metrics-language-list');
    for (const [lang, name] of [['en','Inglés'], ['es','Español']]) {
        const row = node('div', 'metrics-line');
        row.append(node('span', '', name), node('b', '', number(views[lang])),
            node('small', '', percent(views[lang], model.totals.manifesto_view)));
        const bar = node('div', 'metrics-meter'), fill = node('i');
        fill.style.width = 100 * views[lang] / (model.totals.manifesto_view || 1) + '%';
        bar.append(fill);
        list.append(row, bar);
    }
    panel.append(list, node('p', 'metrics-merged',
        'Cambios al inglés · ' + number(switches.en) + '   /   Al español · ' + number(switches.es)));
    return panel;
}

function activity(model, isManifesto, selection) {
    const { totals: t, visits: v, manifesto } = model;
    const audience = !isManifesto && model.audience;
    const cards = isManifesto ? manifestoMetrics : audience ? [...audienceMetrics, ...metrics] : metrics;
    const section = isManifesto ? 'manifesto' : 'web';
    const selected = cards.some(([key]) => key === selection[section]) ? selection[section]
        : isManifesto ? 'manifesto_view' : audience ? 'new' : 'play_start';
    const root = node('div', 'metrics-activity');
    const summary = node('div', 'analytics-summary');
    const pair = node('div', 'metrics-pair');
    const chart = node('section', 'metrics-box metrics-chart');
    const notes = isManifesto ? [
        'En ambos idiomas',
        'Una vez por apertura',
        number(manifesto.likes) + ' vigentes · ' + number(t.manifesto_like_remove || 0) + ' retiros',
        'Incluye copias del enlace'
    ] : [
        ...(audience ? [
            'Una vez por período',
            t.unique ? percent(t.new, t.unique) + ' de las IP distintas' : 'Sin visitas previas',
            'Visita previa al período',
            'IP que iniciaron audio'
        ] : []),
        number(v.return) + ' reingresos',
        number(t.play_complete || 0) + ' llegaron al final',
        number(t.likes) + ' vigentes · ' + number(t.like_remove || 0) + ' retiros',
        number(t.favorite_remove || 0) + ' eliminados'
    ];
    cards.forEach(([key, label, icon], i) => {
        const card = control('', () => {
            selection[section] = key;
            for (const item of summary.children) item.setAttribute('aria-pressed', String(item === card));
            drawChart(chart, model, key);
        }, 'analytics-card');
        const heading = node('span');
        heading.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${icon}"/></svg>`;
        heading.append(label);
        card.setAttribute('aria-pressed', String(key === selected));
        card.setAttribute('aria-controls', 'metrics-chart');
        card.append(heading, node('strong', '', number(t[key] ?? 0)), node('small', '', notes[i]));
        summary.append(card);
    });
    chart.id = 'metrics-chart';
    drawChart(chart, model, selected);
    pair.append(chart, isManifesto ? languageBreakdown(model) : visitBreakdown(model));
    if (audience) {
        const heading = node('div', 'metrics-line metrics-audience');
        heading.append(node('h3', '', 'Audiencia estimada · sin identificar personas'),
            node('span', '', 'Tus visitas y escuchas se excluyen en este navegador'));
        root.append(heading);
    }
    root.append(summary, pair);
    return root;
}

function ranking(model) {
    const root = node('section', 'metrics-box metrics-ranking');
    const head = node('div', 'metrics-line');
    let key = 'play_start', descending = true, rows;
    const download = control('Exportar CSV', () => downloadSets(model, rows), 'metrics-action');
    download.disabled = !model.sets.length;
    head.append(node('h3', '', 'Rendimiento por set'), download);
    const scroll = node('div', 'metrics-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Tabla desplazable de actividad por set');
    const table = node('table'), thead = node('thead'), tr = node('tr'), tbody = node('tbody');
    table.setAttribute('aria-label', 'Rendimiento por set');
    for (const [id, label] of columns) {
        const th = node('th');
        th.scope = 'col';
        th.append(control(label, () => {
            descending = key === id ? !descending : id !== 'name';
            key = id;
            render();
        }));
        tr.append(th);
    }
    function render() {
        rows = rankSets(model.sets, key, descending);
        columns.forEach(([id], i) => {
            tr.children[i].setAttribute('aria-sort', id !== key ? 'none' : descending ? 'descending' : 'ascending');
        });
        tbody.replaceChildren();
        for (const [i, item] of rows.entries()) {
            const line = node('tr');
            for (const [id] of columns) {
                const cell = node(id === 'name' ? 'th' : 'td', key === id ? 'sorted' : '');
                if (id === 'name') {
                    cell.scope = 'row';
                    cell.append(node('span', '', String(i + 1).padStart(2, '0')), item.name);
                } else cell.textContent = number(item[id] || 0);
                line.append(cell);
            }
            tbody.append(line);
        }
    }
    render();
    thead.append(tr);
    table.append(thead, tbody);
    const foot = node('tfoot'), total = node('tr');
    for (const [id] of columns) total.append(node('td', '', id === 'name' ? 'Total' : number(model.totals[id] || 0)));
    foot.append(total);
    table.append(foot);
    scroll.append(table);
    root.append(head, rows.length ? scroll : node('p', 'metrics-empty', 'Todavía no hay actividad por set.'));
    return root;
}

const countryNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['es-AR'], { type: 'region' }) : null;
function labelFor(dimension, value) {
    if (dimension === 'country' && /^[A-Z]{2}$/.test(value)) return value === 'XX' ? 'Sin datos' : countryNames?.of(value) || value;
    return platforms[value] || value || 'Otro';
}
function distribution(title, entries) {
    const section = node('div', 'metrics-group');
    section.append(node('h4', '', title));
    const sum = entries.reduce((n, [, count]) => n + count, 0);
    if (!sum) section.append(node('p', 'metrics-empty', 'Sin registros'));
    for (const [label, count] of entries.sort((a, b) => b[1] - a[1])) {
        const row = node('div', 'metrics-line');
        row.append(node('span', '', label), node('b', '', number(count)), node('small', '', percent(count, sum)));
        const bar = node('div', 'metrics-meter'), fill = node('i');
        fill.style.width = count * 100 / sum + '%';
        bar.append(fill);
        section.append(row, bar);
    }
    return section;
}

export function groupSources(sources, event, setId) {
    const groups = new Map();
    for (const item of sources) {
        if (item.event !== event || setId && item.setId !== setId) continue;
        if (!groups.has(item.dimension)) groups.set(item.dimension, new Map());
        const group = groups.get(item.dimension);
        const label = labelFor(item.dimension, item.value);
        group.set(label, (group.get(label) || 0) + item.count);
    }
    return groups;
}

function traffic(model, isManifesto) {
    const root = node('section', 'metrics-box metrics-traffic');
    const head = node('div', 'metrics-line'), filters = node('div', 'metrics-filters');
    const type = node('select'), sets = node('select');
    type.setAttribute('aria-label', 'Actividad a desglosar');
    sets.setAttribute('aria-label', 'Filtrar origen por set');
    const choices = isManifesto ? [manifestoMetrics[0], manifestoMetrics[2]] : [['page_view','Cargas de página'], ...metrics.slice(1)];
    for (const [key, label] of choices) type.add(new Option(label, key));
    type.value = isManifesto ? 'manifesto_view' : 'play_start';
    sets.add(new Option('Todos los sets', ''));
    for (const item of rankSets(model.sets, 'name', false)) sets.add(new Option(item.name, item.id));
    const content = node('div', 'metrics-groups');
    function render() {
        sets.hidden = isManifesto || type.value === 'page_view';
        const groups = groupSources(model.sources, type.value, sets.hidden ? '' : sets.value);
        content.replaceChildren();
        if (!groups.size) {
            content.append(node('p', 'metrics-empty', 'Sin registros para esta selección.'));
            return;
        }
        for (const [key, title] of [['mode','Acceso'], ['browser','Navegador'], ['device','Dispositivo'], ['country','País'], ['source','Procedencia']]) {
            if (groups.has(key)) content.append(distribution(title, [...groups.get(key)]));
        }
    }
    type.addEventListener('change', render);
    sets.addEventListener('change', render);
    filters.append(type, sets);
    head.append(node('h3', '', 'Origen de la actividad'), filters);
    render();
    root.append(head, content);
    return root;
}

function sharing(model, isManifesto) {
    const shares = isManifesto ? model.manifesto.shares : model.shares;
    const total = isManifesto ? model.totals.manifesto_share : model.totals.share;
    const root = node('section', 'metrics-box metrics-sharing');
    const header = node('div', 'metrics-line');
    header.append(node('h3', '', 'Compartidos por destino'), node('strong', '', number(total || 0)));
    const items = node('div', 'metrics-destinations');
    if (!shares.length) items.append(node('span', 'metrics-empty', 'Sin enlaces compartidos en este período.'));
    for (const { detail, count } of shares) {
        const pair = node('span', '', labelFor('share', detail));
        pair.append(node('b', '', number(count)));
        items.append(pair);
    }
    root.append(header, items);
    return root;
}

function engagement(model) {
    const t = model.totals, interaction = model.interactions;
    const root = node('section', 'metrics-box metrics-engagement');
    root.append(node('h3','','Interacción y escucha'));
    const list = node('div','metrics-groups');
    const summary = node('div','metrics-group');
    const play = t.play_start || 0, pages = t.page_view || 0;
    const duration = interaction ? (interaction.listeningMinutes >= 60
        ? Math.floor(interaction.listeningMinutes / 60) + ' h ' + interaction.listeningMinutes % 60 + ' min'
        : interaction.listeningMinutes + ' min') : 'Sin medición';
    for (const [name,value] of [
        ['Tiempo de escucha registrado', duration],
        ['Inicios de audio por 100 cargas', pages ? (100*play/pages).toFixed(1) : '—'],
        ['Llegadas al final por 100 inicios', play ? (100*(t.play_complete||0)/play).toFixed(1) : '—'],
        ['Compartidos por 100 inicios', play ? (100*(t.share||0)/play).toFixed(1) : '—'],
        ['Aperturas del reproductor ampliado',number(t.expand||0)]
    ]) {
        const row=node('div','metrics-line');
        row.append(node('span','',name),node('b','',value)); summary.append(row);
    }
    list.append(summary);
    if (interaction) {
        const names={sets:'Sets',set:'Ficha de set',tracklists:'Tracklists',about:'About',tour:'Tour dates',manifesto:'Manifesto',radio:'Radio',booking:'Booking',rider:'Rider',links:'Links'};
        list.append(distribution('Secciones visitadas',interaction.sections.map(({section,count})=>[names[section]||section,count])));
    }
    root.append(list,node('p','metrics-merged','Son acciones agregadas, no conversiones de personas. Los minutos se cuentan durante reproducción real en bloques completos de 60 segundos; no cuentan saltos ni pausas. Sin grabar historiales individuales.'));
    return root;
}

function methodology(isManifesto) {
    const details = node('details', 'metrics-notes');
    details.append(node('summary', '', 'Cómo se cuentan las métricas'));
    const notes = isManifesto ? [
        'Una apertura se registra al entrar en Manifesto, incluso desde otra sección. El idioma corresponde a la apertura. Cambiarlo no suma otra apertura.',
        'Final visible indica que el bloque al pie del texto apareció en pantalla. Se cuenta una vez por apertura y no acredita una lectura completa.',
        'Los dos idiomas comparten los mismos likes. El total vigente incluye los anteriores al período. Los compartidos cuentan la selección de un destino o la copia del enlace.'
    ] : [
        'Cada carga se registra. Otra carga desde la misma IP inicia una nueva visita después de 30 minutos sin cargas. Las recargas son parte de las cargas.',
        'Una primera visita corresponde a una IP sin registros en la ventana de 90 días. Un reingreso puede tener una visita anterior fuera del período elegido. Las IP compartidas o dinámicas impiden contar personas únicas.',
        'Las IP conocidas ya habían entrado antes del período. Una IP nueva que vuelve durante el período sigue contando como nueva en el total y como conocida el día que regresa.',
        'Oyentes únicos cuenta una vez cada IP que inició audio, aunque haya reproducido varios sets. Las reproducciones sin IP válida quedan fuera de este cálculo. Las barras cuentan cada día por separado. Las franjas rayadas indican días sin medición.',
        'Al iniciar sesión como administrador, este navegador deja de sumar visitas y reproducciones. La preferencia se guarda durante un año. En otros navegadores se activa al iniciar sesión. El historial previo se conserva.',
        'Las IP distintas se cuentan una vez por período. Cuando falta la IP, cada carga suma una visita sin clasificar. El total histórico conserva el contador anterior.',
        'La reproducción se cuenta al empezar a sonar. Pausar y continuar mantienen la misma reproducción. Al final cuenta las veces que el audio llegó al final, incluso con adelantos.',
        'Los signos + y − indican altas y bajas. Los likes vigentes incluyen los anteriores al período. Cada lista de favoritos se guarda en el dispositivo y solo se registran sus cambios desde la actualización.',
        'Los contadores de actividad son agregados diarios. Las IP originales no se almacenan en estos informes; las redes se estiman mediante seudónimos HMAC separados con retención de 90 días. El navegador y el dispositivo son estimaciones. Los datos anteriores sin desglose figuran como “Sin datos”. Compartidos cuenta las acciones de compartir o copiar el enlace.'
    ];
    for (const text of notes) details.append(node('p', '', text));
    return details;
}

export function createDashboard(dialog, request) {
    const root = node('div', 'analytics-content');
    const toolbar = node('div', 'metrics-controls');
    const periods = node('div', 'metrics-periods');
    periods.setAttribute('role', 'group');
    periods.setAttribute('aria-label', 'Período');
    const periodLabel = node('span', 'metrics-period-label');
    const update = control('Actualizar', () => load(days), 'metrics-action');
    let days = 7, tracks = [], generation = 0, model = null, isManifesto = false;
    const selection = {};
    const sections = node('div', 'metrics-sections');
    sections.setAttribute('role', 'group');
    sections.setAttribute('aria-label', 'Sección del informe');
    for (const [label, manifesto] of [['Web y sets', false], ['Manifesto', true]]) {
        const button = control(label, () => {
            isManifesto = manifesto;
            for (const item of sections.children) item.setAttribute('aria-pressed', String(item === button));
            if (model) render();
        });
        button.setAttribute('aria-pressed', String(!manifesto));
        sections.append(button);
    }
    function render() {
        if (isManifesto && !model.manifesto) {
            root.replaceChildren(node('p', 'metrics-empty', 'El servicio de métricas de Manifesto todavía no está actualizado.'));
            return;
        }
        const sections = [activity(model, isManifesto, selection)];
        if (!isManifesto) {
            const coverage = [];
            if (model.visits.started > model.days[0].day) coverage.push('Visitas por IP desde el ' + shortDate(model.visits.started));
            if (model.audience?.listeningSince > model.days[0].day) coverage.push('Oyentes únicos desde el ' + shortDate(model.audience.listeningSince));
            if (!model.audience) coverage.push('Falta actualizar el servicio para ver la audiencia diaria por IP');
            if (coverage.length) sections.unshift(node('p', 'metrics-coverage', coverage.join(' · ')));
            sections.push(ranking(model));
        }
        root.replaceChildren(...sections, traffic(model, isManifesto), sharing(model, isManifesto), ...(isManifesto ? [] : [engagement(model)]), methodology(isManifesto));
    }
    for (const n of [1, 7, 30, 90]) {
        const button = control(n === 1 ? 'Hoy' : n + ' días', () => load(n));
        button.value = n;
        periods.append(button);
    }
    toolbar.append(periods, periodLabel, update);
    dialog.append(sections, toolbar, root);
    dialog.addEventListener('close', () => { generation++; model = null; root.replaceChildren(); });
    async function load(n) {
        const id = ++generation;
        model = null;
        days = n;
        for (const button of periods.children) button.setAttribute('aria-pressed', String(Number(button.value) === n));
        const status = node('p', 'metrics-empty', 'Cargando métricas…');
        status.setAttribute('role', 'status');
        periodLabel.textContent = '';
        update.disabled = true;
        root.replaceChildren(status);
        try {
            const data = await request('/admin/analytics?days=' + days);
            if (generation !== id) return;
            model = reportModel(data, tracks);
            const start = model.days[0].day;
            periodLabel.textContent = (n === 1 ? '' : shortDate(start) + ' – ') + shortDate(model.visits.today) + ' · UTC';
            render();
        } catch (error) {
            if (generation === id) {
                status.textContent = error.message || 'No se pudieron cargar las métricas.';
                status.setAttribute('role', 'alert');
                root.replaceChildren(status, control('Reintentar', () => load(n), 'metrics-action'));
            }
        } finally { if (generation === id) update.disabled = false; }
    }
    return {
        open(catalogue) {
            tracks = catalogue;
            if (!dialog.open) dialog.showModal();
            dialog.scrollTop = 0;
            return load(days);
        }
    };
}

