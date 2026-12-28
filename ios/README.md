# NCC Stories para iPhone

El proyecto abre [el editor de NCC](https://ncc.ar/#sets) en una vista nativa. La app de Instagram recibe un MP4 vertical con la portada y el audio mezclados. El usuario revisa la historia en Instagram y decide si la publica.

## Configuración única

1. Abrí [Meta for Developers](https://developers.facebook.com/apps/) y registrá la plataforma iOS de NCC con el identificador de la app. El predeterminado es `ar.ncc.stories`. Copiá el **App ID** numérico. No hace falta un secreto ni una contraseña de Instagram.
2. Abrí `NCCStories.xcodeproj` con Xcode y el SDK de iOS. En el proyecto, **Build Settings → User-Defined → META_APP_ID**, asigná el App ID para Debug y Release.
3. En el target **NCCStories → Signing & Capabilities**, elegí el equipo de firma. Si cambia el identificador de la app, actualizalo también en Meta.
4. Conectá un iPhone con iOS 16 o posterior que tenga instalada la app de Instagram. Seleccioná el teléfono como destino y ejecutá **Product → Run**.

## Prueba en el teléfono

- Abrí **NCC Stories** en el iPhone. Elegí un set, **Compartir → Instagram → Story** y un tramo de 15 a 20 segundos. Escuchalo y tocá **Crear historia en Instagram**. Mantené la app visible durante la grabación.
- Si iOS pide permiso para pegar en Instagram, permitilo para transferir el MP4. Comprobá que coincidan la portada y el comienzo del audio. Cerrá el borrador para probar sin publicar.
- Verificá que al cancelar la grabación no se abra Instagram. Probá también un recorte de 30 segundos y un Reel. Ambos deben conservar su duración y usar el menú de compartir.
- Si falta Instagram o el App ID, se usa el editor web normal. Tras instalar Instagram, cerrá y volvé a abrir NCC Stories. Un App ID inválido puede provocar un rechazo de Instagram aunque la app se abra.

El clip se procesa en el dispositivo. La transferencia a Instagram reemplaza el portapapeles local durante un máximo de cinco minutos. El editor no comprueba la sesión de Instagram ni publica por su cuenta. Safari usa el menú de compartir de iOS y no tiene acceso al canal nativo.

[Documentación de Meta para compartir en Historias](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories)
