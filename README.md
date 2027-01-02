# TubeLive

Zapping de canales de YouTube en la TV, con el control remoto: el vivo si están transmitiendo, su último video si no. En una Samsung es un módulo de [TizenBrew](https://github.com/reisxd/TizenBrew), instalable igual que [TizenTube](https://github.com/reisxd/TizenTube), o una app independiente. En [Android TV](#android-tv) es un APK.

## Control remoto

| Tecla | Qué hace |
| --- | --- |
| CH ▲ ▼ | Cambia de canal, también con la barra a la vista. Si transmite, se ve el vivo; si no, su último video, ya empezado |
| Flechas | Muestran la barra del canal y la recorren. No cambian de canal |
| OK | Muestra la barra y elige lo señalado |
| Volver | Con la barra a la vista, va a la línea de tiempo y, desde ahí, la oculta. Sin ella, abre el menú y lo cierra |
| 0 – 9 | Va directo a un número de canal |
| Rojo | Guarda o quita de favoritos |
| Verde | Busca videos y canales |
| Amarillo | Agrega el canal a una lista |
| Azul | Vuelve al canal anterior |
| Play/Pausa | Pausa y sigue donde quedó. En un vivo, **Volver al vivo** alcanza el presente |
| ◀◀ ▶▶ | Retrocede o avanza 10 segundos, más rápido si se mantiene. También en vivo, si el canal lo permite |

El zapping se queda siempre en la misma lista: después del último canal, CH ▲ vuelve al primero, y desde el primero, CH ▼ va al último. Para pasar a otra se usa el [selector](#el-selector) de arriba a la izquierda, o el menú. En [Descubrir](#descubrir) y [Descubrir música](#descubrir-música), CH ▲ trae algo nuevo y CH ▼ vuelve a lo anterior.

### En Android TV

Sus controles no suelen traer CH ni teclas de colores, así que ▲ ▼ cambian de canal. ◀ ▶ u OK entran a la barra, y desde ahí las flechas la recorren y ya no cambian de canal, hasta que se cierra con Volver o se oculta sola. Buscar está en el menú, y favoritos y agregar a una lista, arriba a la izquierda cuando se ve la barra.

Para escribir, la app muestra su propio teclado, que se recorre con las flechas: el de Android TV no siempre aparece sobre una página web. **Tilde** se pulsa después de la vocal. Si hay un teclado conectado al equipo, también sirve.

## La barra del canal

A la izquierda está lo que se ve, con su línea de tiempo y los botones: menú, pausa, apagar pantalla, ver o volver al vivo, desde el inicio, siguiente, subtítulos, velocidad y calidad. Cada uno es un ícono y dice su nombre al señalarlo. En Descubrir se suma al final **Ocultar IA**.

A la derecha están las transmisiones del canal y sus últimos videos, y ahí parte la selección: ◀ ▶ los recorren y OK pone el señalado. Con ▲ se pasa a la línea de tiempo, donde ◀ ▶ mueven el video de a 10 segundos, y con ▼ a los botones.

Arriba a la izquierda, mientras la barra está a la vista, hay tres botones más: el selector, favorito y agregar a una lista. Se llega con ▲ desde la línea de tiempo, y con ▼ se vuelve a ella. Arriba a la derecha dice dónde estás: **Mis listas**, **Descubriendo**, **Descubriendo música** o, si elegiste un resultado, **Búsqueda**.

Volver lleva directo a la línea de tiempo, y otra vez Volver oculta la barra. Si la transmisión no deja moverse en el tiempo, la oculta de inmediato. La barra también se oculta sola a los pocos segundos, y siempre dice qué hacen OK y Volver en ese momento.

### El selector

Dice qué lista o qué tema se está viendo. Con OK se abre sobre el video, que sigue reproduciéndose: ▲ ▼ lo recorren y nada cambia hasta pulsar OK. Volver lo cierra.

Están **Descubrir**, **Descubrir música** y las listas que tienen canales. Al elegir una lista se entra a su primer canal. Dentro de Descubrir trae también sus temas, para [quedarse en uno](#elegir-de-qué) o [proponer otro](#proponer-un-tema).

### Agregar a una lista

Guarda el canal del video en la lista que elijas, o en una nueva. Sirve con cualquier video, también con los que salen de una búsqueda. Las que ya tienen ese canal dicen **Ya está**.

### Subtítulos

El botón **Subtítulos** abre la lista de idiomas, y el elegido queda para los demás videos. Los marcados **Del video** los escribió alguien; **Automáticos** es la transcripción de YouTube. En cualquier otro idioma YouTube los traduce, pero limita cuántas traducciones entrega: si se piden muchas seguidas, por un rato no aparecen.

En vivo YouTube no traduce: solo están en el idioma del canal, si los ofrece.

### Calidad

El botón **Calidad** dice la que se está viendo y abre la lista de las que trae el video. La elegida es un máximo y queda para los demás videos: si la conexión no alcanza, YouTube la baja por un rato. Con **Automática** decide siempre YouTube. El cambio recarga el video en el mismo punto, en alrededor de un segundo.

YouTube no deja pedir una calidad directamente: la elige según el tamaño del reproductor. La app lo achica o agranda y lo estira hasta llenar la pantalla. Por eso menos de 480p no se puede pedir. En Android TV la lista llega a 1080p.

### Apagar pantalla

Deja la pantalla en negro y el sonido sigue, para escuchar música o radio. Cualquier botón la enciende, y ese primer botón no hace nada más. La app no puede apagar el panel: en una pantalla OLED el negro equivale a apagarla, y en las demás la luz de fondo sigue encendida. Para apagarla también, las TVs Samsung traen una opción propia entre los ajustes de accesibilidad ([cómo se usa](https://www.samsung.com/uk/support/skp/faq/1067767)).

## Los vivos

Parten unos 25 segundos detrás del presente. Ese margen queda descargado de antemano, y evita que la imagen se detenga cuando la conexión se pone lenta. Si aun así se corta, el margen crece de a 10 segundos, hasta un minuto. Hay canales que no permiten retroceder su transmisión: esos se ven en el presente, sin margen.

Al salir al inicio de la TV el video se suelta, y al volver se carga de nuevo: el vivo en el presente y el video grabado en el segundo donde quedó.

## Canales que no están en vivo

Se ve su video más reciente desde un punto al azar de su primer tercio, como quien enciende la televisión con el programa empezado. **Desde el inicio** lo lleva al comienzo, y al volver al canal sigue donde quedó. Cuando termina, sigue el próximo video del canal. Si entretanto el canal empieza a transmitir, la app avisa y la barra ofrece **Ver en vivo**.

## El menú

Se abre con Volver, sobre el video, que sigue reproduciéndose. Tiene cuatro columnas. La primera son las secciones, y las otras tres cambian según cuál sea:

| Sección | Segunda columna | Tercera | Cuarta |
| --- | --- | --- | --- |
| **Buscar** | Escribir, lo último que buscaste e ideas | Lo encontrado | Más videos de ese canal |
| **Descubrir** y **Descubrir música** | De todo un poco, proponer un tema y los temas o estilos | Los canales que descubriste | Sus videos |
| **Mis listas** | Favoritos, tus listas y sus opciones | Los canales de la lista | Lo que transmite el canal y sus últimos videos |
| **Configuración** | Aspecto, cambio automático, ayuda y salir | Cómo puede quedar | Cómo se ve, o las horas |

◀ ▶ pasan de una columna a otra, y nada cambia de canal hasta pulsar OK. Abajo siempre dice qué hacen las teclas. En las tres primeras secciones, OK en la primera columna va directo: a escribir, o a descubrir. Volver cierra el menú desde cualquier columna.

El menú se abre donde estás: en el canal de la lista, o en el tema que estás descubriendo.

OK en un canal lo sintoniza. Con ▶ se llega a sus transmisiones y videos, para elegir uno, y con ▶ otra vez a la ficha del canal: sus programas (las listas de reproducción de YouTube) y las opciones de agregarlo a otra lista, reordenarlo o quitarlo. Un video elegido a mano parte desde el comienzo, o desde donde lo dejaste, y Volver, ya sin la barra, regresa a donde se eligió. Los marcados **Solo en YouTube** no se pueden ver aquí porque su dueño lo bloquea.

## Buscar

Es la primera sección del menú, y busca en todo YouTube. Mientras se escribe propone cómo seguir. También acepta un @usuario o el enlace de un canal. Los resultados aparecen en la tercera columna, en el orden de YouTube, y arriba, en **Mostrar**, se elige entre todo, videos, canales y en vivo.

OK en un resultado lo pone, y Volver, ya sin la barra, regresa a los resultados. Con ▶ se ven más videos de ese canal, y con ▶ otra vez, su ficha. Lo que buscaste queda en la segunda columna: con OK se vuelve a ver sin escribirlo de nuevo.

**Agregar canales**, dentro de cada lista, usa el mismo buscador, con canales y transmisiones en vivo: OK agrega o quita el señalado.

## Descubrir

Un zapping por canales de YouTube que no conoces. Es la segunda sección del menú: con OK parte un video, CH ▲ trae otra sorpresa y CH ▼ vuelve a la anterior (▲ ▼ en Android TV). La barra dice de qué tema es, el canal y cuántas vistas tiene.

- **Variado:** sortea entre más de 350 temas, desde carpintería japonesa hasta volcanes en vivo. Nunca vienen dos parecidos seguidos.
- **Nuevo de verdad:** no repite canales ni muestra los que ya están en tus listas, y prefiere los pequeños y medianos, con alguno popular de vez en cuando.
- **Ya empezado:** cada video parte en su primer tercio y no en la introducción. **Desde el inicio** lo lleva al comienzo.
- **Aprende solo:** si te quedas viendo o guardas el canal, vendrán más de ese estilo; si lo pasas rápido, menos. Una parte siempre es pura sorpresa. Nada de esto sale de la TV.

Para guardar el canal está **Agregar a una lista**, como siempre. Los canales en que te detienes más de 10 segundos quedan en la tercera columna del menú, según el tema que se señale. **Empezar de cero** los borra, junto con lo que aprendió.

YouTube no ofrece videos al azar: la app busca cada tema y elige entre los resultados. Casi todos los temas se buscan en español, y algunos en otros idiomas cuando basta con mirar. Los videos de menos de 4 minutos quedan fuera. Los temas están en [app/js/surprise.js](app/js/surprise.js), agrupados por estilo.

### Elegir de qué

El zapping parte **De todo un poco**. En el menú, o en el selector de arriba a la izquierda, se puede elegir un tema o estilo, como Cocina o Jazz. El selector ofrece además exactamente lo que se está viendo, marcado **Viendo**. Desde entonces el zapping trae solo de eso, hasta que se elija otra cosa. Si lo que se ve ya es de eso, sigue puesto.

### Proponer un tema

Con **Proponer un tema** escribes tú de qué quieres descubrir: trenes antiguos, historia de Chiloé, boleros de los 60. Está en las dos secciones, en el menú y en el selector. El zapping trae solo de eso, y el tema queda en **Tus temas** para otra vez, hasta doce por sección. Para borrar uno, en el menú: ▶ y **Quitar este tema**.

Si lo que escribes ya es uno de los temas de la app, se usa ese. Cuando de un tema no queda nada nuevo, la app lo dice y sigue de todo un poco. Los temas propios no se mezclan con los del sorteo.

Un tema propuesto es una búsqueda en YouTube, con sus resultados más recientes primero. En **Descubrir música** se buscan listas de reproducción que arma la gente, y el zapping sale de sus canciones: así una sola búsqueda alcanza para muchas, y casi no traen música hecha con IA.

### Descubrir música

Lo mismo, solo con música: videos oficiales y canciones solas, como las de YouTube Music, que se ven con la carátula del disco. Cada cambio trae un estilo distinto entre casi 300, desde la cueca hasta el city pop de Yakarta, y mezcla artistas muy conocidos con otros que casi nadie ha escuchado. Las canciones parten desde el comienzo, y cuando una termina sigue otra. Con **Apagar pantalla** sirve de radio.

Lleva sus propios gustos y su propia lista: ahí quedan los artistas en que te detienes más de 25 segundos.

Las canciones salen de las listas que arman los editores de YouTube Music y, para algunos estilos, de listas públicas de YouTube. Salvo en los temas que propones, no usa el buscador, así que no gasta las búsquedas que YouTube limita. Las listas están en [app/js/music.js](app/js/music.js).

### Ocultar IA

Está encendido de fábrica y vale para las dos secciones. Se cambia con el último botón de la barra, o en el menú: es la última opción de **Descubrir** y de **Descubrir música**. Si al encenderlo estás viendo algo hecho con IA, pasa a lo siguiente.

Antes de mostrar un video, la app revisa dos cosas:

- **La marca de YouTube**, «Creado con IA». YouTube la pone cuando quien sube el video [lo declara](https://support.google.com/youtube/answer/14328491?hl=es) o cuando lo detecta. La de doblaje automático no cuenta, porque no dice nada del video.
- **Lo que cuenta el propio autor** en el título, el nombre del canal, la descripción o las etiquetas: que usó IA, o un programa como Suno o Udio.

No es infalible: si nadie lo dice, no hay cómo saberlo. A lo publicado antes de junio de 2023 no se le busca la marca, porque casi no había. En una prueba, buscar en YouTube jazz relajante, blues o baladas del último año trajo más de la mitad de los videos marcados; en las listas de **Descubrir música**, 1 de 160 canciones recientes, y el filtro también la descarta.

## Mis listas

Todas las listas están juntas, las incluidas y las propias, y con todas se puede hacer lo mismo. **Administrar mis listas** las muestra en tres columnas: las listas, qué hacer con la señalada y sus canales. Desde ahí se cambian de lugar, se ocultan, se renombran y se les agregan, ordenan o quitan canales. Una lista incluida que cambiaste ofrece **Dejarla como venía**; las propias se pueden eliminar.

### Crear una lista

En **Mis listas**, **Crear una lista** pregunta de qué quieres ver canales, por ejemplo `Deportes - Tenis`, y en unos diez segundos propone canales en vivo y canales con videos. Vienen marcados los mejores; con OK se incluye o se quita cada uno, y con ▶ se ven sus videos antes de decidir.

No usa inteligencia artificial ni necesita una cuenta. Cruza varias búsquedas de YouTube, aprende qué palabras comparten los resultados y revisa cada canal: cuánto habla del tema, si sigue activo, si está en vivo y si se deja ver fuera de YouTube. Si un canal también trata otras cosas, se muestra solo lo que calza con el tema.

**Sugerir canales**, en el administrador, hace lo mismo para una lista que ya existe.

## Instalar en la TV

### 1. Instalar TizenBrew (solo la primera vez)

Sirve en TVs Samsung de 2017 en adelante. El PC y la TV tienen que estar en la misma red. Más detalle en la [guía oficial](https://github.com/reisxd/TizenBrew/blob/main/docs/README.md).

1. En la TV abre **Apps** y marca `12345`. Activa **Developer mode**, escribe la IP de tu PC en **Host PC IP** y reinicia la TV: mantén presionado el botón de encendido hasta ver el logo de Samsung.
2. En el PC descarga y abre [TizenBrew Installer](https://github.com/reisxd/TizenBrewInstaller/releases/latest). Conéctalo a la TV con la IP de la TV y pulsa **Install TizenBrew**. En TVs con Tizen 7 o más nuevo pide iniciar sesión con tu cuenta Samsung.
3. Vuelve a **Apps** → `12345`, cambia **Host PC IP** a `127.0.0.1` y reinicia la TV igual que antes. Sin este paso TizenBrew abre, pero no carga los módulos.

### 2. Agregar TubeLive

1. En la TV abre TizenBrew, entra al administrador de módulos y elige **Añadir módulo GitHub**.
2. Escribe `ipassala/TubeLive` y confirma. TubeLive aparece en la pantalla principal de TizenBrew.

Para que se abra solo al entrar a TizenBrew, elígelo como módulo de inicio automático en los ajustes de TizenBrew.

**Actualizar:** basta con subir los cambios a este repositorio. La TV puede tardar hasta 12 horas en verlos, porque la red que distribuye los archivos (jsDelivr) guarda copias. Si cambiaste algo en `service/`, reinicia además la TV.

### Alternativa: paquete .wgt, sin TizenBrew

`powershell -ExecutionPolicy Bypass -File tools\build-wgt.ps1` genera `dist\TubeLive.wgt`, una app independiente. El paquete va sin firma: [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) lo firma con tu cuenta Samsung y lo instala con **Install a file…**. TizenBrew Installer no sirve para esto en TVs anteriores a Tizen 7 (2022 o antes), porque envía el paquete sin firmar.

Para actualizar, sube el número de `version` en `package.json`, genera el paquete de nuevo e instálalo encima desde el mismo PC. Con otro certificado la TV obliga a borrar la app, incluidas las listas propias.

## Android TV

`powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1` genera `dist\TubeLive.apk`, para Android 5 o más nuevo. No hace falta Android Studio: el comienzo del script dice qué descargar y dónde dejarlo.

Para instalarlo, copia el APK a un pendrive o envíalo al equipo, y ábrelo ahí con un administrador de archivos. La primera vez Android pide permitir la instalación de apps desconocidas desde ese administrador. Si la app abre pero los videos no parten, actualiza **Android System WebView** en Google Play.

Para actualizar, sube el número de `version` en `package.json`, genera el APK de nuevo e instálalo encima. Tiene que ir con la misma firma, el archivo `tubelive.keystore` que el script crea la primera vez: con otra, Android obliga a borrar la app, incluidas las listas propias. No está en el repositorio.

La app muestra la misma página que en Samsung, así que los cambios en `app/` sirven para las dos.

## Listas incluidas

- **Chile:** Chile TV (canales nacionales, Congreso y regiones de norte a sur), Radios de Chile, Podcasts de Chile (también programas por internet), Cámaras de Chile.
- **Entretención:** Películas y TV, Documentales, Dibujos animados, Humor, Deportes y motores, Cocina.
- **Noticias:** en español y en inglés.
- **Música y ambiente:** Música (de todos los estilos), Para relajarse.
- **Mundo:** Mascotas y animales, Naturaleza y espacio, Ciudades y trenes, Fe.

Están en [app/js/channels.js](app/js/channels.js). Cada línea es un canal de YouTube, con su nombre y su ID. Se guarda el canal y no el video, porque los canales de TV abren una transmisión nueva cada día o por programa. Si un canal tiene varias señales a la vez, se ve la que tiene más espectadores, o la que calce con el texto `m`; las otras quedan en la última columna del menú.

Las listas propias, los cambios a las incluidas y los favoritos se hacen desde la TV y quedan guardados en ella.

## Aspecto

En **Configuración**, la última sección del menú, hay tres aspectos: **Original**, petróleo y menta; **Claro**, para ver con luz de día; y **Claro translúcido**, igual al anterior pero con la barra del canal semitransparente. Al señalar uno, el menú lo toma al instante y a la derecha se ve cómo queda la barra. OK lo guarda, y salir sin pulsar OK deja el que había.

**Cambio automático** tiene **Claro de día y oscuro de noche**, que cambia el aspecto solo, según la hora de la TV. Al activarlo aparecen las horas en que parte cada uno, de fábrica 7:00 y 20:00. Con el cambio activado, elegir un aspecto claro lo deja para el día, y elegir el oscuro, para la noche.

Los colores y formas están en [app/css/themes.css](app/css/themes.css) y la lista en [app/js/themes.js](app/js/themes.js).

## Límites conocidos

- **Con TizenBrew se ve menos.** YouTube decide qué deja ver según la dirección de la página. Desde `http://localhost`, la que usan las apps independientes, se ve casi todo. TizenBrew abre los módulos en `http://127.0.0.1`, donde está bloqueada la mayoría de la música oficial y buena parte de canales como Canal 13, Nickelodeon o KEXP. Ahí Descubrir música tiene que saltarse muchas canciones.
- **De algunos canales se ven los videos, pero no el vivo**, como Canal 13 y Mr. Bean, porque su dueño lo bloquea. La app pasa sola al último video. Otros, como MasterChef, no se pueden ver aquí en ningún caso; si agregas uno así, la app lo avisa.
- Usa el reproductor oficial de YouTube, así que puede mostrar publicidad. No incluye el bloqueador de TizenTube.
- Si se busca mucho en poco tiempo, YouTube deja de responder búsquedas por un rato. Por eso Descubrir pide poco, aprovecha varias veces cada búsqueda y espera si YouTube se queja. Lo demás sigue funcionando.
- Las consultas usan la API interna de YouTube, que no es pública. Si YouTube la cambia, habrá que ajustar [app/js/youtube.js](app/js/youtube.js).

## Probar en el computador

No hay que instalar ni compilar nada. En Windows, desde esta carpeta:

```powershell
powershell -ExecutionPolicy Bypass -File tools\dev-server.ps1
```

Abre <http://localhost:8123/app/index.html>. RePág y AvPág hacen de CH ▲ ▼, y Esc hace de Volver.

## Cómo está hecho

| Archivo | Función |
| --- | --- |
| `package.json` | Describe el módulo para TizenBrew y las teclas que usa |
| `app/js/app.js` | Zapping, teclas, pantallas y el teclado de Android TV |
| `app/js/player.js` | Un solo reproductor de YouTube que se reutiliza en cada cambio, los subtítulos y la calidad |
| `app/js/icons.js` | Íconos de los botones y de los menús |
| `app/js/youtube.js` | Averigua qué transmite cada canal, busca videos y canales, y reconoce lo hecho con IA |
| `app/js/discover.js` | Propone canales para una lista |
| `app/js/surprise.js` | Descubrir: los temas, los que propone el usuario, el sorteo y lo que aprende de los gustos |
| `app/js/music.js` | Descubrir música: los estilos y sus listas |
| `app/js/store.js` | Favoritos, listas propias, cambios a las incluidas, su orden, las últimas búsquedas, lo visto en Descubrir, si se oculta la IA, el idioma de los subtítulos, la calidad y el aspecto |
| `app/js/themes.js`, `app/css/themes.css` | Los aspectos y su cambio según la hora |
| `app/move.html` | Trae lo guardado desde la dirección que usaba la app hasta la 1.12.0. Se abre sola, una vez |
| `service/service.js` | Proxy local en la TV: una página web no puede consultar YouTube directamente |
| `wgt/` | Lo que necesita el paquete .wgt para funcionar sin TizenBrew: manifiesto, arranque, ícono (`icon.svg` es el original de `icon.png`) y servidor de la página |
| `android/` | La app Android: pantalla y teclas (`MainActivity.java`), y el servidor de la página junto con el proxy (`LocalServer.java`), que ahí reemplaza a `service/` y `wgt/` |
| `tools/build-wgt.ps1` | Genera `dist/TubeLive.wgt` |
| `tools/build-apk.ps1` | Genera `dist/TubeLive.apk` |
| `tools/dev-server.ps1` | Reemplaza a TizenBrew para probar en el computador |

El código usa solo ES5 para funcionar en las TVs más antiguas que admite TizenBrew (Tizen 3, 2017).
