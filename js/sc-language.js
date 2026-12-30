// Shared public UI. Keep editorial text, names, comments and admin fields untouched.
(() => {
    const languages = ['es','en','ja'];
    const messages = new Map();
    for (const row of [
        ["Cambiar vista","Change view","表示を変更"],
        ["Saltar al contenido","Skip to content","コンテンツへ"],
        ["Escuchar","Listen","聴く"],
        ["Manifiesto","Manifesto","マニフェスト"],
        ["Redes sociales de Nicolás Cardú","Nicolás Cardú’s social links","Nicolás CardúのSNS"],
        ["Telegram · Descargar sets","Telegram · Download sets","Telegram · セットをダウンロード"],
        ["Álbumes","Albums","アルバム"],
        ["Filtrar por colección","Filter by collection","コレクションで絞り込む"],
        ["Favoritos guardados en este navegador","Favorites saved in this browser","このブラウザに保存したお気に入り"],
        ["Favoritos","Favorites","お気に入り"],
        ["Buscar sets o temas","Search sets or tracks","セットや曲を検索"],
        ["Filtrar por categoría","Filter by category","カテゴリーで絞り込む"],
        ["Filtrar por mood","Filter by mood","ムードで絞り込む"],
        ["Vista de lista","List view","リスト表示"],
        ["Vista de ondas","Waveform view","波形表示"],
        ["Intensidad: Amarillo","Intensity: Yellow","強度：黄色"],
        ["Intensidad: Naranja","Intensity: Orange","強度：オレンジ"],
        ["Intensidad: Azul","Intensity: Blue","強度：青"],
        ["Buscar y filtrar","Search and filter","検索と絞り込み"],
        ["No hay sets en esta categoría.","No sets in this category.","このカテゴリーにはセットがありません。"],
        ["Ordenar sets","Sort sets","並べ替え"],
        ["Recientes","Newest","新しい順"],
        ["Intensidad","Energy","強度"],
        ["Más antiguos","Oldest","古い順"],
        ["No hay sets para esa búsqueda.","No sets match your search.","該当するセットはありません。"],
        ["Cargando tus sets…","Loading your sets…","セットを読み込み中…"],
        ["Cargando sets…","Loading sets…","セットを読み込み中…"],
        ["Todavía no guardaste favoritos en esta colección.","You haven’t saved any favorites in this collection yet.","このコレクションにお気に入りはまだありません。"],
        ["Todavía no hay sets en esta colección.","No sets in this collection yet.","このコレクションにセットはまだありません。"],
        ["Volver a intentar","Try again","再試行"],
        ["No pudimos actualizar los sets. Volvé a intentar.","Couldn’t refresh the sets. Try again.","セットを更新できませんでした。もう一度お試しください。"],
        ["Tocá reproducir para empezar a escuchar.","Tap play to start listening.","再生ボタンをタップしてください。"],
        ["No pudimos reproducir este set. Volvé a intentar o elegí otro.","Couldn’t play this set. Try again or choose another one.","再生できませんでした。もう一度試すか、別のセットを選んでください。"],
        ["Este set no está disponible ahora. Probá de nuevo o elegí otro.","This set is unavailable. Try again or choose another one.","このセットは現在利用できません。別のセットを選んでください。"],
        ["El navegador no permite guardar tus preferencias. Revisá su configuración de almacenamiento.","Check your browser’s storage settings to save preferences.","設定を保存するにはブラウザのストレージ設定を確認してください。"],
        ["El audio de este set ya no está disponible; su tracklist permanece en el archivo.","The audio is unavailable. The tracklist is still in the archive.","音源は現在利用できません。曲目はアーカイブで確認できます。"],
        ["Cola de reproducción","Next up","次に再生"],
        ["Cerrar cola","Close queue","再生キューを閉じる"],
        ["Reproducción aleatoria","Shuffle","シャッフル"],
        ["Repetir set","Repeat set","リピート"],
        ["Abrir reproductor","Open player","プレーヤーを開く"],
        ["Reproductor de música","Music player","音楽プレーヤー"],
        ["Reproductor ampliado","Expanded player","拡大プレーヤー"],
        ["Abrir reproductor ampliado","Open expanded player","拡大プレーヤーを開く"],
        ["Minimizar reproductor","Minimize player","プレーヤーを最小化"],
        ["Minimizar","Minimize","最小化"],
        ["LISTO PARA ESCUCHAR","READY TO PLAY","再生準備完了"],
        ["Elegí un set","Choose a set","セットを選択"],
        ["Elegí un set para abrir el reproductor","Choose a set to open the player","セットを選択してプレーヤーを開く"],
        ["Elegí un set para abrir el reproductor.","Choose a set to open the player.","セットを選択してプレーヤーを開いてください。"],
        ["Set anterior","Previous set","前のセット"],
        ["Siguiente set","Next set","次のセット"],
        ["Reproducir","Play","再生"],
        ["Reproducir set","Play set","セットを再生"],
        ["Pausar","Pause","一時停止"],
        ["Pausa","Pause","一時停止"],
        ["Silenciar","Mute","ミュート"],
        ["Activar sonido","Unmute","ミュート解除"],
        ["Posición de reproducción","Playback position","再生位置"],
        ["Preferencias del set actual","Current set options","セットのオプション"],
        ["Progreso del audio","Audio progress","再生状況"],
        ["Mostrar forma de onda","Show waveform","波形を表示"],
        ["Ocultar forma de onda","Hide waveform","波形を非表示"],
        ["Forma de onda","Waveform","波形"],
        ["Cargando forma de onda…","Loading waveform…","波形を読み込み中…"],
        ["Forma de onda no disponible. Podés usar la barra de progreso.","Waveform unavailable. Use the progress bar.","波形を表示できません。再生バーを使ってください。"],
        ["Esperá a que cargue la duración del set.","Waiting for the set duration.","再生時間を取得中です。"],
        ["Me gusta","Like","いいね"],
        ["Favorito","Favorite","お気に入り"],
        ["Quitar Favorito","Remove favorite","お気に入りから削除"],
        ["Quitar Me gusta","Unlike","いいねを取り消す"],
        ["Comentario","Comment","コメント"],
        ["Responder","Reply","返信"],
        ["Agregar emoji al comentario","Add emoji to comment","コメントに絵文字を追加"],
        ["Usar el momento actual","Use current playback time","現在の再生位置を使う"],
        ["Momento actual del comentario","Comment timestamp","コメントの位置"],
        ["Publicar comentario","Post comment","コメントを投稿"],
        ["Mostrar comentarios","Show comments","コメントを表示"],
        ["Ocultar comentarios","Hide comments","コメントを非表示"],
        ["Comentarios en el waveform","Comments on the waveform","波形上のコメント"],
        ["Cargando comentarios…","Loading comments…","コメントを読み込み中…"],
        ["Todavía no hay comentarios. Sé el primer freak.","No comments yet. Be the first freak.","まだコメントはありません。最初のコメントを投稿しましょう。"],
        ["Comentarios no disponibles.","Comments unavailable.","コメントを表示できません。"],
        ["Escribí un comentario.","Write a comment.","コメントを入力してください。"],
        ["Tocá el punto del waveform donde querés dejar el comentario.","Tap the waveform to place your comment.","コメントを付けたい位置を波形上でタップしてください。"],
        ["Mostrar los temas del tracklist","Show tracks","曲目を表示"],
        ["Todavía no hay un tracklist publicado para este set.","No tracklist has been published for this set yet.","このセットの曲目はまだ公開されていません。"],
        ["Todavía no hay tracklists publicados.","No tracklists have been published yet.","曲目はまだ公開されていません。"],
        ["Ver ficha","View set","セットを見る"],
        ["Ficha del set","Set details","セットの詳細"],
        ["Cargando set…","Loading set…","セットを読み込み中…"],
        ["Este set no existe o no está publicado.","This set is unavailable or unpublished.","このセットは非公開または利用できません。"],
        ["Buscar en Tracklists","Search tracklists","曲目を検索"],
        ["Buscar artista, track, remix o set…","Search artists, tracks, remixes or sets…","アーティスト、曲、リミックス、セットを検索…"],
        ["Limpiar","Clear","クリア"],
        ["Sin fecha","Undated","日付なし"],
        ["Cargando tracklists…","Loading tracklists…","曲目を読み込み中…"],
        ["No encontramos tracks o sets con esa búsqueda.","No matching tracks or sets.","該当する曲やセットはありません。"],
        ["Cerrar","Close","閉じる"],
        ["Compartir","Share","共有"],
        ["Compartir en","Share on","共有先"],
        ["Compartir set actual","Share current set","再生中のセットを共有"],
        ["Compartir enlace…","Share link…","リンクを共有…"],
        ["Vista previa del set","Set preview","セットのプレビュー"],
        ["Copiar enlace","Copy link","リンクをコピー"],
        ["Copiado","Copied","コピー済み"],
        ["Enlace del set","Set link","セットのリンク"],
        ["Compartir desde el dispositivo","Share from your device","デバイスから共有"],
        ["Enlace copiado. Pegalo en una historia o mensaje de Instagram.","Link copied. Paste it into an Instagram story or message.","リンクをコピーしました。Instagramのストーリーやメッセージに貼り付けてください。"],
        ["Seleccioná el enlace y copialo para compartirlo en Instagram.","Select and copy the link to share it on Instagram.","リンクを選択してコピーし、Instagramで共有してください。"],
        ["Copiar","Copy","コピー"],
        ["Enlace copiado.","Link copied.","リンクをコピーしました。"],
        ["No se pudo copiar el enlace.","Couldn’t copy the link.","リンクをコピーできませんでした。"],
        ["Usá Copiar para compartir el enlace.","Use Copy to share the link.","コピーしてリンクを共有してください。"],
        ["El enlace del set todavía no está disponible.","The set link is not available yet.","このセットのリンクはまだありません。"],
        ["Exportar MP4 · Story / Reel","Export MP4 · Story / Reel","MP4を書き出す · ストーリーズ / リール"],
        ["Recortar video · Story / Reel","Create clip · Story / Reel","動画を切り出す · ストーリーズ / リール"],
        ["Vista previa de la historia","Story preview","ストーリーのプレビュー"],
        ["Animación","Animation","アニメーション"],
        ["Compartir solo el enlace en Facebook","Share just the link on Facebook","Facebookでリンクのみを共有"],
        ["Guardá el video y subilo a Instagram o Facebook.","Save the video and upload it to Instagram or Facebook.","動画を保存し、InstagramまたはFacebookに投稿してください。"],
        ["Compartí el video con Instagram o Facebook. Si la app no aparece, descargalo.","Share the video to Instagram or Facebook. If the app isn’t listed, download it.","InstagramまたはFacebookで動画を共有してください。アプリが表示されない場合は動画を保存してください。"],
        ["Formato de publicación","Post format","投稿形式"],
        ["Duraciones rápidas","Duration presets","長さのプリセット"],
        ["Duración en segundos","Duration in seconds","長さ（秒）"],
        ["Story · 15–60 s","Story · 15–60 s","ストーリーズ · 15–60秒"],
        ["Reel · 15–60 s","Reel · 15–60 s","リール · 15–60秒"],
        ["Color de portada","Cover color","カバーの色"],
        ["Verde NCC","NCC green","NCCグリーン"],
        ["Mostaza oscuro","Dark mustard","ダークマスタード"],
        ["Recomendado · 20 s","Recommended · 20 s","おすすめ · 20秒"],
        ["La exportación se hace en tiempo real. Mantené la pantalla activa.","Export runs in real time. Keep your screen awake.","書き出しは実時間で行われます。画面をオンにしておいてください。"],
        ["Inicio del recorte en segundos","Clip start in seconds","開始位置（秒）"],
        ["Retroceder un segundo","Back one second","1秒戻す"],
        ["Avanzar un segundo","Forward one second","1秒進める"],
        ["Inicio en minutos y segundos","Start time in minutes and seconds","開始位置（分・秒）"],
        ["Escuchar 20 s","Preview 20 s","20秒試聴"],
        ["Crear MP4 · 20 s","Create MP4 · 20 s","MP4を作成 · 20秒"],
        ["Crear video · 20 s","Create video · 20 s","動画を作成 · 20秒"],
        ["Compartir video…","Share video…","動画を共有…"],
        ["Compartir en Instagram…","Share to Instagram…","Instagramで共有…"],
        ["Instagram en el celular · QR","Instagram on phone · QR","スマホでInstagramへ · QR"],
        ["Preparar para Instagram","Prepare for Instagram","Instagram用に準備"],
        ["Escaneá el QR y creá el video en el celular. Se conservan el inicio, la duración y el formato.","Scan to create the video on your phone with the same start, duration and format.","QRコードを読み取り、同じ開始位置、長さ、形式でスマホで動画を作成できます。"],
        ["Copiar enlace del recorte","Copy clip link","クリップのリンクをコピー"],
        ["Este navegador no comparte archivos. Abrí el recorte en el celular o guardá el video y elegilo desde Instagram.","This browser cannot share files. Open the clip on your phone or save the video and select it in Instagram.","このブラウザではファイルを共有できません。スマホでクリップを開くか、動画を保存してInstagramで選んでください。"],
        ["Elegí Instagram → Historias. Si solo aparecen chats, elegí Guardar video y después Abrir Instagram.","Choose Instagram → Stories. If only chats appear, choose Save Video, then Open Instagram.","Instagram → ストーリーズを選択。チャットしか表示されない場合は、ビデオを保存してInstagramを開いてください。"],
        ["Elegí Instagram y luego Reels si aparece.","Choose Instagram, then Reels if available.","Instagramを選び、表示されたらリールを選択してください。"],
        ["Descargar video","Download video","動画をダウンロード"],
        ["Descargar MP4","Download MP4","MP4をダウンロード"],
        ["Descargar WEBM","Download WebM","WebMをダウンロード"],
        ["Copiar enlace del set","Copy set link","セットのリンクをコピー"],
        ["Volver a compartir","Back to sharing","共有画面に戻る"],
        ["Leyendo duración…","Reading duration…","長さを確認中…"],
        ["Este audio dura menos de 15 segundos.","This audio is shorter than 15 seconds.","この音源は15秒未満です。"],
        ["Este navegador solo permite compartir el enlace.","This browser only supports link sharing.","このブラウザではリンクのみ共有できます。"],
        ["Este navegador exporta WebM. Para MP4 usá Safari o Chrome con soporte MP4.","This browser exports WebM. For MP4, use a compatible version of Safari or Chrome.","このブラウザではWebM形式になります。MP4対応のSafariかChromeを使ってください。"],
        ["No se pudo leer el audio. Volvé a intentar.","Couldn’t read the audio. Try again.","音源を読み取れません。もう一度お試しください。"],
        ["No pudimos cargar el audio. Podés copiar el enlace del set.","Couldn’t load the audio. You can still copy the set link.","音源を読み込めません。リンクはコピーできます。"],
        ["Usá mm:ss o hh:mm:ss.","Use mm:ss or hh:mm:ss.","分:秒または時:分:秒で入力してください。"],
        ["Detener escucha","Stop preview","試聴を停止"],
        ["Cancelar video","Cancel video","作成をキャンセル"],
        ["No se pudo completar el video con sonido. Probá otro tramo o navegador.","Couldn’t create a video with audio. Try another section or browser.","音声付き動画を作成できませんでした。別の箇所かブラウザでお試しください。"],
        ["Guardá el video y elegilo desde Instagram.","Save the video and select it in Instagram.","動画を保存し、Instagramで選択してください。"],
        ["Elegí Instagram en el menú del teléfono. Para agregar el enlace usá el sticker Enlace.","Select Instagram from the share menu. Use the Link sticker to add the URL.","共有メニューでInstagramを選び、リンクスタンプでURLを追加してください。"],
        ["No se pudo codificar el video. Probá en otro navegador.","Couldn’t encode the video. Try another browser.","動画を変換できませんでした。別のブラウザでお試しください。"],
        ["El audio terminó antes de completar el recorte.","The audio ended before the clip was complete.","切り出しが完了する前に音源が終了しました。"],
        ["Preparando el archivo…","Preparing file…","ファイルを準備中…"],
        ["No se pudo ubicar ese momento del audio.","Couldn’t seek to that position.","指定した位置に移動できませんでした。"],
        ["El navegador no pudo iniciar la grabación.","Your browser couldn’t start recording.","録画を開始できませんでした。"],
        ["Cargando el fragmento…","Loading clip…","音源を読み込み中…"],
        ["La carga tardó demasiado. Volvé a intentar.","Loading timed out. Try again.","時間切れです。もう一度お試しください。"],
        ["No se pudo iniciar el recorte. Revisá el audio o probá otro navegador.","Couldn’t start the clip. Check the audio or try another browser.","切り出しを開始できませんでした。音源を確認するか別のブラウザでお試しください。"],
        ["Descargá el archivo y abrilo desde Instagram.","Download the file and open it in Instagram.","動画を保存してInstagramで開いてください。"],
        ["Enlace copiado para el sticker de Instagram.","Link copied for the Instagram sticker.","Instagram用のリンクをコピーしました。"],
        ["Mantené la página visible durante el recorte.","Keep this page visible while creating your clip.","動画の作成中はこのページを表示したままにしてください。"],
        ["Contador de visitas","Visit counter","訪問者数"],
        ["Guía","Guide","ガイド"],
        ["Guía de la web","Website guide","サイトガイド"],
        ["Encontrá tu próximo set","Find your next set","次のDJセットを見つけよう"],
        ["ALL MIXES muestra todo por fecha. Elegí WARM UP para algo tranquilo, TECHNO para bailar, RAW CUTS para sesiones más cortas o FAVS para la selección destacada.","ALL MIXES shows everything by date. Choose WARM UP for a quieter mood, TECHNO for dancing, RAW CUTS for shorter sessions, or FAVS for the featured selection.","ALL MIXESは公開日順で全セットを表示します。落ち着いた音楽はWARM UP、踊りたいならTECHNO、短いセッションはRAW CUTS、おすすめはFAVSを選んでください。"],
        ["Buscá y explorá","Search and explore","検索して探そう"],
        ["Usá la lupa para buscar sets. En la vista principal, tocá el contador de sets para alternar entre la lista compacta y las ondas. Los álbumes agrupan las sesiones.","Use the search icon to find sets. In the main view, tap the set counter to switch between the compact list and waveforms. Albums group related sessions.","虫眼鏡でセットを検索できます。メイン画面ではセット数をタップすると、リスト表示と波形表示を切り替えられます。アルバムは関連するセッションをまとめています。"],
        ["Escuchá a tu manera","Listen your way","自分のペースで聴こう"],
        ["Tocá Play para escuchar. Deslizá sobre la onda o la barra inferior para avanzar. Tocá la portada del reproductor inferior para abrirlo en grande y ver el tracklist.","Tap Play to listen. Seek using the waveform or bottom progress bar. Tap the cover in the bottom player to expand it and see the tracklist.","再生ボタンで聴き始めましょう。波形や下部のバーで再生位置を変更できます。下部プレーヤーのカバーをタップすると拡大表示され、トラックリストも確認できます。"],
        ["Guardá y compartí","Save and share","保存・共有しよう"],
        ["El corazón indica que te gusta un set y la estrella lo guarda como favorito en tu navegador. Con Compartir podés enviar el enlace o crear un fragmento para redes.","Tap the heart to like a set and the star to save it as a favorite in your browser. Use Share to send the link or create a clip for social media.","ハートでいいね、星でブラウザーにお気に入り登録できます。共有からリンクを送ったり、SNS用のクリップを作成したりできます。"],
        ["Tené NCC siempre a mano","Keep NCC close","NCCをいつでも手元に"],
        ["Instalá NCC con el botón APP para abrirlo desde tu pantalla de inicio o escritorio. En el menú principal también encontrás tracklists, fechas y más sobre CARDÚ.","Install NCC with the APP button to open it from your home screen or desktop. The main menu also has tracklists, tour dates, and more about CARDÚ.","APPボタンでNCCをインストールして、ホーム画面やデスクトップから開けます。メインメニューにはトラックリスト、出演日程、CARDÚの情報もあります。"],
        ["Anterior","Back","戻る"],
        ["Siguiente","Next","次へ"],
        ["Listo","Done","完了"],
        ["Instalar app","Install app","インストール"],
        ["Instalar NCC Music","Install NCC Music","NCC Musicをインストール"],
        ["La app ocupa muy poco espacio. Los sets se reproducen por internet y no se descargan automáticamente.","The app takes up very little space. Sets stream online and aren’t downloaded automatically.","アプリは軽量です。音源はストリーミング再生され、自動保存されません。"],
        ["En Safari, tocá Compartir y después “Añadir a pantalla de inicio”.","In Safari, tap Share, then Add to Home Screen.","Safariの共有メニューから「ホーム画面に追加」をタップしてください。"],
        ["En Safari, abrí el menú Archivo y elegí “Añadir al Dock”.","In Safari, open File and choose Add to Dock.","Safariのファイルメニューから「Dockに追加」を選択してください。"],
        ["Abrí el menú de tu navegador y elegí “Instalar app” o “Añadir a pantalla de inicio”.","Open your browser menu and select Install app or Add to Home Screen.","ブラウザのメニューから「アプリをインストール」または「ホーム画面に追加」を選んでください。"],
        ["Publicando…","Posting…","投稿中…"],
        ["El navegador no permite publicar de forma anónima.","This browser does not allow anonymous posts.","匿名で投稿できません。"],
        ["Volumen","Volume","音量"],
        ["Calavera metálica mostaza de NCC","NCC mustard metallic skull","NCCのマスタード色のメタルスカル"],
        ["Saltar al contenido principal","Skip to main content","メインに移動"],
        ["Administrar","Manage","管理"],
        ["Panel de administración","Admin panel","管理パネル"],
        ["[SETS]","[SETS]","[セット]"],
        ["[TRACKLISTS]","[TRACKLISTS]","[曲目]"],
        ["[FECHAS]","[TOUR DATES]","[公演]"],
        ["[INFO]","[ABOUT]","[紹介]"],
        ["[SKIN]","[SKIN]","[スキン]"],
        ["FECHAS","TOUR DATES","公演日程"],
        ["SETS","SETS","セット"],
        ["TRACKLISTS","TRACKLISTS","曲目"],
        ["INFO","ABOUT","プロフィール"],
        ["Ver tracklist","View tracklist","曲目を見る"],
        ["Tracklist","Tracklist","曲目"],
        ["TRACKLIST","TRACKLIST","曲目"],
        ["← Sets","← Sets","← セット"],
        ["← Tracklists","← Tracklists","← 曲目"],
        ["Seguidores","Followers","フォロワー"],
        ["Siguiendo","Following","フォロー中"],
        ["Pistas","Tracks","トラック"],
        ["Perfil","Profile","プロフィール"],
        ["Seguir a Nicolás Cardú","Follow Nicolás Cardú","Nicolás Cardúを"],
        ["en SoundCloud","on SoundCloud","SoundCloudでフォロー"],
        ["Mostaza","Mustard","マスタード"],
        ["Azul marino","Navy blue","ネイビー"],
        ["Rosa oscuro","Dark pink","ダークピンク"],
        ["Gris gastado","Worn gray","ダークグレー"],
        ["Ver todo","View all","すべて見る"],
        ["Ver perfil","View profile","プロフィール"],
        ["Siguiendo en SoundCloud","Following on SoundCloud","SoundCloudでフォロー中"],
        ["Reposts de SoundCloud","SoundCloud reposts","SoundCloudのリポスト"],
        ["Comentarios recientes","Recent comments","最近のコメント"],
        ["En","On","曲"],
        ["Instalar NCC","Install NCC","NCCをインストール"],
        ["Contacto ·","Booking ·","出演依頼 ·"],
        ["Perfil de CARDÚ en NCC","CARDÚ’s NCC profile","CARDÚのNCCプロフィール"],
        ["Abrir el perfil de CARDÚ en SoundCloud","Open CARDÚ’s SoundCloud profile","SoundCloudでCARDÚを見る"],
        ["Ver a CARDÚ en SoundCloud","View CARDÚ on SoundCloud","SoundCloudでCARDÚを見る"],
        ["Artist Pro · Edición NCC","Artist Pro · NCC edition","Artist Pro · NCC版"],
        ["137 Me gusta","137 likes","137 件のいいね"],
        ["SoundCloud · 28 dic 2026","SoundCloud · Dec 28, 2026","SoundCloud · 2026年12月28日"],
        ["287 mil reproducciones","287K plays","28.7万回再生"],
        ["34,9 mil reproducciones","34.9K plays","3.49万回再生"],
        ["Archivo de sets","Set Archive","セット一覧"],
        ["Próximas fechas","Upcoming shows","公演予定"],
        ["Las nuevas fechas se anunciarán acá.","New dates will be announced here.","新しい公演日はこちらでお知らせします。"],
        ["CONTRATACIONES","BOOK ME","出演依頼"],
        ["Detrás de la música","Behind the music","音楽の背景"],
        ["Conocí la música electrónica a principios de 2003 y desde entonces no la pude dejar.","I discovered electronic music in early 2003 and I’ve been hooked ever since.","2003年の初めにエレクトロニック・ミュージックと出会って以来、ずっと夢中です。"],
        ["Casi 24 años después, desde Buenos Aires, quiero compartir con ustedes algunos de los temas que más me marcaron en todo este tiempo.","Nearly 24 years later, here in Buenos Aires, I want to share some of the tracks that have stayed with me all these years.","あれからもうすぐ24年。今も心に残っている曲を、ブエノスアイレスから皆さんに届けたいと思っています。"],
        ["Para mí, la música electrónica se hizo para escucharla con todos sus detalles. Por eso creé NCC. Acá pueden escuchar mis sets en FLAC y WAV, sin pérdida de calidad, tal como los grabé.","To me, electronic music is meant to be heard in full detail. That’s why I built NCC. Here you can stream my sets in lossless FLAC and WAV, just as I recorded them.","エレクトロニック・ミュージックは、細かな音まで聴いてこそだと思います。そんな思いでNCCを作りました。ここでは僕のセットを、録音したままの音質で、FLACとWAVで聴けます。"],
        ["Enjoy!","Enjoy!","楽しんでください！"],
        ["¿Importa?","Does it matter?","大事なこと？"],
        ["¡Disfrutá la música! x)","Enjoy the music! x)","音楽を楽しんで！ x)"],
        ["Sets en audio lossless, FLAC y WAV.","Lossless sets in FLAC and WAV.","FLACとWAVのロスレス音源。"],
        ["ÚLTIMOS SETS","LATEST SETS","最新セット"],
        ["VER TODOS →","VIEW ALL →","すべて見る →"],
        ["TODOS LOS SETS","ALL SETS","すべてのセット"],
        ["Portadas","Covers","カバー"],
        ["Lista","List","リスト"],
        ["COMENTARIOS","FREAKS COMMENTS","コメント"],
        ["COMPARTIR MANIFIESTO","SHARE MANIFESTO","マニフェストを共有"],
        ["Idioma del manifiesto","Manifesto language","マニフェストの言語"],
        ["ESCUCHAR Y SEGUIR","LISTEN & FOLLOW","聴く・フォロー"],
        ["SEGUIR Y CONECTAR","FOLLOW & CONNECT","フォローする"],
        ["Sets de la colección","Collection sets","コレクションのセット"],
        ["Colecciones","Collections","コレクション"],
        ["Audio no disponible","Audio unavailable","音声なし"],
        ["Crear historia en Instagram","Create Instagram story","Instagramストーリーズを作成"],
        ["Abrir historia en Instagram","Open Instagram story","Instagramストーリーズを開く"],
        ["Hasta 20 s se abre Instagram con el video. Para más duración usá Compartir.","Up to 20 s opens in Instagram. Use Share for longer videos.","20秒以内ならInstagramで開きます。長い動画は共有を使ってください。"],
        ["Abriendo Instagram con el video…","Opening Instagram with your video…","Instagramで動画を開いています…"],
        ["Terminá de publicar en Instagram.","Finish posting in Instagram.","Instagramで投稿を完了してください。"],
        ["No se pudo abrir Historias. El video sigue listo para compartir.","Couldn’t open Stories. Your video is still ready to share.","ストーリーズを開けませんでした。動画は共有できます。"],
        ["Si elegiste Guardar video, abrí Instagram y seleccioná el último video en Tu historia.","If you chose Save Video, open Instagram and select the latest video in Your story.","動画を保存した場合はInstagramでストーリーズを開き、最新の動画を選んでください。"],
        ["Abrir Instagram","Open Instagram","Instagramを開く"],
        ["En Instagram, elegí Tu historia y seleccioná el video guardado.","In Instagram, choose Your story and select the saved video.","Instagramでストーリーズを開き、保存した動画を選んでください。"],
        ["En Instagram, creá un reel y seleccioná el video guardado.","In Instagram, create a reel and select the saved video.","Instagramでリールを作成し、保存した動画を選んでください。"],
        ["Compartir desde el teléfono","Share from your phone","スマホから共有"],
        ["Enlace para Instagram","Instagram link","Instagramのリンク"],
        ["LOSSLESS","LOSSLESS","ロスレス"]
    ]) {
        for (const value of row) messages.set(value, row);
    }
    const key = 'ncc-language-v1';
    let selected, language = 'es';
    try { selected = localStorage.getItem(key); } catch { /* Session only */ }
    if (!languages.includes(selected)) selected = null;
    const choose = (es,en,ja) => ({es,en,ja})[language];
    const locale = () => choose('es-AR','en-US','ja-JP');
    const attributes = ['title','placeholder','aria-label','alt'];
    const controls = [
        '.main-nav .nav-link','.skin-trigger','#page-title','#sets-title','.booking-link span','.about-subtitle',
        '#tour-title','.tour-date-copy','#tracklists-section h2','.latest-sets-heading h2',
        '.latest-all-heading','.sc-stat span','.sc-group h3','.sc-group h3 a','.sc-visit','.sc-item small',
        '.sc-source','.sc-comment','.sc-follow strong','.sc-follow span','.sc-booking','.collection-copy p','.community-toggle span',
        '.skin-credit time','.quality-label','.manifesto-share span','.back-to-sets','.set-count','.nns-count-copy',
        'button:not(.skin-title,.track-name,#track-name,.dock-queue-row)', 'option', '.skip-link',
        '.dock-queue-head strong','.player-options label','.player-options span','.empty-state','.empty-tracklist','.load-status','.sr-only',
        '.archive-month','.tracklist-record-date','.tracklist-record-meta','.tracklist-search-status',
        '.destination-label','.share-action-label','.share-copy-primary span','.share-native span','.share-section-label','#share-dialog h2','#share-status','#share-status a',
        '.ig-facebook','.ig-save','.ig-open','.ig-note','.ig-tip','.ig-transfer p','.waveform-comment-more','[role="status"]','#player-mode',
        '#expanded-tracklist-empty','#install-dialog h2','#install-dialog p','#player-message',
        '.guide-label','.install-app-label','#guide-dialog h2','#guide-dialog h3','#guide-dialog p','#guide-next-label',
        '.expanded-waveform-heading time','#comment-list time','.waveform-status','#comment-status'
    ].join(',');
    const selector = controls + ',[title],[placeholder],[aria-label],[alt]';
    const exclude = '#admin-section,#edit-dialog,.set-notes,.set-tracklist,#expanded-tracklist,.comment-body,.ig-name,.skin-title,.tracklist-record-title';
    const original = new WeakMap();
    const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
    const prefixes = [
        ['Abrir reproductor ampliado: ','Open expanded player: ','拡大プレーヤーを開く：'],
        ['Reproductor ampliado: ','Expanded player: ','拡大プレーヤー：'],
        ['Abrir reproductor de ','Open player for ','プレーヤーを開く：'],
        ['Compartir en ','Share on ','共有先：'], ['Compartir ','Share ','共有：'],
        ['Comentario en: ','Comment at: ','コメントの位置：'], ['Comentario ubicado en ','Comment set at ','コメントの位置：'],
        ['Comentario de ','Comment by ','コメント：'], ['Reproducir o pausar ','Play or pause ','再生・一時停止：'],
        ['Posición en ','Position in ','再生位置：'], ['Reproducir ','Play ','再生：'], ['Pausar ','Pause ','一時停止：'],
        ['Quitar Favorito: ','Remove favorite: ','お気に入りから削除：'], ['Favorito: ','Favorite: ','お気に入り：'],
        ['Me gusta: ','Like: ','いいね：'], ['Ir a ','Go to ','移動：'],
        ['Preparando para Instagram · ','Preparing for Instagram · ','Instagram用に準備中 · '],
        ['Creando video · ','Creating video · ','動画を作成中 · '], ['Escuchando · ','Playing · ','試聴中 · '],
        ['Cargando forma de onda… ','Loading waveform… ','波形を読み込み中… '],
        ['Ver todo · ','View all · ','すべて見る · ']
    ];
    function translate(value,node) {
        const clipLabel = /^(Escuchar |Crear MP4 · |Crear video · )(\d+) s$/.exec(value);
        if (clipLabel) {
            const n = clipLabel[2];
            if (clipLabel[1] === 'Escuchar ') return choose(value,'Preview '+n+' s',n+'秒試聴');
            return clipLabel[1].includes('MP4') ? choose(value,'Create MP4 · '+n+' s','MP4を作成 · '+n+'秒')
                : choose(value,'Create video · '+n+' s','動画を作成 · '+n+'秒');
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
        if (node.matches('.set-count,.nns-count-copy') && /^sets?$/i.test(value)) return choose(value,value,'セット');
        const [month, year] = value.split(' ');
        if (months.includes(month) && /^\d{4}$/.test(year)) {
            return new Date(+year,months.indexOf(month),1).toLocaleDateString(locale(),{month:'long',year:'numeric'});
        }
        if (value.endsWith(' · Guardado en este navegador')) return translate(value.split(' · ')[0],node) +
            choose(' · Guardado en este navegador',' · Saved in this browser',' · このブラウザに保存済み');
        if (value.startsWith('Respuesta para ')) return value.replace(/^Respuesta para (.+)\.$/, choose('$&','Replying to $1.','$1 に返信中。'));
        if (value.startsWith('Comentario de ')) return value.replace(/^Comentario de (.+) en ([\d:]+)$/, choose('$&','Comment by $1 at $2','$1 のコメント（$2）'));
        const prefix = prefixes.find(([es,en]) => value.startsWith(es) || value.startsWith(en));
        if (prefix) {
            const rest = value.slice(value.startsWith(prefix[0]) ? prefix[0].length : prefix[1].length);
            if (prefix[0] === 'Ver todo · ') return choose(...prefix) + translate(rest,node);
            return choose(...prefix) + rest
                .replace('. Tocá o arrastrá para desplazarte.',choose('$&','. Tap or drag to seek.','。タップまたはドラッグして移動。'))
                .replace('. Mantené presionado y arrastrá para desplazarte.',choose('$&','. Press and drag to seek.','。長押ししてドラッグで移動。'));
        }
        return value.replace(/^Publicado como (.+) en ([\d:]+)\.$/,choose('$&','Posted as $1 at $2.','$1 として $2 に投稿しました。'))
            .replace(/^(\d+) coincidencias?/, (_,n) => choose(_,n + (n === '1' ? ' match' : ' matches'),n + '件'))
            .replace(/^(\d+ match(?:es)?) en /,'$1 in ').replace(/^(\d+件) en (\d+) sets?$/,'$2セットで$1')
            .replace(/^(\d+) (tracklists?) publicados?$/,choose('$&','$1 $2 published','公開中の曲目：$1件'))
            .replace(/^(\d+) tracks?$/,choose('$&','$&','$1曲')).replace(/\bARCHIVO$/,choose('ARCHIVO','ARCHIVE','アーカイブ'))
            .replace(/^(\d+) comentarios cerca de /,choose('$&','$1 comments near ','コメント$1件 · '))
            .replace(/^\+ (\d+) más$/,choose('$&','+ $1 more','ほか$1件'));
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
    for (const [code,name] of [['en','English'],['es','Español'],['ja','日本語']]) {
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
        select.setAttribute('aria-label',choose('Idioma','Language','言語'));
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
        if (language !== 'ja') document.querySelector('[data-manifesto-lang="' + language + '"]')?.click();
    });
    document.addEventListener('DOMContentLoaded', () => {
        if (selected && selected !== 'ja' && !new URLSearchParams(location.search).has('lang')) {
            document.querySelector('[data-manifesto-lang="' + selected + '"]')?.click();
        }
    });
    window.NCCLanguage = { apply };
})();
