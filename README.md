# TubeLive

Zapping de canales en vivo de YouTube en una TV Samsung, con el control remoto. Es un módulo de [TizenBrew](https://github.com/reisxd/TizenBrew), instalable igual que [TizenTube](https://github.com/reisxd/TizenTube).

## Control remoto

| Tecla | Qué hace |
| --- | --- |
| CH ▲ ▼ o flechas ▲ ▼ | Cambia de canal. Salta los que no están transmitiendo |
| ◀ ▶ | Cambia de lista |
| OK | Abre la guía: listas, canales, buscador |
| 0 – 9 | Va directo a un número de canal |
| Rojo | Guarda o quita de favoritos |
| Verde | Busca canales en vivo |
| Amarillo | Agrega el canal a una lista propia |
| Azul | Vuelve al canal anterior |
| Play/Pausa | Pausa; al reanudar vuelve al vivo, o sigue donde quedó si es un video grabado |
| Volver | Cierra lo que esté abierto, o pregunta si quieres salir |

En la guía, ▶ sobre un canal abre sus opciones: elegir episodio, favoritos, agregar a otra lista, reordenar o quitar.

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

## Listas incluidas

- **Chile:** Chile, Radios de Chile, Streaming de Chile, Podcasts de Chile, Regiones y Congreso, Cámaras de Chile.
- **Entretención:** Películas y TV, Documentales, Dibujos animados, Humor, Deportes y motores, Cocina.
- **Noticias:** en español y en inglés.
- **Música y ambiente:** Música 24/7, Música en español, Para relajarse.
- **Mundo:** Mascotas y animales, Naturaleza y espacio, Ciudades y trenes, Fe.

Están en [app/js/channels.js](app/js/channels.js). Cada canal es una línea con su nombre y su ID de YouTube. Se guarda el canal y no el video, porque los canales de TV abren una transmisión nueva cada día o por programa. Si un canal tiene varias señales a la vez, se elige la que tiene más espectadores, o la que calce con el texto `m`.

Los podcasts y otros canales que transmiten poco llevan `r`: si no están en vivo, se ve su último video de al menos `r` minutos, marcado como **Grabado**, y al terminar sigue el anterior. Los que no llevan `r` se saltan mientras no transmiten.

Las listas propias y los favoritos se crean desde la TV y quedan guardados en ella.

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
| `app/js/app.js` | Zapping, teclas y pantallas |
| `app/js/player.js` | Un solo reproductor de YouTube que se reutiliza en cada cambio |
| `app/js/youtube.js` | Averigua qué transmite cada canal y busca en vivos |
| `app/js/store.js` | Favoritos y listas propias |
| `service/service.js` | Proxy local en la TV: una página web no puede consultar YouTube directamente |
| `wgt/` | Lo que necesita el paquete .wgt para funcionar sin TizenBrew: manifiesto, arranque, ícono (`icon.svg` es el original de `icon.png`) y servidor de la página |
| `tools/build-wgt.ps1` | Genera `dist/TubeLive.wgt` |
| `tools/dev-server.ps1` | Reemplaza a TizenBrew para probar en el computador |

El código usa solo ES5 para funcionar en las TVs más antiguas que admite TizenBrew (Tizen 3, 2017).
