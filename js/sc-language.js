// Shared public UI. Keep editorial text, names, comments and admin fields untouched.
(() => {
    const languages = ['es','en','ja','de'];
    const messages = new Map();
    for (const row of [
        ["Cambiar vista","Change view","表示を変更","Ansicht wechseln"],
        ["Saltar al contenido","Skip to content","コンテンツへ","Zum Inhalt springen"],
        ["Escuchar","Listen","聴く","Anhören"],
        ["Manifiesto","Manifesto","マニフェスト","Manifest"],
        ["Redes sociales de Nicolás Cardú","Nicolás Cardú’s social links","Nicolás CardúのSNS","Nicolás Cardús soziale Netzwerke"],
        ["Telegram · Descargar sets","Telegram · Download sets","Telegram · セットをダウンロード","Telegram · Sets herunterladen"],
        ["Álbumes","Albums","アルバム","Alben"],
        ["Filtrar por colección","Filter by collection","コレクションで絞り込む","Nach Sammlung filtern"],
        ["Favoritos guardados en este navegador","Favorites saved in this browser","このブラウザに保存したお気に入り","In diesem Browser gespeicherte Favoriten"],
        ["Favoritos","Favorites","お気に入り","Favoriten"],
        ["Buscar sets o temas","Search sets or tracks","セットや曲を検索","Sets oder Tracks suchen"],
        ["Filtrar por categoría","Filter by category","カテゴリーで絞り込む","Nach Kategorie filtern"],
        ["Filtrar por mood","Filter by mood","ムードで絞り込む","Nach Stimmung filtern"],
        ["Vista de lista","List view","リスト表示","Listenansicht"],
        ["Vista de ondas","Waveform view","波形表示","Wellenformansicht"],
        ["Vista TV","TV view","TV表示","TV-Ansicht"],
        ["Vistas de sets","Set views","セット表示","Set-Ansichten"],
        ["Reproductor TV","TV player","TVプレーヤー","TV-Player"],
        ["Intensidad: Amarillo","Intensity: Yellow","強度：黄色","Intensität: Gelb"],
        ["Intensidad: Naranja","Intensity: Orange","強度：オレンジ","Intensität: Orange"],
        ["Intensidad: Azul","Intensity: Blue","強度：青","Intensität: Blau"],
        ["Buscar y filtrar","Search and filter","検索と絞り込み","Suchen und filtern"],
        ["No hay sets en esta categoría.","No sets in this category.","このカテゴリーにはセットがありません。","Keine Sets in dieser Kategorie."],
        ["Ordenar sets","Sort sets","並べ替え","Sets sortieren"],
        ["Recientes","Newest","新しい順","Neueste zuerst"],
        ["Intensidad","Energy","強度","Energie"],
        ["Más antiguos","Oldest","古い順","Älteste zuerst"],
        ["No hay sets para esa búsqueda.","No sets match your search.","該当するセットはありません。","Keine Sets entsprechen deiner Suche."],
        ["Cargando tus sets…","Loading your sets…","セットを読み込み中…","Deine Sets werden geladen …"],
        ["Cargando sets…","Loading sets…","セットを読み込み中…","Sets werden geladen …"],
        ["Todavía no guardaste favoritos en esta colección.","You haven’t saved any favorites in this collection yet.","このコレクションにお気に入りはまだありません。","Du hast noch keine Favoriten in dieser Sammlung gespeichert."],
        ["Todavía no hay sets en esta colección.","No sets in this collection yet.","このコレクションにセットはまだありません。","Noch keine Sets in dieser Sammlung."],
        ["Volver a intentar","Try again","再試行","Erneut versuchen"],
        ["No pudimos actualizar los sets. Volvé a intentar.","Couldn’t refresh the sets. Try again.","セットを更新できませんでした。もう一度お試しください。","Die Sets konnten nicht aktualisiert werden. Versuche es erneut."],
        ["Tocá reproducir para empezar a escuchar.","Tap play to start listening.","再生ボタンをタップしてください。","Tippe auf Play, um Musik zu hören."],
        ["No pudimos reproducir este set. Volvé a intentar o elegí otro.","Couldn’t play this set. Try again or choose another one.","再生できませんでした。もう一度試すか、別のセットを選んでください。","Dieses Set konnte nicht abgespielt werden. Versuche es erneut oder wähle ein anderes."],
        ["Este set no está disponible ahora. Probá de nuevo o elegí otro.","This set is unavailable. Try again or choose another one.","このセットは現在利用できません。別のセットを選んでください。","Dieses Set ist nicht verfügbar. Versuche es erneut oder wähle ein anderes."],
        ["El navegador no permite guardar tus preferencias. Revisá su configuración de almacenamiento.","Check your browser’s storage settings to save preferences.","設定を保存するにはブラウザのストレージ設定を確認してください。","Prüfe die Speichereinstellungen deines Browsers, um Einstellungen zu speichern."],
        ["El audio de este set ya no está disponible; su tracklist permanece en el archivo.","The audio is unavailable. The tracklist is still in the archive.","音源は現在利用できません。曲目はアーカイブで確認できます。","Die Audiodatei ist nicht verfügbar. Die Tracklist bleibt im Archiv."],
        ["Cola de reproducción","Next up","次に再生","Als Nächstes"],
        ["Cerrar cola","Close queue","再生キューを閉じる","Warteschlange schließen"],
        ["Reproducción aleatoria","Shuffle","シャッフル","Zufallswiedergabe"],
        ["Repetir set","Repeat set","リピート","Set wiederholen"],
        ["Abrir reproductor","Open player","プレーヤーを開く","Player öffnen"],
        ["Reproductor de música","Music player","音楽プレーヤー","Musikplayer"],
        ["Reproductor ampliado","Expanded player","拡大プレーヤー","Erweiterter Player"],
        ["Abrir reproductor ampliado","Open expanded player","拡大プレーヤーを開く","Erweiterten Player öffnen"],
        ["Minimizar reproductor","Minimize player","プレーヤーを最小化","Player minimieren"],
        ["Minimizar","Minimize","最小化","Minimieren"],
        ["LISTO PARA ESCUCHAR","READY TO PLAY","再生準備完了","BEREIT ZUM ABSPIELEN"],
        ["Elegí un set","Choose a set","セットを選択","Set auswählen"],
        ["Elegí un set para abrir el reproductor","Choose a set to open the player","セットを選択してプレーヤーを開く","Wähle ein Set, um den Player zu öffnen"],
        ["Elegí un set para abrir el reproductor.","Choose a set to open the player.","セットを選択してプレーヤーを開いてください。","Wähle ein Set, um den Player zu öffnen."],
        ["Set anterior","Previous set","前のセット","Vorheriges Set"],
        ["Siguiente set","Next set","次のセット","Nächstes Set"],
        ["Reproducir","Play","再生","Abspielen"],
        ["Reproducir set","Play set","セットを再生","Set abspielen"],
        ["Pausar","Pause","一時停止","Pause"],
        ["Pausa","Pause","一時停止","Pause"],
        ["Silenciar","Mute","ミュート","Stummschalten"],
        ["Activar sonido","Unmute","ミュート解除","Ton einschalten"],
        ["Posición de reproducción","Playback position","再生位置","Wiedergabeposition"],
        ["Preferencias del set actual","Current set options","セットのオプション","Optionen für das aktuelle Set"],
        ["Progreso del audio","Audio progress","再生状況","Wiedergabefortschritt"],
        ["Mostrar forma de onda","Show waveform","波形を表示","Wellenform anzeigen"],
        ["Ocultar forma de onda","Hide waveform","波形を非表示","Wellenform ausblenden"],
        ["Forma de onda","Waveform","波形","Wellenform"],
        ["Cargando forma de onda…","Loading waveform…","波形を読み込み中…","Wellenform wird geladen …"],
        ["Forma de onda no disponible. Podés usar la barra de progreso.","Waveform unavailable. Use the progress bar.","波形を表示できません。再生バーを使ってください。","Wellenform nicht verfügbar. Verwende die Fortschrittsleiste."],
        ["Esperá a que cargue la duración del set.","Waiting for the set duration.","再生時間を取得中です。","Warte auf die Dauer des Sets."],
        ["Me gusta","Like","いいね","Gefällt mir"],
        ["Favorito","Favorite","お気に入り","Favorit"],
        ["Quitar Favorito","Remove favorite","お気に入りから削除","Favorit entfernen"],
        ["Quitar Me gusta","Unlike","いいねを取り消す","Gefällt mir entfernen"],
        ["Comentario","Comment","コメント","Kommentar"],
        ["Responder","Reply","返信","Antworten"],
        ["Agregar emoji al comentario","Add emoji to comment","コメントに絵文字を追加","Emoji zum Kommentar hinzufügen"],
        ["Usar el momento actual","Use current playback time","現在の再生位置を使う","Aktuelle Wiedergabezeit verwenden"],
        ["Momento actual del comentario","Comment timestamp","コメントの位置","Zeitpunkt des Kommentars"],
        ["Publicar comentario","Post comment","コメントを投稿","Kommentar veröffentlichen"],
        ["Mostrar comentarios","Show comments","コメントを表示","Kommentare anzeigen"],
        ["Ocultar comentarios","Hide comments","コメントを非表示","Kommentare ausblenden"],
        ["Comentarios en el waveform","Comments on the waveform","波形上のコメント","Kommentare auf der Wellenform"],
        ["Cargando comentarios…","Loading comments…","コメントを読み込み中…","Kommentare werden geladen …"],
        ["Todavía no hay comentarios. Sé el primer freak.","No comments yet. Be the first freak.","まだコメントはありません。最初のコメントを投稿しましょう。","Noch keine Kommentare. Sei der erste Freak."],
        ["Comentarios no disponibles.","Comments unavailable.","コメントを表示できません。","Kommentare nicht verfügbar."],
        ["Escribí un comentario.","Write a comment.","コメントを入力してください。","Schreib einen Kommentar."],
        ["Tocá el punto del waveform donde querés dejar el comentario.","Tap the waveform to place your comment.","コメントを付けたい位置を波形上でタップしてください。","Tippe auf die Wellenform, um deinen Kommentar zu platzieren."],
        ["Mostrar los temas del tracklist","Show tracks","曲目を表示","Tracks anzeigen"],
        ["Todavía no hay un tracklist publicado para este set.","No tracklist has been published for this set yet.","このセットの曲目はまだ公開されていません。","Für dieses Set wurde noch keine Tracklist veröffentlicht."],
        ["Todavía no hay tracklists publicados.","No tracklists have been published yet.","曲目はまだ公開されていません。","Noch keine Tracklists veröffentlicht."],
        ["Ver ficha","View set","セットを見る","Set ansehen"],
        ["Ficha del set","Set details","セットの詳細","Set-Details"],
        ["Cargando set…","Loading set…","セットを読み込み中…","Set wird geladen …"],
        ["Este set no existe o no está publicado.","This set is unavailable or unpublished.","このセットは非公開または利用できません。","Dieses Set ist nicht verfügbar oder nicht veröffentlicht."],
        ["Buscar en Tracklists","Search tracklists","曲目を検索","Tracklists durchsuchen"],
        ["Buscar artista, track, remix o set…","Search artists, tracks, remixes or sets…","アーティスト、曲、リミックス、セットを検索…","Künstler, Tracks, Remixe oder Sets suchen …"],
        ["Limpiar","Clear","クリア","Löschen"],
        ["Sin fecha","Undated","日付なし","Ohne Datum"],
        ["Cargando tracklists…","Loading tracklists…","曲目を読み込み中…","Tracklists werden geladen …"],
        ["No encontramos tracks o sets con esa búsqueda.","No matching tracks or sets.","該当する曲やセットはありません。","Keine passenden Tracks oder Sets."],
        ["Cerrar","Close","閉じる","Schließen"],
        ["Compartir","Share","共有","Teilen"],
        ["Compartir en","Share on","共有先","Teilen über"],
        ["Compartir set actual","Share current set","再生中のセットを共有","Aktuelles Set teilen"],
        ["Compartir enlace…","Share link…","リンクを共有…","Link teilen …"],
        ["Vista previa del set","Set preview","セットのプレビュー","Set-Vorschau"],
        ["Copiar enlace","Copy link","リンクをコピー","Link kopieren"],
        ["Copiado","Copied","コピー済み","Kopiert"],
        ["Enlace del set","Set link","セットのリンク","Set-Link"],
        ["Compartir desde el dispositivo","Share from your device","デバイスから共有","Über dein Gerät teilen"],
        ["Enlace copiado. Pegalo en una historia o mensaje de Instagram.","Link copied. Paste it into an Instagram story or message.","リンクをコピーしました。Instagramのストーリーやメッセージに貼り付けてください。","Link kopiert. Füge ihn in eine Instagram-Story oder Nachricht ein."],
        ["Seleccioná el enlace y copialo para compartirlo en Instagram.","Select and copy the link to share it on Instagram.","リンクを選択してコピーし、Instagramで共有してください。","Wähle und kopiere den Link, um ihn auf Instagram zu teilen."],
        ["Copiar","Copy","コピー","Kopieren"],
        ["Enlace copiado.","Link copied.","リンクをコピーしました。","Link kopiert."],
        ["No se pudo copiar el enlace.","Couldn’t copy the link.","リンクをコピーできませんでした。","Der Link konnte nicht kopiert werden."],
        ["Usá Copiar para compartir el enlace.","Use Copy to share the link.","コピーしてリンクを共有してください。","Verwende Kopieren, um den Link zu teilen."],
        ["El enlace del set todavía no está disponible.","The set link is not available yet.","このセットのリンクはまだありません。","Der Set-Link ist noch nicht verfügbar."],
        ["Exportar MP4 · Story / Reel","Export MP4 · Story / Reel","MP4を書き出す · ストーリーズ / リール","MP4 exportieren · Story / Reel"],
        ["Recortar video · Story / Reel","Create clip · Story / Reel","動画を切り出す · ストーリーズ / リール","Clip erstellen · Story / Reel"],
        ["Vista previa de la historia","Story preview","ストーリーのプレビュー","Story-Vorschau"],
        ["Animación","Animation","アニメーション","Animation"],
        ["Compartir solo el enlace en Facebook","Share just the link on Facebook","Facebookでリンクのみを共有","Nur den Link auf Facebook teilen"],
        ["Guardá el video y subilo a Instagram o Facebook.","Save the video and upload it to Instagram or Facebook.","動画を保存し、InstagramまたはFacebookに投稿してください。","Speichere das Video und lade es auf Instagram oder Facebook hoch."],
        ["Compartí el video con Instagram o Facebook. Si la app no aparece, descargalo.","Share the video to Instagram or Facebook. If the app isn’t listed, download it.","InstagramまたはFacebookで動画を共有してください。アプリが表示されない場合は動画を保存してください。","Teile das Video auf Instagram oder Facebook. Wenn die App nicht angezeigt wird, lade das Video herunter."],
        ["Formato de publicación","Post format","投稿形式","Beitragsformat"],
        ["Duraciones rápidas","Duration presets","長さのプリセット","Dauervorgaben"],
        ["Duración en segundos","Duration in seconds","長さ（秒）","Dauer in Sekunden"],
        ["Story · 15–60 s","Story · 15–60 s","ストーリーズ · 15–60秒","Story · 15–60 s"],
        ["Reel · 15–60 s","Reel · 15–60 s","リール · 15–60秒","Reel · 15–60 s"],
        ["Color de portada","Cover color","カバーの色","Coverfarbe"],
        ["Verde NCC","NCC green","NCCグリーン","NCC-Grün"],
        ["Mostaza oscuro","Dark mustard","ダークマスタード","Dunkles Senfgelb"],
        ["Recomendado · 20 s","Recommended · 20 s","おすすめ · 20秒","Empfohlen · 20 s"],
        ["La exportación se hace en tiempo real. Mantené la pantalla activa.","Export runs in real time. Keep your screen awake.","書き出しは実時間で行われます。画面をオンにしておいてください。","Der Export läuft in Echtzeit. Lass den Bildschirm eingeschaltet."],
        ["Inicio del recorte en segundos","Clip start in seconds","開始位置（秒）","Clipbeginn in Sekunden"],
        ["Retroceder un segundo","Back one second","1秒戻す","Eine Sekunde zurück"],
        ["Avanzar un segundo","Forward one second","1秒進める","Eine Sekunde vor"],
        ["Inicio en minutos y segundos","Start time in minutes and seconds","開始位置（分・秒）","Startzeit in Minuten und Sekunden"],
        ["Escuchar 20 s","Preview 20 s","20秒試聴","20 s vorhören"],
        ["Crear MP4 · 20 s","Create MP4 · 20 s","MP4を作成 · 20秒","MP4 erstellen · 20 s"],
        ["Crear video · 20 s","Create video · 20 s","動画を作成 · 20秒","Video erstellen · 20 s"],
        ["Compartir video…","Share video…","動画を共有…","Video teilen …"],
        ["Compartir en Instagram…","Share to Instagram…","Instagramで共有…","Auf Instagram teilen …"],
        ["Instagram en el celular · QR","Instagram on phone · QR","スマホでInstagramへ · QR","Instagram auf dem Handy · QR"],
        ["Preparar para Instagram","Prepare for Instagram","Instagram用に準備","Für Instagram vorbereiten"],
        ["Escaneá el QR y creá el video en el celular. Se conservan el inicio, la duración y el formato.","Scan to create the video on your phone with the same start, duration and format.","QRコードを読み取り、同じ開始位置、長さ、形式でスマホで動画を作成できます。","Scanne den QR-Code, um das Video mit demselben Startpunkt, derselben Dauer und demselben Format auf deinem Handy zu erstellen."],
        ["Copiar enlace del recorte","Copy clip link","クリップのリンクをコピー","Clip-Link kopieren"],
        ["Este navegador no comparte archivos. Abrí el recorte en el celular o guardá el video y elegilo desde Instagram.","This browser cannot share files. Open the clip on your phone or save the video and select it in Instagram.","このブラウザではファイルを共有できません。スマホでクリップを開くか、動画を保存してInstagramで選んでください。","Dieser Browser kann keine Dateien teilen. Öffne den Clip auf deinem Handy oder speichere das Video und wähle es in Instagram aus."],
        ["Elegí Instagram → Historias. Si solo aparecen chats, elegí Guardar video y después Abrir Instagram.","Choose Instagram → Stories. If only chats appear, choose Save Video, then Open Instagram.","Instagram → ストーリーズを選択。チャットしか表示されない場合は、ビデオを保存してInstagramを開いてください。","Wähle Instagram → Storys. Wenn nur Chats angezeigt werden, wähle „Video speichern“ und dann „Instagram öffnen“."],
        ["Elegí Instagram y luego Reels si aparece.","Choose Instagram, then Reels if available.","Instagramを選び、表示されたらリールを選択してください。","Wähle Instagram und dann Reels, falls verfügbar."],
        ["Descargar video","Download video","動画をダウンロード","Video herunterladen"],
        ["Descargar MP4","Download MP4","MP4をダウンロード","MP4 herunterladen"],
        ["Descargar WEBM","Download WebM","WebMをダウンロード","WebM herunterladen"],
        ["Copiar enlace del set","Copy set link","セットのリンクをコピー","Set-Link kopieren"],
        ["Volver a compartir","Back to sharing","共有画面に戻る","Zurück zum Teilen"],
        ["Leyendo duración…","Reading duration…","長さを確認中…","Dauer wird ermittelt …"],
        ["Este audio dura menos de 15 segundos.","This audio is shorter than 15 seconds.","この音源は15秒未満です。","Diese Audiodatei ist kürzer als 15 Sekunden."],
        ["Este navegador solo permite compartir el enlace.","This browser only supports link sharing.","このブラウザではリンクのみ共有できます。","Dieser Browser unterstützt nur das Teilen von Links."],
        ["Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.","This browser exports WebM. For MP4, use a compatible version of Safari or Chrome.","このブラウザではWebM形式になります。MP4対応のSafariかChromeを使ってください。","Dieser Browser exportiert WebM. Für MP4 verwende eine kompatible Version von Safari oder Chrome."],
        ["No se pudo leer el audio. Volvé a intentar.","Couldn’t read the audio. Try again.","音源を読み取れません。もう一度お試しください。","Die Audiodatei konnte nicht gelesen werden. Versuche es erneut."],
        ["No pudimos cargar el audio. Podés copiar el enlace del set.","Couldn’t load the audio. You can still copy the set link.","音源を読み込めません。リンクはコピーできます。","Die Audiodatei konnte nicht geladen werden. Du kannst den Set-Link weiterhin kopieren."],
        ["Usá mm:ss o hh:mm:ss.","Use mm:ss or hh:mm:ss.","分:秒または時:分:秒で入力してください。","Verwende mm:ss oder hh:mm:ss."],
        ["Detener escucha","Stop preview","試聴を停止","Vorhören beenden"],
        ["Cancelar video","Cancel video","作成をキャンセル","Video abbrechen"],
        ["No se pudo completar el video con sonido. Probá otro tramo o navegador.","Couldn’t create a video with audio. Try another section or browser.","音声付き動画を作成できませんでした。別の箇所かブラウザでお試しください。","Es konnte kein Video mit Ton erstellt werden. Versuche einen anderen Ausschnitt oder Browser."],
        ["Guardá el video y elegilo desde Instagram.","Save the video and select it in Instagram.","動画を保存し、Instagramで選択してください。","Speichere das Video und wähle es in Instagram aus."],
        ["Elegí Instagram en el menú del teléfono. Para agregar el enlace usá el sticker Enlace.","Select Instagram from the share menu. Use the Link sticker to add the URL.","共有メニューでInstagramを選び、リンクスタンプでURLを追加してください。","Wähle Instagram im Teilen-Menü. Verwende den Link-Sticker, um die URL hinzuzufügen."],
        ["No se pudo codificar el video. Probá en otro navegador.","Couldn’t encode the video. Try another browser.","動画を変換できませんでした。別のブラウザでお試しください。","Das Video konnte nicht kodiert werden. Versuche einen anderen Browser."],
        ["El audio terminó antes de completar el recorte.","The audio ended before the clip was complete.","切り出しが完了する前に音源が終了しました。","Die Audiodatei endete, bevor der Clip fertig war."],
        ["Preparando el archivo…","Preparing file…","ファイルを準備中…","Datei wird vorbereitet …"],
        ["No se pudo ubicar ese momento del audio.","Couldn’t seek to that position.","指定した位置に移動できませんでした。","Diese Wiedergabeposition konnte nicht erreicht werden."],
        ["El navegador no pudo iniciar la grabación.","Your browser couldn’t start recording.","録画を開始できませんでした。","Dein Browser konnte die Aufnahme nicht starten."],
        ["Cargando el fragmento…","Loading clip…","音源を読み込み中…","Clip wird geladen …"],
        ["La carga tardó demasiado. Volvé a intentar.","Loading timed out. Try again.","時間切れです。もう一度お試しください。","Zeitüberschreitung beim Laden. Versuche es erneut."],
        ["No se pudo iniciar el recorte. Revisá el audio o probá otro navegador.","Couldn’t start the clip. Check the audio or try another browser.","切り出しを開始できませんでした。音源を確認するか別のブラウザでお試しください。","Der Clip konnte nicht gestartet werden. Prüfe die Audiodatei oder versuche einen anderen Browser."],
        ["Descargá el archivo y abrilo desde Instagram.","Download the file and open it in Instagram.","動画を保存してInstagramで開いてください。","Lade die Datei herunter und öffne sie in Instagram."],
        ["Enlace copiado para el sticker de Instagram.","Link copied for the Instagram sticker.","Instagram用のリンクをコピーしました。","Link für den Instagram-Sticker kopiert."],
        ["Mantené la página visible durante el recorte.","Keep this page visible while creating your clip.","動画の作成中はこのページを表示したままにしてください。","Lass diese Seite beim Erstellen deines Clips sichtbar."],
        ["Contador de visitas","Visit counter","訪問者数","Besucherzähler"],
        ["Guía","Guide","ガイド","Guide"],
        ["Guía de la web","Website guide","サイトガイド","Website-Guide"],
        ["Encontrá tu próximo set","Find your next set","次のDJセットを見つけよう","Finde dein nächstes Set"],
        ["ALL MIXES muestra todo por fecha. Elegí WARM UP para algo tranquilo, TECHNO para bailar, RAW CUTS para sesiones más cortas o FAVS para la selección destacada.","ALL MIXES shows everything by date. Choose WARM UP for a quieter mood, TECHNO for dancing, RAW CUTS for shorter sessions, or FAVS for the featured selection.","ALL MIXESは公開日順で全セットを表示します。落ち着いた音楽はWARM UP、踊りたいならTECHNO、短いセッションはRAW CUTS、おすすめはFAVSを選んでください。","ALL MIXES zeigt alle Sets nach Datum. Wähle WARM UP für eine ruhigere Stimmung, TECHNO zum Tanzen, RAW CUTS für kürzere Sessions oder FAVS für die Empfehlungen."],
        ["Buscá y explorá","Search and explore","検索して探そう","Suchen und entdecken"],
        ["Usá la lupa para buscar sets. En la vista principal, tocá el contador de sets para alternar entre la lista compacta y las ondas. Los álbumes agrupan las sesiones.","Use the search icon to find sets. In the main view, tap the set counter to switch between the compact list and waveforms. Albums group related sessions.","虫眼鏡でセットを検索できます。メイン画面ではセット数をタップすると、リスト表示と波形表示を切り替えられます。アルバムは関連するセッションをまとめています。","Verwende die Lupe, um Sets zu finden. Tippe in der Hauptansicht auf den Set-Zähler, um zwischen kompakter Liste und Wellenform zu wechseln. Alben fassen verwandte Sessions zusammen."],
        ["Escuchá a tu manera","Listen your way","自分のペースで聴こう","Höre auf deine Weise"],
        ["Tocá Play para escuchar. Deslizá sobre la onda o la barra inferior para avanzar. Tocá la portada del reproductor inferior para abrirlo en grande y ver el tracklist.","Tap Play to listen. Seek using the waveform or bottom progress bar. Tap the cover in the bottom player to expand it and see the tracklist.","再生ボタンで聴き始めましょう。波形や下部のバーで再生位置を変更できます。下部プレーヤーのカバーをタップすると拡大表示され、トラックリストも確認できます。","Tippe auf Play, um Musik zu hören. Springe mit der Wellenform oder der unteren Fortschrittsleiste zu einer Stelle. Tippe auf das Cover im unteren Player, um ihn zu erweitern und die Tracklist zu sehen."],
        ["Guardá y compartí","Save and share","保存・共有しよう","Speichern und teilen"],
        ["El corazón indica que te gusta un set y la estrella lo guarda como favorito en tu navegador. Con Compartir podés enviar el enlace o crear un fragmento para redes.","Tap the heart to like a set and the star to save it as a favorite in your browser. Use Share to send the link or create a clip for social media.","ハートでいいね、星でブラウザーにお気に入り登録できます。共有からリンクを送ったり、SNS用のクリップを作成したりできます。","Tippe auf das Herz, wenn dir ein Set gefällt, und auf den Stern, um es im Browser als Favorit zu speichern. Teile den Link oder erstelle einen Clip für soziale Netzwerke."],
        ["Tené NCC siempre a mano","Keep NCC close","NCCをいつでも手元に","NCC immer griffbereit"],
        ["Instalá NCC con el botón APP para abrirlo desde tu pantalla de inicio o escritorio. En el menú principal también encontrás tracklists, fechas y más sobre CARDÚ.","Install NCC with the APP button to open it from your home screen or desktop. The main menu also has tracklists, tour dates, and more about CARDÚ.","APPボタンでNCCをインストールして、ホーム画面やデスクトップから開けます。メインメニューにはトラックリスト、出演日程、CARDÚの情報もあります。","Installiere NCC über die APP-Schaltfläche, um es vom Startbildschirm oder Desktop zu öffnen. Im Hauptmenü findest du außerdem Tracklists, Tourdaten und mehr über CARDÚ."],
        ["Anterior","Back","戻る","Zurück"],
        ["Siguiente","Next","次へ","Weiter"],
        ["Listo","Done","完了","Fertig"],
        ["Instalar app","Install app","インストール","App installieren"],
        ["Instalar NCC Music","Install NCC Music","NCC Musicをインストール","NCC Music installieren"],
        ["La app ocupa muy poco espacio. Los sets se reproducen por internet y no se descargan automáticamente.","The app takes up very little space. Sets stream online and aren’t downloaded automatically.","アプリは軽量です。音源はストリーミング再生され、自動保存されません。","Die App benötigt sehr wenig Speicherplatz. Die Sets werden online gestreamt und nicht automatisch heruntergeladen."],
        ["En Safari, tocá Compartir y después “Añadir a pantalla de inicio”.","In Safari, tap Share, then Add to Home Screen.","Safariの共有メニューから「ホーム画面に追加」をタップしてください。","Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“."],
        ["En Safari, abrí el menú Archivo y elegí “Añadir al Dock”.","In Safari, open File and choose Add to Dock.","Safariのファイルメニューから「Dockに追加」を選択してください。","Öffne in Safari das Menü „Ablage“ und wähle „Zum Dock hinzufügen“."],
        ["Abrí el menú de tu navegador y elegí “Instalar app” o “Añadir a pantalla de inicio”.","Open your browser menu and select Install app or Add to Home Screen.","ブラウザのメニューから「アプリをインストール」または「ホーム画面に追加」を選んでください。","Öffne das Browsermenü und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“."],
        ["Publicando…","Posting…","投稿中…","Wird veröffentlicht …"],
        ["El navegador no permite publicar de forma anónima.","This browser does not allow anonymous posts.","匿名で投稿できません。","Dieser Browser erlaubt keine anonymen Beiträge."],
        ["Volumen","Volume","音量","Lautstärke"],
        ["Calavera metálica mostaza de NCC","NCC mustard metallic skull","NCCのマスタード色のメタルスカル","Senfgelber Metalltotenkopf von NCC"],
        ["Saltar al contenido principal","Skip to main content","メインに移動","Zum Hauptinhalt springen"],
        ["Administrar","Manage","管理","Verwalten"],
        ["Panel de administración","Admin panel","管理パネル","Administrationsbereich"],
        ["[SETS]","[SETS]","[セット]","[SETS]"],
        ["[TRACKLISTS]","[TRACKLISTS]","[曲目]","[TRACKLISTS]"],
        ["[FECHAS]","[TOUR DATES]","[公演]","[TERMINE]"],
        ["[INFO]","[ABOUT]","[紹介]","[INFO]"],
        ["[SKIN]","[SKIN]","[スキン]","[DESIGN]"],
        ["FECHAS","TOUR DATES","公演日程","TOURDATEN"],
        ["SETS","SETS","セット","SETS"],
        ["TRACKLISTS","TRACKLISTS","曲目","TRACKLISTS"],
        ["INFO","ABOUT","プロフィール","INFO"],
        ["Ver tracklist","View tracklist","曲目を見る","Tracklist ansehen"],
        ["Tracklist","Tracklist","曲目","Tracklist"],
        ["TRACKLIST","TRACKLIST","曲目","TRACKLIST"],
        ["← Sets","← Sets","← セット","← Sets"],
        ["← Tracklists","← Tracklists","← 曲目","← Tracklists"],
        ["Seguidores","Followers","フォロワー","Follower"],
        ["Siguiendo","Following","フォロー中","Gefolgt"],
        ["Pistas","Tracks","トラック","Tracks"],
        ["Perfil","Profile","プロフィール","Profil"],
        ["Seguir a Nicolás Cardú","Follow Nicolás Cardú","Nicolás Cardúを","Nicolás Cardú folgen"],
        ["en SoundCloud","on SoundCloud","SoundCloudでフォロー","auf SoundCloud"],
        ["Mostaza","Mustard","マスタード","Senfgelb"],
        ["Azul marino","Navy blue","ネイビー","Dunkelblau"],
        ["Rosa oscuro","Dark pink","ダークピンク","Dunkelrosa"],
        ["Gris gastado","Worn gray","ダークグレー","Verwittertes Grau"],
        ["Ver todo","View all","すべて見る","Alle anzeigen"],
        ["Ver perfil","View profile","プロフィール","Profil ansehen"],
        ["Siguiendo en SoundCloud","Following on SoundCloud","SoundCloudでフォロー中","Auf SoundCloud gefolgt"],
        ["Reposts de SoundCloud","SoundCloud reposts","SoundCloudのリポスト","SoundCloud-Reposts"],
        ["Comentarios recientes","Recent comments","最近のコメント","Neueste Kommentare"],
        ["En","On","曲","Am"],
        ["Instalar NCC","Install NCC","NCCをインストール","NCC installieren"],
        ["Contacto ·","Booking ·","出演依頼 ·","Booking ·"],
        ["Perfil de CARDÚ en NCC","CARDÚ’s NCC profile","CARDÚのNCCプロフィール","CARDÚs NCC-Profil"],
        ["Abrir el perfil de CARDÚ en SoundCloud","Open CARDÚ’s SoundCloud profile","SoundCloudでCARDÚを見る","CARDÚs SoundCloud-Profil öffnen"],
        ["Ver a CARDÚ en SoundCloud","View CARDÚ on SoundCloud","SoundCloudでCARDÚを見る","CARDÚ auf SoundCloud ansehen"],
        ["Artist Pro · Edición NCC","Artist Pro · NCC edition","Artist Pro · NCC版","Artist Pro · NCC Edition"],
        ["137 Me gusta","137 likes","137 件のいいね","137 Likes"],
        ["SoundCloud · 28 dic 2026","SoundCloud · Dec 28, 2026","SoundCloud · 2026年12月28日","SoundCloud · 28. Dez. 2026"],
        ["287 mil reproducciones","287K plays","28.7万回再生","287 Tsd. Wiedergaben"],
        ["34,9 mil reproducciones","34.9K plays","3.49万回再生","34,9 Tsd. Wiedergaben"],
        ["Archivo de sets","Set Archive","セット一覧","Set-Archiv"],
        ["Próximas fechas","Upcoming shows","公演予定","Kommende Auftritte"],
        ["Las nuevas fechas se anunciarán acá.","New dates will be announced here.","新しい公演日はこちらでお知らせします。","Neue Termine werden hier bekannt gegeben."],
        ["Contacto para eventos","Bookings","出演依頼","Booking"],
        ["Detrás de la música","Behind the music","音楽の背景","Hinter der Musik"],
        ["Conocí la música electrónica a principios de 2003 y desde entonces no la pude dejar.","I discovered electronic music in early 2003 and I’ve been hooked ever since.","2003年の初めにエレクトロニック・ミュージックと出会って以来、ずっと夢中です。","Anfang 2003 entdeckte ich elektronische Musik und sie hat mich seitdem nicht mehr losgelassen."],
        ["Casi 24 años después, desde Buenos Aires, quiero compartir con ustedes algunos de los temas que más me marcaron en todo este tiempo.","Nearly 24 years later, here in Buenos Aires, I want to share some of the tracks that have stayed with me all these years.","あれからもうすぐ24年。今も心に残っている曲を、ブエノスアイレスから皆さんに届けたいと思っています。","Fast 24 Jahre später möchte ich hier aus Buenos Aires einige der Tracks mit euch teilen, die mich all die Jahre begleitet haben."],
        ["Para mí, la música electrónica se hizo para escucharla con todos sus detalles. Por eso creé NCC. Acá pueden escuchar mis sets en FLAC y WAV, sin pérdida de calidad, tal como los grabé.","To me, electronic music is meant to be heard in full detail. That’s why I built NCC. Here you can stream my sets in lossless FLAC and WAV, just as I recorded them.","エレクトロニック・ミュージックは、細かな音まで聴いてこそだと思います。そんな思いでNCCを作りました。ここでは僕のセットを、録音したままの音質で、FLACとWAVで聴けます。","Elektronische Musik sollte man in jedem Detail hören. Deshalb habe ich NCC gegründet. Hier könnt ihr meine Sets in verlustfreiem FLAC und WAV streamen, genau so, wie ich sie aufgenommen habe."],
        ["Enjoy!","Enjoy!","楽しんでください！","Viel Spaß!"],
        ["¿Importa?","Does it matter?","大事なこと？","Spielt das eine Rolle?"],
        ["¡Disfrutá la música! x)","Enjoy the music! x)","音楽を楽しんで！ x)","Viel Spaß mit der Musik! x)"],
        ["Sets en audio lossless, FLAC y WAV.","Lossless sets in FLAC and WAV.","FLACとWAVのロスレス音源。","Verlustfreie Sets in FLAC und WAV."],
        ["ÚLTIMOS SETS","LATEST SETS","最新セット","NEUESTE SETS"],
        ["VER TODOS →","VIEW ALL →","すべて見る →","ALLE ANZEIGEN →"],
        ["TODOS LOS SETS","ALL SETS","すべてのセット","ALLE SETS"],
        ["Portadas","Covers","カバー","Cover"],
        ["Lista","List","リスト","Liste"],
        ["COMENTARIOS","FREAKS COMMENTS","コメント","FREAKS-KOMMENTARE"],
        ["COMPARTIR MANIFIESTO","SHARE MANIFESTO","マニフェストを共有","MANIFEST TEILEN"],
        ["Idioma del manifiesto","Manifesto language","マニフェストの言語","Sprache des Manifests"],
        ["ESCUCHAR Y SEGUIR","LISTEN & FOLLOW","聴く・フォロー","HÖREN & FOLGEN"],
        ["SEGUIR Y CONECTAR","FOLLOW & CONNECT","フォローする","FOLGEN & KONTAKT"],
        ["Sets de la colección","Collection sets","コレクションのセット","Sets der Sammlung"],
        ["Colecciones","Collections","コレクション","Sammlungen"],
        ["Audio no disponible","Audio unavailable","音声なし","Audio nicht verfügbar"],
        ["Crear historia en Instagram","Create Instagram story","Instagramストーリーズを作成","Instagram-Story erstellen"],
        ["Abrir historia en Instagram","Open Instagram story","Instagramストーリーズを開く","Instagram-Story öffnen"],
        ["Hasta 20 s se abre Instagram con el video. Para más duración usá Compartir.","Up to 20 s opens in Instagram. Use Share for longer videos.","20秒以内ならInstagramで開きます。長い動画は共有を使ってください。","Bis zu 20 s werden in Instagram geöffnet. Verwende Teilen für längere Videos."],
        ["Abriendo Instagram con el video…","Opening Instagram with your video…","Instagramで動画を開いています…","Instagram wird mit deinem Video geöffnet …"],
        ["Terminá de publicar en Instagram.","Finish posting in Instagram.","Instagramで投稿を完了してください。","Schließe die Veröffentlichung in Instagram ab."],
        ["No se pudo abrir Historias. El video sigue listo para compartir.","Couldn’t open Stories. Your video is still ready to share.","ストーリーズを開けませんでした。動画は共有できます。","Storys konnten nicht geöffnet werden. Dein Video ist weiterhin bereit zum Teilen."],
        ["Si elegiste Guardar video, abrí Instagram y seleccioná el último video en Tu historia.","If you chose Save Video, open Instagram and select the latest video in Your story.","動画を保存した場合はInstagramでストーリーズを開き、最新の動画を選んでください。","Wenn du „Video speichern“ gewählt hast, öffne Instagram und wähle das neueste Video in deiner Story aus."],
        ["Abrir Instagram","Open Instagram","Instagramを開く","Instagram öffnen"],
        ["En Instagram, elegí Tu historia y seleccioná el video guardado.","In Instagram, choose Your story and select the saved video.","Instagramでストーリーズを開き、保存した動画を選んでください。","Wähle in Instagram „Deine Story“ und dann das gespeicherte Video."],
        ["En Instagram, creá un reel y seleccioná el video guardado.","In Instagram, create a reel and select the saved video.","Instagramでリールを作成し、保存した動画を選んでください。","Erstelle in Instagram ein Reel und wähle das gespeicherte Video."],
        ["Compartir desde el teléfono","Share from your phone","スマホから共有","Vom Handy teilen"],
        ["Enlace para Instagram","Instagram link","Instagramのリンク","Instagram-Link"],
        ["LOSSLESS","LOSSLESS","ロスレス","LOSSLESS"],
        ["ÁLBUMES","ALBUMS","アルバム","ALBEN"],
        ["Selección destacada de CARDÚ","CARDÚ’s featured selection","CARDÚのおすすめ","CARDÚs Empfehlungen"],
        ["Seleccionar audio · Story / Reel","Select audio · Story / Reel","音声を選択 · ストーリー / リール","Audio auswählen · Story / Reel"],
        ["Compartir momento · Story / Reel","Share a moment · Story / Reel","瞬間をシェア · ストーリー / リール","Moment teilen · Story / Reel"],
        ["Compartir momento","Share a moment","瞬間をシェア","Moment teilen"],
        ["Diseño del video","Video design","動画デザイン","Videodesign"],
        ["Seleccioná el fragmento de audio","Select an audio clip","音声クリップを選択","Audioausschnitt auswählen"],
    ]) {
        for (const value of row) messages.set(value, row);
    }
    const key = 'ncc-language-v1';
    let selected, language = 'es';
    try { selected = localStorage.getItem(key); } catch { /* Session only */ }
    if (!languages.includes(selected)) selected = null;
    const choose = (es,en,ja,de) => ({es,en,ja,de:de ?? en})[language];
    const locale = () => choose('es-AR','en-US','ja-JP','de-DE');
    const attributes = ['title','placeholder','aria-label','alt'];
    const controls = [
        '.main-nav .nav-link','.skin-trigger','#page-title','#sets-title','.booking-link span','.about-subtitle',
        '#tour-title','.tour-date-copy','#tracklists-section h2','.latest-sets-heading h2',
        '.latest-all-heading','.sc-stat span','.sc-group h3','.sc-group h3 a','.sc-visit','.sc-item small',
        '.sc-source','.sc-comment','.sc-follow strong','.sc-follow span','.sc-booking','.collection-copy p','.community-toggle span',
        '.skin-credit time','.expanded-moment span','.quality-label','.manifesto-share span','.back-to-sets','.set-count','.nns-count-copy',
        'button:not(.skin-title,.track-name,#track-name,.dock-queue-row)', 'option', '.skip-link',
        '.dock-queue-head strong','.player-options label','.player-options span','.empty-state','.empty-tracklist','.load-status','.sr-only',
        '.archive-month','.tracklist-record-date','.tracklist-record-meta','.tracklist-search-status',
        '.destination-label','.share-action-label','.share-copy-primary span','.share-native span','.share-section-label','#share-dialog h2','#share-status','#share-status a',
        '.ig-facebook','.ig-save','.ig-open','.ig-note','.ig-tip','.ig-transfer p','.waveform-comment-more','[role="status"]','#player-mode',
        '#expanded-tracklist-empty','#install-dialog h2','#install-dialog p','#player-message',
        '.ig-shortcut span','.ig-cue-label','.guide-label','.install-app-label','#guide-dialog h2','#guide-dialog h3','#guide-dialog p','#guide-next-label',
        '.expanded-waveform-heading time','#comment-list time','.waveform-status','#comment-status'
    ].join(',');
    const selector = controls + ',[title],[placeholder],[aria-label],[alt]';
    const exclude = '#admin-section,#edit-dialog,.set-notes,.set-tracklist,#expanded-tracklist,.comment-body,.ig-name,.skin-title,.tracklist-record-title';
    const original = new WeakMap();
    const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
    const prefixes = [
        ['Abrir reproductor ampliado: ','Open expanded player: ','拡大プレーヤーを開く：','Erweiterten Player öffnen: '],
        ['Reproductor ampliado: ','Expanded player: ','拡大プレーヤー：','Erweiterter Player: '],
        ['Abrir reproductor de ','Open player for ','プレーヤーを開く：','Player öffnen für '],
        ['Compartir en ','Share on ','共有先：','Teilen auf '], ['Compartir ','Share ','共有：','Teilen: '],
        ['Comentario en: ','Comment at: ','コメントの位置：','Kommentar bei: '], ['Comentario ubicado en ','Comment set at ','コメントの位置：','Kommentar bei '],
        ['Comentario de ','Comment by ','コメント：','Kommentar von '], ['Reproducir o pausar ','Play or pause ','再生・一時停止：','Abspielen oder pausieren: '],
        ['Posición en ','Position in ','再生位置：','Position in '], ['Reproducir ','Play ','再生：','Abspielen: '], ['Pausar ','Pause ','一時停止：','Pause: '],
        ['Quitar Favorito: ','Remove favorite: ','お気に入りから削除：','Favorit entfernen: '], ['Favorito: ','Favorite: ','お気に入り：','Favorit: '],
        ['Me gusta: ','Like: ','いいね：','Gefällt mir: '], ['Ir a ','Go to ','移動：','Gehe zu '],
        ['Preparando para Instagram · ','Preparing for Instagram · ','Instagram用に準備中 · ','Für Instagram vorbereiten · '],
        ['Creando video · ','Creating video · ','動画を作成中 · ','Video wird erstellt · '], ['Escuchando · ','Playing · ','試聴中 · ','Wiedergabe · '],
        ['Cargando forma de onda… ','Loading waveform… ','波形を読み込み中… ','Wellenform wird geladen … '],
        ['Ver todo · ','View all · ','すべて見る · ','Alle anzeigen · ']
    ];
    function translate(value,node) {
        const clipLabel = /^(Escuchar |Crear MP4 · |Crear video · )(\d+) s$/.exec(value);
        if (clipLabel) {
            const n = clipLabel[2];
            if (clipLabel[1] === 'Escuchar ') return choose(value,'Preview '+n+' s',n+'秒試聴',n+' s vorhören');
            return clipLabel[1].includes('MP4') ? choose(value,'Create MP4 · '+n+' s','MP4を作成 · '+n+'秒','MP4 erstellen · '+n+' s')
                : choose(value,'Create video · '+n+' s','動画を作成 · '+n+'秒','Video erstellen · '+n+' s');
        }
        const row = messages.get(value);
        if (row) return choose(...row);
        if (!value) return value;
        if (node.tagName === 'TIME' && node.dateTime && !node.classList.contains('tracklist-record-date')) {
            const date = new Date(node.dateTime);
            if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat(locale(),
                node.closest('#comment-list') ? {dateStyle:'medium',timeStyle:'short'} :
                {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(date);
        }
        if (node.matches('.set-count,.nns-count-copy') && /^sets?$/i.test(value)) return choose(value,value,'セット',value);
        const [month, year] = value.split(' ');
        if (months.includes(month) && /^\d{4}$/.test(year)) {
            return new Date(+year,months.indexOf(month),1).toLocaleDateString(locale(),{month:'long',year:'numeric'});
        }
        if (value.endsWith(' · Guardado en este navegador')) return translate(value.split(' · ')[0],node) +
            choose(' · Guardado en este navegador',' · Saved in this browser',' · このブラウザに保存済み',' · In diesem Browser gespeichert');
        if (value.startsWith('Respuesta para ')) return value.replace(/^Respuesta para (.+)\.$/, choose('$&','Replying to $1.','$1 に返信中。','Antwort an $1.'));
        if (value.startsWith('Comentario de ')) return value.replace(/^Comentario de (.+) en ([\d:]+)$/, choose('$&','Comment by $1 at $2','$1 のコメント（$2）','Kommentar von $1 bei $2'));
        const prefix = prefixes.find(([es,en]) => value.startsWith(es) || value.startsWith(en));
        if (prefix) {
            const rest = value.slice(value.startsWith(prefix[0]) ? prefix[0].length : prefix[1].length);
            if (prefix[0] === 'Ver todo · ') return choose(...prefix) + translate(rest,node);
            return choose(...prefix) + rest
                .replace('. Tocá o arrastrá para desplazarte.',choose('$&','. Tap or drag to seek.','。タップまたはドラッグして移動。','. Tippe oder ziehe, um zu springen.'))
                .replace('. Mantené presionado y arrastrá para desplazarte.',choose('$&','. Press and drag to seek.','。長押ししてドラッグで移動。','. Gedrückt halten und ziehen, um zu springen.'));
        }
        return value.replace(/^Publicado como (.+) en ([\d:]+)\.$/,choose('$&','Posted as $1 at $2.','$1 として $2 に投稿しました。','Als $1 bei $2 veröffentlicht.'))
            .replace(/^(\d+) coincidencias?/, (_,n) => choose(_,n + (n === '1' ? ' match' : ' matches'),n + '件',n + (n === '1' ? ' Treffer' : ' Treffer')))
            .replace(/^(\d+ match(?:es)?) en /,'$1 in ').replace(/^(\d+件) en (\d+) sets?$/,'$2セットで$1')
            .replace(/^(\d+) (tracklists?) publicados?$/,choose('$&','$1 $2 published','公開中の曲目：$1件','$1 $2 veröffentlicht'))
            .replace(/^(\d+) tracks?$/,choose('$&','$&','$1曲','$1 Tracks')).replace(/\bARCHIVO$/,choose('ARCHIVO','ARCHIVE','アーカイブ','ARCHIV'))
            .replace(/^(\d+) comentarios cerca de /,choose('$&','$1 comments near ','コメント$1件 · ','$1 Kommentare bei '))
            .replace(/^\+ (\d+) más$/,choose('$&','+ $1 more','ほか$1件','+ $1 weitere'));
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
            if (!value || previous?.translated === value || (node.tagName === 'TIME' && field.nodeType !== 3)) continue;
            const text = value.trim();
            const translated = value.replace(text, () => translate(text,node));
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
    const label = document.createElement('label');
    label.className = 'site-language';
    label.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/></svg>';
    const indicator = document.createElement('span');
    indicator.setAttribute('aria-hidden','true');
    const select = document.createElement('select');
    for (const [code,name] of [['en','English'],['es','Español'],['ja','日本語'],['de','Deutsch']]) {
        const option = new Option(name,code);
        option.lang = code;
        option.label = code.toUpperCase() + ' · ' + name;
        select.add(option);
    }
    label.append(indicator,select);
    function apply() {
        const englishDefault = document.documentElement.dataset.skin === 'soundcloud';
        language = selected || (englishDefault ? 'en' : 'es');
        observer.disconnect();
        scan(document.body,false);
        document.documentElement.lang = language;
        select.value = language;
        indicator.textContent = language.toUpperCase();
        select.title = select.selectedOptions[0].label;
        select.setAttribute('aria-label',choose('Idioma','Language','言語','Sprache'));
        const menu = document.querySelector('.skin-control');
        if (menu && !label.isConnected) menu.before(label);
        if (selected || englishDefault) {
            scan(document.body,true);
            observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:attributes});
        }
    }
    select.addEventListener('change', () => {
        selected = select.value;
        try { localStorage.setItem(key, selected); } catch { /* Session only */ }
        apply();
        if (['es','en'].includes(language)) document.querySelector('[data-manifesto-lang="' + language + '"]')?.click();
    });
    document.addEventListener('DOMContentLoaded', () => {
        if (['es','en'].includes(selected) && !new URLSearchParams(location.search).has('lang')) {
            document.querySelector('[data-manifesto-lang="' + selected + '"]')?.click();
        }
    });
    window.NCCLanguage = { apply };
})();
