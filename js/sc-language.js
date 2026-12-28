// Localize the shared public controls only while the SC layout is active.
// Titles, track names, comments, artist copy and the admin panel stay as authored.
(() => {
    const messages = new Map(Object.entries({
        "Publicando…": "Posting…",
    "El navegador no permite publicar de forma anónima.": "This browser does not allow anonymous posts.",
    "Volumen": "Volume",
    "Calavera metálica mostaza de NCC": "NCC mustard metallic skull",
    "Saltar al contenido principal": "Skip to main content",
    "Administrar": "Manage",
    "Panel de administración": "Admin panel",
    "Cambiar skin": "Change skin",
        "Saltar al contenido": "Skip to content",
        "Escuchar": "Listen",
        "Manifiesto": "Manifesto",
        "Redes sociales de Nicolás Cardú": "Nicolás Cardú’s social links",
        "Telegram · Descargar sets": "Telegram · Download sets",
        "Filtrar por colección": "Filter by collection",
        "Favoritos guardados en este navegador": "Favorites saved in this browser",
        "Favoritos": "Favorites",
        "Buscar sets o temas": "Search sets or tracks",
        "Ordenar sets": "Sort sets",
        "Recientes": "Newest",
        "Más antiguos": "Oldest",
        "No hay sets para esa búsqueda.": "No sets match your search.",
        "Cargando tus sets…": "Loading your sets…",
        "Cargando sets…": "Loading sets…",
        "Todavía no guardaste favoritos en esta colección.": "You haven’t saved any favorites in this collection yet.",
        "Todavía no hay sets en esta colección.": "No sets in this collection yet.",
        "Volver a intentar": "Try again",
        "No pudimos actualizar los sets. Volvé a intentar.": "Couldn’t refresh the sets. Try again.",
        "Tocá reproducir para empezar a escuchar.": "Tap play to start listening.",
        "No pudimos reproducir este set. Volvé a intentar o elegí otro.": "Couldn’t play this set. Try again or choose another one.",
        "Este set no está disponible ahora. Probá de nuevo o elegí otro.": "This set is unavailable. Try again or choose another one.",
        "El navegador no permite guardar tus preferencias. Revisá su configuración de almacenamiento.": "Check your browser’s storage settings to save preferences.",
        "El audio de este set ya no está disponible; su tracklist permanece en el archivo.": "The audio is unavailable. The tracklist is still in the archive.",
        "Cola de reproducción": "Next up",
        "Cerrar cola": "Close queue",
        "Reproducción aleatoria": "Shuffle",
        "Repetir set": "Repeat set",
        "Abrir reproductor": "Open player",
        "Reproductor de música": "Music player",
        "Reproductor ampliado": "Expanded player",
        "Abrir reproductor ampliado": "Open expanded player",
        "Minimizar reproductor": "Minimize player",
        "Minimizar": "Minimize",
        "LISTO PARA ESCUCHAR": "READY TO PLAY",
        "Elegí un set": "Choose a set",
        "Elegí un set para abrir el reproductor": "Choose a set to open the player",
        "Elegí un set para abrir el reproductor.": "Choose a set to open the player.",
        "Set anterior": "Previous set",
        "Siguiente set": "Next set",
        "Reproducir": "Play",
        "Reproducir set": "Play set",
        "Pausar": "Pause",
        "Pausa": "Pause",
        "Silenciar": "Mute",
        "Activar sonido": "Unmute",
        "Posición de reproducción": "Playback position",
        "Preferencias del set actual": "Current set options",
        "Progreso del audio": "Audio progress",
        "Mostrar forma de onda": "Show waveform",
        "Ocultar forma de onda": "Hide waveform",
        "Forma de onda": "Waveform",
        "Cargando forma de onda…": "Loading waveform…",
        "Forma de onda no disponible. Podés usar la barra de progreso.": "Waveform unavailable. Use the progress bar.",
        "Esperá a que cargue la duración del set.": "Waiting for the set duration.",
        "Me gusta": "Like",
        "Favorito": "Favorite",
        "Quitar Favorito": "Remove favorite",
        "Quitar Me gusta": "Unlike",
        "Comentario": "Comment",
        "Momento actual del comentario": "Comment timestamp",
        "Publicar comentario": "Post comment",
        "Mostrar comentarios": "Show comments",
        "Ocultar comentarios": "Hide comments",
        "Comentarios en el waveform": "Comments on the waveform",
        "Cargando comentarios…": "Loading comments…",
        "Todavía no hay comentarios. Sé el primer freak.": "No comments yet. Be the first freak.",
        "Comentarios no disponibles.": "Comments unavailable.",
        "Escribí un comentario.": "Write a comment.",
        "Tocá el punto del waveform donde querés dejar el comentario.": "Tap the waveform to place your comment.",
        "Mostrar los temas del tracklist": "Show tracks",
        "Todavía no hay un tracklist publicado para este set.": "No tracklist has been published for this set yet.",
        "Todavía no hay tracklists publicados.": "No tracklists have been published yet.",
        "Ver ficha": "View set",
        "Ficha del set": "Set details",
        "Cargando set…": "Loading set…",
        "Este set no existe o no está publicado.": "This set is unavailable or unpublished.",
        "Buscar en Tracklists": "Search tracklists",
        "Buscar artista, track, remix o set…": "Search artists, tracks, remixes or sets…",
        "Limpiar": "Clear",
        "Sin fecha": "Undated",
        "Cargando tracklists…": "Loading tracklists…",
        "No encontramos tracks o sets con esa búsqueda.": "No matching tracks or sets.",
        "Cerrar": "Close",
        "Compartir": "Share",
        "Compartir en": "Share on",
        "Compartir set actual": "Share current set",
        "Compartir enlace…": "Share link…",
        "Vista previa del set": "Set preview",
        "Copiar enlace": "Copy link",
        "Copiar": "Copy",
        "Enlace copiado.": "Link copied.",
        "No se pudo copiar el enlace.": "Couldn’t copy the link.",
        "Usá Copiar para compartir el enlace.": "Use Copy to share the link.",
        "El enlace del set todavía no está disponible.": "The set link is not available yet.",
        "Exportar MP4 · 20 s": "Export MP4 · 20 s",
        "Recortar video · 20 s": "Create clip · 20 s",
        "Vista previa de la historia": "Story preview",
        "Elegí el inicio. El recorte dura 20 segundos.": "Choose a start time for your 20-second clip.",
        "Inicio del recorte en segundos": "Clip start in seconds",
        "Retroceder un segundo": "Back one second",
        "Avanzar un segundo": "Forward one second",
        "Inicio en minutos y segundos": "Start time in minutes and seconds",
        "Escuchar 20 s": "Preview 20 s",
        "Crear MP4 · 20 s": "Create MP4 · 20 s",
        "Crear video · 20 s": "Create video · 20 s",
        "Compartir video…": "Share video…",
        "Descargar video": "Download video",
        "Descargar MP4": "Download MP4",
        "Descargar WEBM": "Download WebM",
        "Copiar enlace del set": "Copy set link",
        "Volver a compartir": "Back to sharing",
        "Leyendo duración…": "Reading duration…",
        "Este audio dura menos de 20 segundos.": "This audio is shorter than 20 seconds.",
        "Este navegador solo permite compartir el enlace.": "This browser only supports link sharing.",
        "Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.": "This browser exports WebM. For MP4, use a compatible version of Safari or Chrome.",
        "No se pudo leer el audio. Volvé a intentar.": "Couldn’t read the audio. Try again.",
        "No pudimos cargar el audio. Podés copiar el enlace del set.": "Couldn’t load the audio. You can still copy the set link.",
        "Usá mm:ss o hh:mm:ss.": "Use mm:ss or hh:mm:ss.",
        "Detener escucha": "Stop preview",
        "Cancelar video": "Cancel video",
        "No se pudo completar el video con sonido. Probá otro tramo o navegador.": "Couldn’t create a video with audio. Try another section or browser.",
        "Guardá el video y elegilo desde Instagram.": "Save the video and select it in Instagram.",
        "Elegí Instagram en el menú del teléfono. Para agregar el enlace usá el sticker Enlace.": "Select Instagram from the share menu. Use the Link sticker to add the URL.",
        "No se pudo codificar el video. Probá en otro navegador.": "Couldn’t encode the video. Try another browser.",
        "El audio terminó antes de completar el recorte.": "The audio ended before the clip was complete.",
        "Preparando el archivo…": "Preparing file…",
        "No se pudo ubicar ese momento del audio.": "Couldn’t seek to that position.",
        "El navegador no pudo iniciar la grabación.": "Your browser couldn’t start recording.",
        "Cargando el fragmento…": "Loading clip…",
        "La carga tardó demasiado. Volvé a intentar.": "Loading timed out. Try again.",
        "No se pudo iniciar el recorte. Revisá el audio o probá otro navegador.": "Couldn’t start the clip. Check the audio or try another browser.",
        "Descargá el archivo y abrilo desde Instagram.": "Download the file and open it in Instagram.",
        "Enlace copiado para el sticker de Instagram.": "Link copied for the Instagram sticker.",
        "Mantené la página visible durante el recorte.": "Keep this page visible while creating your clip.",
        "Contador de visitas": "Visit counter",
        "[ INSTALAR APP ]": "[ INSTALL APP ]",
        "Instalar NCC Music": "Install NCC Music",
        "La app ocupa muy poco espacio. Los sets se reproducen por internet y no se descargan automáticamente.": "The app takes up very little space. Sets stream online and aren’t downloaded automatically.",
        "En Safari, tocá Compartir y después “Añadir a pantalla de inicio”.": "In Safari, tap Share, then Add to Home Screen.",
        "En Safari, abrí el menú Archivo y elegí “Añadir al Dock”.": "In Safari, open File and choose Add to Dock.",
        "Abrí el menú de tu navegador y elegí “Instalar app” o “Añadir a pantalla de inicio”.": "Open your browser menu and select Install app or Add to Home Screen."
    }));
    const attributes = ['title','placeholder','aria-label','alt'];
    const controls = [
        'button:not(.skin-title,.track-name,#track-name,.dock-queue-row)', 'option', '.skip-link',
        '.dock-queue-head strong','.player-options label','.player-options span','.empty-state','.empty-tracklist','.load-status','.sr-only',
        '.archive-month','.tracklist-record-date','.tracklist-record-meta','.tracklist-search-status',
        '.destination-label','.share-section-label','#share-dialog h2','#share-status','#share-status a',
        '.ig-save','.ig-note','.ig-tip','.waveform-comment-more','[role="status"]','#player-mode',
        '#expanded-tracklist-empty','#install-dialog h2','#install-dialog p','#player-message',
        '.expanded-waveform-heading time','#comment-list time','.waveform-status','#comment-status'
    ].join(',');
    const selector = controls + ',[title],[placeholder],[aria-label],[alt]';
    const exclude = '#admin-section,#edit-dialog,.set-notes,.set-tracklist,#expanded-tracklist,.comment-body,.ig-name,.skin-title,.tracklist-record-title';
    const original = new WeakMap();
    const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
    const prefixes = [
        ['Abrir reproductor ampliado: ','Open expanded player: '], ['Reproductor ampliado: ','Expanded player: '],
        ['Abrir reproductor de ','Open player for '], ['Compartir en ','Share on '], ['Compartir ','Share '],
        ['Comentario en: ','Comment at: '], ['Comentario ubicado en ','Comment set at '], ['Comentario de ','Comment by '],
        ['Reproducir o pausar ','Play or pause '], ['Posición en ','Position in '], ['Reproducir ','Play '], ['Pausar ','Pause '],
        ['Quitar Favorito: ','Remove favorite: '], ['Favorito: ','Favorite: '], ['Me gusta: ','Like: '], ['Ir a ','Go to '],
        ['Creando video · ','Creating video · '], ['Escuchando · ','Playing · '], ['Cargando forma de onda… ','Loading waveform… ']
    ];
    function english(value) {
        if (value.startsWith('Publicado como ')) return value.replace(/^Publicado como (.+) en ([\d:]+)\.$/,'Posted as $1 at $2.');
        const date = value.match(/^(\d+) (ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\.? (\d{4})(.*)$/);
        if (date) {
            const index = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ').indexOf(date[2].slice(0,3));
            return new Date(+date[3],index,+date[1]).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) + date[4];
        }
        if (messages.has(value)) return messages.get(value);
        const prefix = prefixes.find(([from]) => value.startsWith(from));
        if (prefix) return prefix[1] + value.slice(prefix[0].length)
            .replace('. Tocá o arrastrá para desplazarte.', '. Tap or drag to seek.')
            .replace('. Mantené presionado y arrastrá para desplazarte.', '. Press and drag to seek.');
        const [month, year] = value.split(' ');
        if (months.includes(month) && /^\d{4}$/.test(year)) {
            return new Date(Number(year),months.indexOf(month),1).toLocaleDateString('en-US',{month:'long',year:'numeric'});
        }
        if (value.endsWith(' · Guardado en este navegador')) return english(value.split(' · ')[0]) + ' · Saved in this browser';
        return value.replace(/^(\d+) coincidencias?/, (_,n) => n + (n === '1' ? ' match' : ' matches'))
            .replace(/^(\d+ matches?) en /, '$1 in ').replace(/^(\d+ match) en /,'$1 in ')
            .replace(/^(\d+ tracklists?) publicados?$/, '$1 published').replace(/\bARCHIVO$/, 'ARCHIVE')
            .replace(/^(\d+) comentarios cerca de /, '$1 comments near ').replace(/^\+ (\d+) más$/, '+ $1 more');
    }
    function localize(node, enabled) {
        if (node.closest(exclude)) return;
        const fields = attributes.map(name => node.getAttributeNode(name)).filter(Boolean);
        if (node.matches(controls)) for (const child of node.childNodes) if (child.nodeType === 3) fields.push(child);
        for (const field of fields) {
            const value = field.nodeValue;
            const previous = original.get(field);
            if (!enabled) {
                if (previous?.translated === value) field.nodeValue = previous.source;
                original.delete(field);
                continue;
            }
            if (!value || previous?.translated === value) continue;
            const text = value.trim();
            const translated = value.replace(text, () => english(text));
            if (translated === value) continue;
            original.set(field, {source:value,translated});
            field.nodeValue = translated;
        }
    }
    function scan(root,enabled) {
        if (root.nodeType !== 1) return;
        if (root.matches(selector)) localize(root,enabled);
        for (const node of root.querySelectorAll(selector)) localize(node,enabled);
    }
    const observer = new MutationObserver(records => {
        for (const change of records) {
            if (change.type === 'attributes') localize(change.target,true);
            else for (const node of change.addedNodes) {
                if (node.nodeType === 1) scan(node,true);
                else if (node.nodeType === 3 && change.target.matches(controls)) localize(change.target,true);
            }
        }
    });
    const originalLang = document.documentElement.lang;
    window.setSCEnglish = enabled => {
        observer.disconnect();
        document.documentElement.lang = enabled ? 'en' : originalLang;
        scan(document.body,enabled);
        if (enabled) observer.observe(document.body, {childList:true,subtree:true,attributes:true,attributeFilter:attributes});
    };
})();
