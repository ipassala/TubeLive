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
| Amarillo | Agrega el canal a un tema |
| Azul | Vuelve al canal anterior |
| Play/Pausa | Pausa y sigue donde quedó. En un vivo, **Volver al vivo** alcanza el presente |
| ◀◀ ▶▶ | Retrocede o avanza 10 segundos, más rápido si se mantiene. También en vivo, si el canal lo permite |

El zapping se queda siempre en el mismo tema: después del último canal, CH ▲ vuelve al primero, y desde el primero, CH ▼ va al último. Para pasar a otro tema se elige en el menú.

### En Android TV

Sus controles no suelen traer CH ni teclas de colores, así que ▲ ▼ cambian de canal. ◀ ▶ u OK entran a la barra, y desde ahí las flechas la recorren y ya no cambian de canal, hasta que se cierra con Volver o se oculta sola. Buscar está en el menú, y favoritos y agregar a un tema, en la barra.

Para escribir, la app muestra su propio teclado, que se recorre con las flechas: el de Android TV no siempre aparece sobre una página web. **Tilde** se pulsa después de la vocal. Si hay un teclado conectado al equipo, también sirve.

## La barra del canal

A la izquierda está lo que se ve, con su línea de tiempo y los botones: menú, pausa, ver o volver al vivo, desde el inicio, siguiente, subtítulos, velocidad, calidad, apagar pantalla, favorito y agregar a tema. Cada uno es un ícono y dice su nombre al señalarlo.

A la derecha están las transmisiones del canal y sus últimos videos, y ahí parte la selección: ◀ ▶ los recorren y OK pone el señalado. Con ▲ se pasa a la línea de tiempo, donde ◀ ▶ mueven el video de a 10 segundos, y con ▼ a los botones.

Volver lleva directo a la línea de tiempo, y otra vez Volver oculta la barra. Si la transmisión no deja moverse en el tiempo, la oculta de inmediato. La barra también se oculta sola a los pocos segundos, y siempre dice qué hacen OK y Volver en ese momento.

### Agregar a tema

Guarda el canal del video en el tema que elijas, o en uno nuevo. Sirve con cualquier video, también con los que salen de una búsqueda. Los temas que ya tienen ese canal dicen **Ya está**.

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

Se abre con Volver, sobre el video, que sigue reproduciéndose. Tiene tres columnas: **Buscar** con los temas, los canales y lo que ofrece el canal señalado. ◀ ▶ pasan de una a otra, y nada cambia de canal hasta pulsar OK.

OK en un canal lo sintoniza. Con ▶ se llega a sus transmisiones y videos, para elegir uno, y con ▶ otra vez a la ficha del canal: sus programas (las listas de reproducción de YouTube) y las opciones de agregarlo a otro tema, reordenarlo o quitarlo. Un video elegido a mano parte desde el comienzo, o desde donde lo dejaste, y Volver, ya sin la barra, regresa a donde se eligió. Los marcados **Solo en YouTube** no se pueden ver aquí porque su dueño lo bloquea.

Al final de la primera columna están las opciones y **Salir**.

## Buscar

Es la primera opción del menú, y busca en todo YouTube. Mientras se escribe propone cómo seguir, y sin nada escrito muestra lo último que buscaste. Los resultados vienen en el orden de YouTube, y arriba se elige entre **Todo**, **Videos**, **Canales** y **En vivo**. También acepta un @usuario o el enlace de un canal.

OK en un video lo pone, y Volver, ya sin la barra, regresa a los resultados. OK en un canal abre su ficha, con sus videos, sus programas y la opción de agregarlo a un tema; desde un video se llega a ella con ▶. Los videos marcados **Solo en YouTube** no se pueden ver aquí porque su dueño lo bloquea, algo común en la música.

**Agregar canales**, dentro de cada tema, usa el mismo buscador, con canales y transmisiones en vivo: OK agrega o quita el señalado.

## Temas

Todos los temas están juntos, los incluidos y los propios, y con todos se puede hacer lo mismo. **Administrar temas** los muestra en tres columnas: los temas, qué hacer con el señalado y sus canales. Desde ahí se cambian de lugar, se ocultan, se renombran y se les agregan, ordenan o quitan canales. Un tema incluido que cambiaste ofrece **Dejarlo como venía**; los propios se pueden eliminar.

### Crear un tema

En el menú, **Crear tema** pregunta de qué quieres ver canales, por ejemplo `Deportes - Tenis`, y en unos diez segundos propone canales en vivo y canales con videos. Vienen marcados los mejores; con OK se incluye o se quita cada uno, y con ▶ se ven sus videos antes de decidir.

No usa inteligencia artificial ni necesita una cuenta. Cruza varias búsquedas de YouTube, aprende qué palabras comparten los resultados y revisa cada canal: cuánto habla del tema, si sigue activo, si está en vivo y si se deja ver fuera de YouTube. Si un canal también trata otras cosas, se muestra solo lo que calza con el tema.

**Sugerir canales**, en el administrador, hace lo mismo para un tema que ya existe.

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

Para actualizar, sube el número de `version` en `package.json`, genera el paquete de nuevo e instálalo encima desde el mismo PC. Con otro certificado la TV obliga a borrar la app, incluidos los temas propios.

## Android TV

`powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1` genera `dist\TubeLive.apk`, para Android 5 o más nuevo. No hace falta Android Studio: el comienzo del script dice qué descargar y dónde dejarlo.

Para instalarlo, copia el APK a un pendrive o envíalo al equipo, y ábrelo ahí con un administrador de archivos. La primera vez Android pide permitir la instalación de apps desconocidas desde ese administrador. Si la app abre pero los videos no parten, actualiza **Android System WebView** en Google Play.

Para actualizar, sube el número de `version` en `package.json`, genera el APK de nuevo e instálalo encima. Tiene que ir con la misma firma, el archivo `tubelive.keystore` que el script crea la primera vez: con otra, Android obliga a borrar la app, incluidos los temas propios. No está en el repositorio.

La app muestra la misma página que en Samsung, así que los cambios en `app/` sirven para las dos.

## Temas incluidos

- **Chile:** Chile TV (canales nacionales, Congreso y regiones de norte a sur), Radios de Chile, Podcasts de Chile (también programas por internet), Cámaras de Chile.
- **Entretención:** Películas y TV, Documentales, Dibujos animados, Humor, Deportes y motores, Cocina.
- **Noticias:** en español y en inglés.
- **Música y ambiente:** Música (de todos los estilos), Para relajarse.
- **Mundo:** Mascotas y animales, Naturaleza y espacio, Ciudades y trenes, Fe.

Están en [app/js/channels.js](app/js/channels.js). Cada línea es un canal de YouTube, con su nombre y su ID. Se guarda el canal y no el video, porque los canales de TV abren una transmisión nueva cada día o por programa. Si un canal tiene varias señales a la vez, se ve la que tiene más espectadores, o la que calce con el texto `m`; las otras quedan en la tercera columna del menú.

Los temas propios, los cambios a los incluidos y los favoritos se hacen desde la TV y quedan guardados en ella.

## Aspecto

**Configuración** está al final de la primera columna del menú: subiendo (▲) desde **Buscar** se llega antes. Hay tres aspectos: **Original**, petróleo y menta; **Claro**, para ver con luz de día; y **Claro translúcido**, igual al anterior pero con la barra del canal semitransparente. ◀ ▶ los muestran al instante, OK guarda el elegido y Volver deja el que había.

Más abajo (▼) está **Claro de día y oscuro de noche**, que cambia el aspecto solo, según la hora de la TV. Al activarlo aparecen las horas en que parte cada uno, de fábrica 7:00 y 20:00. Con el cambio activado, elegir un aspecto claro lo deja para el día, y elegir el oscuro, para la noche.

Los colores y formas están en [app/css/themes.css](app/css/themes.css) y la lista en [app/js/themes.js](app/js/themes.js).

## Límites conocidos

- **Canal 13 no está.** Su dueño bloquea la reproducción fuera de YouTube en todas sus señales (13, 13C, 13 Pop y 13 Rec). T13, su canal de noticias, sí funciona. Si agregas un canal con ese bloqueo, la app lo avisa.
- Usa el reproductor oficial de YouTube, así que puede mostrar publicidad. No incluye el bloqueador de TizenTube.
- Las consultas usan la API interna de YouTube, que no es pública. Si YouTube la cambia, habrá que ajustar [app/js/youtube.js](app/js/youtube.js).

## Probar en el computador

No hay que instalar ni compilar nada. En Windows, desde esta carpeta:

```powershell
powershell -ExecutionPolicy Bypass -File tools\dev-server.ps1
```

Abre <http://127.0.0.1:8123/app/index.html>. RePág y AvPág hacen de CH ▲ ▼, y Esc hace de Volver.

## Cómo está hecho

| Archivo | Función |
| --- | --- |
| `package.json` | Describe el módulo para TizenBrew y las teclas que usa |
| `app/js/app.js` | Zapping, teclas, pantallas y el teclado de Android TV |
| `app/js/player.js` | Un solo reproductor de YouTube que se reutiliza en cada cambio, los subtítulos y la calidad |
| `app/js/icons.js` | Íconos de los botones y de los menús |
| `app/js/youtube.js` | Averigua qué transmite cada canal y busca videos y canales |
| `app/js/discover.js` | Propone canales para un tema |
| `app/js/store.js` | Favoritos, temas propios, cambios a los incluidos, su orden, las últimas búsquedas, el idioma de los subtítulos, la calidad y el aspecto |
| `app/js/themes.js`, `app/css/themes.css` | Los aspectos y su cambio según la hora |
| `service/service.js` | Proxy local en la TV: una página web no puede consultar YouTube directamente |
| `wgt/` | Lo que necesita el paquete .wgt para funcionar sin TizenBrew: manifiesto, arranque, ícono (`icon.svg` es el original de `icon.png`) y servidor de la página |
| `android/` | La app Android: pantalla y teclas (`MainActivity.java`), y el servidor de la página junto con el proxy (`LocalServer.java`), que ahí reemplaza a `service/` y `wgt/` |
| `tools/build-wgt.ps1` | Genera `dist/TubeLive.wgt` |
| `tools/build-apk.ps1` | Genera `dist/TubeLive.apk` |
| `tools/dev-server.ps1` | Reemplaza a TizenBrew para probar en el computador |

El código usa solo ES5 para funcionar en las TVs más antiguas que admite TizenBrew (Tizen 3, 2017).
