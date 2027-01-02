(function () {
    'use strict';

    var TL = window.TL;
    if (TL.moving) return; // se fue a buscar lo guardado en la dirección antigua (ver store.js)
    var store = TL.store;
    var yt = TL.yt;
    var player = TL.player;

    var KEY = {
        LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27,
        CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34,
        CH_LIST: 10073, PREV_CH: 10190, GUIDE: 458, INFO: 457,
        RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
        PLAY_PAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, REWIND: 412, FORWARD: 417, CAPTION: 10221, SPACE: 32,
        IME_DONE: 65376, IME_CANCEL: 65385
    };

    // Puente con la app Android (android/), que le pasa las teclas a TL.press. En Samsung no existe.
    var DROID = window.TubeLiveAndroid || null;
    // Los controles de Android TV no suelen traer CH: ahí ▲ ▼ cambian de canal, salvo al recorrer la barra.
    var NO_CH = !!DROID;

    var MINUTE = 60 * 1000;
    var DAY = 24 * 60 * MINUTE;
    var USABLE = DAY / 2;           // hasta aquí, lo que se sabía de un canal sirve para empezar mientras se confirma
    var FRESH = 10 * MINUTE;        // hasta aquí se confía en el video guardado sin volver a preguntar
    var BURST = 260;                // ms de espera cuando se pulsan varios cambios seguidos
    var OSD_TIME = 4500;
    var CONTROLS_TIME = 8000;
    var BROWSE_TIME = 15000;        // recorriendo los videos de la barra: hay que alcanzar a leerlos
    var RETRY_OFFLINE = 45 * 1000;

    var S = {
        mode: 'watch',              // watch | controls | picker | guide | channel | search | proposal | manager | menu | prompt | help | dark
        listId: 'chile', i: 0,      // posición en la lista
        cur: null,                  // canal sintonizado
        item: null,                 // si salió de Descubrir, la sorpresa: {entry, v, from, clean, home}
        prev: null,                 // canal anterior {listId, i, entry, item}
        token: 0,                   // identifica el último cambio de canal
        videoId: '',                // video pedido al reproductor; vacío mientras se cambia de canal
        rec: null,                  // video grabado que se está viendo, si no es una transmisión
        auto: false,                // ese video lo puso el zapping, porque el canal no transmite
        known: false,               // al ponerlo ya se sabía que el canal estaba en vivo
        want: null,                 // video que el usuario eligió a mano
        queue: [],                  // los que siguen a ese en la lista de donde salió
        started: '',                // último video que efectivamente empezó a verse
        byChannel: false,           // la señal la eligió YouTube, sin pasar por el servicio local
        rate: 1,
        tries: 0,
        paused: false
    };

    function $(id) { return document.getElementById(id); }

    function show(id, visible) { $(id).classList.toggle('hidden', !visible); }
    function esc(s) {
        return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

    // ------------------------------------------------------------- dibujo

    /*
     * Lo lento en una TV no es calcular qué mostrar, sino que mida y pinte la página de nuevo. Por eso se
     * toca solo lo que cambió: al mover el cursor, dos filas. Lo que haya dentro de un elemento se escribe
     * siempre con fill() o con sync(), que recuerdan lo que pusieron.
     */
    function fill(el, html) {
        if (el.drawn === html) return;
        el.drawn = html;
        el.innerHTML = html;
        dress(el);
    }
    function put(id, html) { fill($(id), html); }

    // items: el HTML de cada hijo, un elemento por texto. Los que ya estaban se quedan como están.
    function sync(box, items) {
        var was = box.items || [], spare = {}, missing = [], made, nodes, i = 0;
        box.nodes = box.nodes || [];
        while (i < items.length && items[i] === was[i]) i++;
        if (i === items.length && i === was.length) return;
        was.forEach(function (html, k) { (spare[html] = spare[html] || []).push(box.nodes[k]); });
        nodes = items.map(function (html) {
            var node = spare[html] && spare[html].shift();
            if (!node) missing.push(html);
            return node;
        });
        if (missing.length === items.length) {
            box.innerHTML = missing.join('');
            dress(box);
            nodes = [].slice.call(box.children);
        } else {
            Object.keys(spare).forEach(function (html) { spare[html].forEach(function (node) { box.removeChild(node); }); });
            if (missing.length) {
                made = document.createElement('div');
                made.innerHTML = missing.join('');
                dress(made);
                made = [].slice.call(made.children);
            }
            nodes = nodes.map(function (node) { return node || made.shift(); });
            nodes.forEach(function (node, k) { if (box.children[k] !== node) box.insertBefore(node, box.children[k] || null); });
        }
        box.items = items;
        box.nodes = nodes;
        box.spots = null;
    }
    // Deja marcado con la clase how solo al hijo at.
    function mark(box, at, how) {
        var node = (how && box.nodes[at]) || null;
        if (box.marked === node && box.how === how) return;
        if (box.marked) box.marked.classList.remove(box.how);
        if (node) node.classList.add(how);
        box.marked = node;
        box.how = how;
    }

    // Una columna: sus filas, cuál está señalada y cómo ('sel' o 'open'). Sin ninguna, deja a la vista anchor.
    function paint(view, items, at, how, anchor) {
        var box = view.querySelector('.scroll');
        sync(box, items);
        point(view, how ? at : -1, how, anchor);
    }
    function point(view, at, how, anchor) {
        var box = view.querySelector('.scroll');
        mark(box, at, how);
        center(view, box, at >= 0 ? at : anchor);
    }
    // Mantiene visible la fila señalada dentro de su columna. Medir es lo caro: se hace una vez por contenido.
    var sized = 0;
    window.addEventListener('resize', function () { sized++; });
    function center(view, box, at) {
        var spot, y = 0, room, how;
        if (at >= 0 && box.nodes[at]) {
            if (!box.spots || box.sized !== sized) {
                room = view.clientHeight;
                box.room = room;
                box.most = Math.max(0, box.scrollHeight - room);
                box.spots = box.nodes.map(function (node) { return { top: node.offsetTop, tall: node.offsetHeight }; });
                box.sized = sized;
            }
            spot = box.spots[at];
            y = Math.round(clamp(spot.top - (box.room - spot.tall) / 2, 0, box.most));
        }
        how = y ? 'translateY(' + -y + 'px)' : 'none';
        if (box.shift === how) return;
        box.shift = how;
        box.style.transform = how;
    }

    // ---------------------------------------------------------------- listas

    function listById(id) {
        var all = store.allLists();
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
    }
    function currentList() { return listById(S.listId) || firstList(); }
    function firstList() {
        return store.lists().filter(function (l) { return !l.fixed && l.channels.length; })[0] || listById(TL.PRESETS[0].id);
    }

    // ------------------------------------------- qué transmite cada canal

    var cache = store.loadCache();  // channelId -> {ts, name, avatar, lives, past}
    var blocked = store.loadBlocked(); // videos que su dueño no deja ver fuera de YouTube
    var allowed = {};               // y los que ya se comprobó que sí
    var waiting = {};               // channelId -> callbacks de la consulta en curso
    var queue = [];
    var running = 0;
    var saveTimer = null;
    var touched = 0;                // última vez que se usó el control

    function age(channelId) { return cache[channelId] ? Date.now() - cache[channelId].ts : Infinity; }
    function liveOf(entry) {
        var c = cache[entry.c];
        return c ? yt.pick(c.lives, entry, blocked) : null;
    }
    function livesOf(entry) {
        return ((cache[entry.c] || {}).lives || []).filter(function (l) { return !blocked[l.id]; });
    }
    // unknown | live | videos: si no está transmitiendo, se ve su último video.
    function status(entry) {
        if (!cache[entry.c] || age(entry.c) > 3 * FRESH) return 'unknown';
        return liveOf(entry) ? 'live' : 'videos';
    }

    var uploads = {};               // channelId -> {ts, until, failed, list} con los videos que subió
    var asking = {};                // channelId -> callbacks de la consulta en curso
    var done = {};                  // videos vistos hasta el final
    var resume = {};                // videoId -> segundo donde quedó
    var drift = {};                 // lo mismo, para los que puso el zapping sin que nadie los eligiera

    // Los de la última vez sirven para empezar a ver altiro; al usarlos se vuelven a pedir.
    Object.keys(cache).forEach(function (id) {
        var up = cache[id].up;
        if (up) uploads[id] = { ts: up.ts, until: 0, failed: false, list: up.list };
    });

    // Videos y transmisiones pasadas, del más nuevo al más antiguo. null si todavía se consultan.
    // Ordenarlos toma tiempo y se piden en cada tecla: se recuerdan mientras no lleguen otros.
    var NONE = [], sorted = {};     // channelId -> {past, ups, all, fits}
    function sortedVideos(channelId) {
        if (!uploads[channelId] || (!cache[channelId] && waiting[channelId])) return null;
        var past = (cache[channelId] || {}).past || NONE, ups = uploads[channelId].list, was = sorted[channelId], seen = {};
        if (was && was.past === past && was.ups === ups) return was;
        return (sorted[channelId] = {
            past: past, ups: ups, fits: {},
            all: past.concat(ups).filter(function (v) {
                if (seen[v.id]) return false;
                return (seen[v.id] = true);
            }).map(function (v, i) { return { v: v, i: i }; }).sort(function (a, b) {
                return a.v.age - b.v.age || a.i - b.i;
            }).map(function (x) { return x.v; })
        });
    }
    function allVideos(channelId) { return (sortedVideos(channelId) || {}).all || null; }
    // En una lista, un canal que también trata otras cosas muestra solo lo que calza.
    function videosOf(entry) {
        var known = sortedVideos(entry.c), fit;
        if (!known || !entry.only) return known && known.all;
        fit = known.fits[entry.only] = known.fits[entry.only] || known.all.filter(function (v) { return yt.about(v.title, entry); });
        return fit.length ? fit : known.all;
    }
    // Todo lo que se puede elegir de un canal: primero lo que transmite y luego sus videos.
    // Sin los que YouTube no deja ver aquí; la ficha del canal sí los muestra, marcados.
    function offerOf(entry) {
        var videos = videosOf(entry);
        if (videos) videos = videos.filter(function (v) { return !blocked[v.id]; });
        var lives = livesOf(entry).map(function (l) { return { id: l.id, title: l.title, viewers: l.viewers, live: true }; });
        return videos ? lives.concat(videos) : lives.length ? lives : null;
    }
    function loadVideos(entry, cb) {
        var id = entry.c, u = uploads[id];
        if (u && Date.now() < u.until) return cb();
        if (asking[id]) return asking[id].push(cb);
        asking[id] = [cb];
        yt.videos(id, function (err, list) {
            uploads[id] = {
                ts: err ? (u || {}).ts || 0 : Date.now(), until: Date.now() + (err ? MINUTE : 60 * MINUTE),
                failed: !!err, list: list || (u ? u.list : [])
            };
            saveSoon();
            var cbs = asking[id];
            delete asking[id];
            cbs.forEach(function (f) { f(); });
        });
    }
    function refresh(channelId, urgent, cb) {
        if (waiting[channelId]) {
            if (cb) waiting[channelId].push(cb);
            if (urgent) { // adelantarlo si todavía estaba en la fila
                var at = queue.indexOf(channelId);
                if (at >= 0) { queue.splice(at, 1); queue.unshift(channelId); }
            }
        } else {
            waiting[channelId] = cb ? [cb] : [];
            if (urgent) queue.unshift(channelId); else queue.push(channelId);
        }
        pump(urgent);
    }

    function pump(urgent) {
        // Lo que el usuario está esperando no hace fila detrás de las consultas de fondo.
        while (queue.length && running < (urgent ? 4 : 2)) {
            urgent = false;
            ask(queue.shift());
        }
    }

    function ask(channelId) {
        running++;
        yt.channel(channelId, function (err, info) {
            running--;
            if (!err) remember(channelId, info);
            var cbs = waiting[channelId] || [];
            delete waiting[channelId];
            cbs.forEach(function (f) { f(err); });
            pump();
            guideSoon();
        });
    }
    function remember(channelId, info) {
        cache[channelId] = {
            ts: Date.now(), name: info.name, avatar: info.avatar,
            lives: info.lives.slice(0, 30), past: info.past.slice(0, 30)
        };
        saveSoon();
    }
    // Guardar detiene la página un instante: espera a que no se esté usando el control.
    function saveSoon() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { if (Date.now() - touched < 2500) saveSoon(); else saveNow(); }, 3000);
    }
    function saveNow() {
        var keep = {};
        clearTimeout(saveTimer);
        saveTimer = null;
        Object.keys(cache).forEach(function (id) {
            var c = cache[id], u = uploads[id];
            if (age(id) > 3 * DAY) return;
            keep[id] = {
                ts: c.ts, name: c.name, avatar: c.avatar, lives: c.lives, past: c.past.slice(0, 15),
                up: u && u.ts ? { ts: u.ts, list: u.list.slice(0, 15) } : undefined
            };
        });
        store.saveCache(keep);
    }

    // Deja listos los canales de la lista para que el cambio sea inmediato. En las listas largas, solo
    // los 25 más cercanos: se van sumando otros a medida que se avanza.
    function warmList(list, from) {
        if (list.wild) return list.source.prepare();
        var n = list.channels.length;
        for (var d = 0; d < Math.min(n, 25); d++) {
            var step = d % 2 ? (d + 1) / 2 : -d / 2; // del canal actual hacia afuera
            var entry = list.channels[(((from + step) % n) + n) % n];
            if (age(entry.c) > FRESH * 0.8) refresh(entry.c, false);
        }
    }

    // Lo mismo al recorrer el menú: espera a que se detenga, para no consultar las listas que solo pasan.
    var warmTimer = null;
    function warmSoon(list, from) {
        clearTimeout(warmTimer);
        warmTimer = setTimeout(function () { warmList(list, from); }, 250);
    }

    // Imagen de lo que se verá al sintonizar el canal.
    function preview(entry) {
        var live = liveOf(entry);
        if (live) return yt.thumb(live.id);
        var videos = status(entry) === 'videos' && offerOf(entry);
        return videos && videos.length ? yt.still(videos[0].id) : '';
    }
    // Deja listos los próximos canales del zapping, de a uno y del más cercano al más lejano.
    function preloadNear() {
        var token = S.token, steps = [1, -1, 2, -2, 3, -3, 4, 5, 6];
        function next() {
            var step = steps.shift(), spot = step && token === S.token && !document.hidden && neighbor(step);
            if (spot) preload(spot.list.channels[spot.i], Math.abs(step) < 3, next);
        }
        setTimeout(next, 400); // que no compita con el comienzo del video
    }
    // sure: deja comprobado que su último video se pueda ver aquí, y su imagen descargada.
    function preload(entry, sure, then) {
        function image() {
            var url = sure && preview(entry);
            if (url) new Image().src = url;
            then();
        }
        function videos() {
            var live = status(entry) === 'live' && liveOf(entry);
            // Sabiendo cuándo empezó, el vivo parte directo en su lugar (ver player.js).
            if (live && !player.knows(live.id)) return yt.began(live.id, function (began) {
                if (began) player.hint(live.id, began);
                image();
            });
            if (status(entry) !== 'videos') return image();
            loadVideos(entry, function () {
                (function next(left) {
                    var v = (offerOf(entry) || []).filter(function (x) { return !x.live; })[0];
                    if (!v || allowed[v.id] || !left) return image();
                    yt.embeddable(v.id, function (ok) { note(v.id, ok); next(left - 1); });
                })(sure ? 8 : 0);
            });
        }
        if (age(entry.c) > FRESH * 0.8) refresh(entry.c, false, videos); else videos();
    }
    // Si no se pudo averiguar se da por bueno: al ponerlo se sabrá.
    function note(videoId, ok, why) {
        if (ok !== false) { allowed[videoId] = true; return; }
        blocked[videoId] = true;
        // Una cámara apagada puede volver, y los errores 2 y 5 son del reproductor.
        if (why !== 'LIVE_STREAM_OFFLINE' && !(why < 100)) store.saveBlocked(videoId);
    }

    // ---------------------------------------------------------- sintonizar

    var loadTimer = null, retryTimer = null, posterTimer = null, lastZap = 0;
    var comeBack = null;            // pantalla a la que vuelve "Volver" si el video se eligió desde ella

    // chosen: video elegido a mano, en vivo o grabado. queue: los que siguen después. item: si es de Descubrir.
    function tune(entry, listId, i, chosen, queue, item) {
        comeBack = null;
        stopWaiting();
        judge();
        // Solo si alcanzó a partir: antes, la posición sigue siendo la del canal anterior.
        if (S.rec && S.started === S.rec.id && !done[S.rec.id]) {
            (S.auto && !resume[S.rec.id] ? drift : resume)[S.rec.id] = player.position();
        }
        if (S.mode === 'controls') setMode('watch');
        X.on = 'videos';
        if (S.cur && !store.same(S.cur, entry)) S.prev = { entry: S.cur, listId: S.listId, i: S.i, item: S.item };
        if (listId || (item && W.on !== item.home)) leaveSurprises();
        if (item) W.on = item.home;
        S.item = item || (!listId && S.item && store.same(S.item.entry, entry) ? S.item : null);
        S.cur = entry;
        if (listId) {
            S.listId = listId;
            S.i = i;
            store.setLast(listId, i);
        }
        S.token++;
        S.tries = 0;
        S.paused = false;
        S.videoId = '';
        S.rec = null;
        S.auto = false;
        S.want = chosen || null;
        S.queue = queue || [];
        S.byChannel = false;
        setRate(1);
        TL.zapStart = Date.now();

        clearTimeout(retryTimer);
        clearTimeout(loadTimer);
        hideNotice();
        showPoster(S.want ? yt.still(S.want.id) : preview(entry));
        showOsd(false); // queda visible hasta saber qué transmite el canal

        // Un cambio suelto parte altiro; una ráfaga espera a que el usuario se detenga.
        var now = Date.now();
        var delay = now - lastZap < 600 ? BURST : 0;
        lastZap = now;
        var token = S.token;
        loadTimer = setTimeout(function () { start(token); }, delay);
    }

    function start(token) {
        if (token !== S.token) return;
        var entry = S.cur;
        if (S.want) {
            if (S.want.live) playLive(S.want); else playVideo(S.want, surprising() ? resume[S.want.id] || drift[S.want.id] || S.item.from : undefined);
        } else if (age(entry.c) < FRESH) {
            playCurrent(token);
        } else {
            // Si hace unas horas no transmitía, parte su último video sin esperar a que se confirme.
            var ahead = age(entry.c) < USABLE && !liveOf(entry) && handy(entry), asked = Date.now();
            if (ahead) playLatest(token);
            else if (!liveOf(entry)) loadVideos(entry, function () { }); // a la par, por si no transmite
            refresh(entry.c, true, function (err) {
                if (token !== S.token) return;
                if (ahead) {
                    if (err || !liveOf(entry)) return;
                    if (Date.now() - asked < 3000) return playLive(liveOf(entry));
                    return tellLive();
                }
                if (!err || (liveOf(entry) && age(entry.c) < 3 * FRESH)) return playCurrent(token);
                // Sin servicio local: que elija YouTube.
                S.byChannel = true;
                showOsd(true);
                player.loadChannel(entry.c);
            });
        }
        if (!W.on) warmList(currentList(), S.i);
    }

    // Lo que el canal transmite o, si no transmite, su último video.
    function playCurrent(token) {
        var live = liveOf(S.cur);
        if (live) playLive(live); else playLatest(token);
    }

    function playLive(live) {
        S.rec = null;
        S.auto = false;
        S.videoId = live.id;
        setRate(1);
        player.load(live.id);
        showOsd(true);
        doubt();
    }

    // from: segundo desde donde parte, si lo puso el zapping. Uno elegido a mano sigue donde quedó.
    function playVideo(v, from) {
        S.rec = v;
        S.auto = from !== undefined;
        S.known = !!liveOf(S.cur);
        S.videoId = v.id;
        delete done[v.id];
        player.loadRecorded(v.id, S.auto ? from : resume[v.id]);
        showOsd(true);
        doubt();
    }

    // El reproductor deja algunos videos bloqueados en negro, sin avisar: si uno demora, se averigua aparte.
    var doubtTimer = null;
    function doubt() {
        var id = S.videoId, token = S.token;
        function waitingFor() { return token === S.token && S.videoId === id && S.started !== id; }
        clearTimeout(doubtTimer);
        doubtTimer = setTimeout(function () {
            if (!waitingFor() || allowed[id]) return;
            yt.embeddable(id, function (ok, why) {
                if (ok === false && waitingFor()) return unplayable(why);
                note(id, ok, why);
            });
        }, 2500);
    }
    // Lo que se puso no se puede ver: pasa a lo que siga. why: el motivo, si se sabe.
    function unplayable(why) {
        var token = S.token;
        clearTimeout(doubtTimer);
        note(S.videoId, false, why);
        if (surprising()) return skipSurprise();
        if (S.want) toast('Ese video no permite verse fuera de YouTube');
        S.tries++;
        if (S.auto || S.tries > 3) return playLatest(token);
        if (S.rec) return playNextChosen(function () { playCurrent(token); });
        // Si una señal del canal está bloqueada, las otras suelen estarlo: se comprueban todas juntas.
        checkLives(S.cur, function () {
            if (token === S.token) playNextChosen(function () { playCurrent(token); });
        });
    }
    function checkLives(entry, then) {
        var unsure = livesOf(entry).filter(function (l) { return !allowed[l.id]; }).slice(0, 6), left = unsure.length;
        if (!left) return then();
        unsure.forEach(function (l) {
            yt.embeddable(l.id, function (ok, why) {
                note(l.id, ok, why);
                if (!--left) then();
            });
        });
    }

    // Como en la televisión, el video ya está empezado: parte en algún punto de su primer tercio.
    // Al volver al canal sigue desde donde se dejó.
    function playLatest(token) {
        var entry = S.cur;
        S.videoId = '';
        S.rec = null;
        S.want = null;
        S.queue = [];
        // No se comprueba antes si se deja ver: el reproductor lo dice más rápido, y se pasa al siguiente.
        function go() {
            if (token !== S.token) return;
            var videos = (offerOf(entry) || []).filter(function (v) { return !v.live; }), v = videos[0];
            if (!v || S.tries > 15) return nothingToSee();
            S.queue = videos.slice(1);
            playVideo(v, resume[v.id] || drift[v.id] || Math.floor(Math.random() * v.minutes * 60 / 3));
        }
        if (handy(entry)) go(); else loadVideos(entry, go);
    }
    // Hay videos del canal a mano, aunque la lista tenga unas horas.
    function handy(entry) {
        var u = uploads[entry.c];
        return !!u && !!u.list.length && Date.now() - u.ts < USABLE;
    }
    function nothingToSee() {
        player.stop();
        hidePoster();
        showNotice(S.cur.n + ' no tiene nada para ver ahora', (uploads[S.cur.c] || {}).failed
            ? 'YouTube no respondió. Volveré a intentarlo en un momento.'
            : 'No está transmitiendo y sus videos no se pueden ver fuera de YouTube.');
        showOsd(false);
        retryLater(RETRY_OFFLINE);
    }
    // cb(video): el primero de la lista que se pueda ver fuera de YouTube, o null.
    function firstPlayable(list, cb, left) {
        var v = list.filter(function (e) { return !blocked[e.id]; })[0];
        if (left === undefined) left = 15;
        if (!v || !left) return cb(null);
        if (allowed[v.id]) return cb(v);
        yt.embeddable(v.id, function (ok) {
            note(v.id, ok);
            if (ok !== false) return cb(v);
            firstPlayable(list, cb, left - 1);
        });
    }

    // Sigue con el próximo video de la lista donde el usuario eligió este.
    function playNextChosen(otherwise) {
        var token = S.token;
        firstPlayable(S.queue, function (next) {
            if (token !== S.token) return;
            if (!next) { S.want = null; return otherwise(); }
            S.queue = S.queue.slice(S.queue.indexOf(next) + 1);
            S.want = next;
            playVideo(next);
        });
    }

    // Sin servicio local y sin señal: no hay cómo saber qué ofrecer.
    function noSignal() {
        S.videoId = '';
        S.rec = null;
        player.stop();
        hidePoster();
        showNotice('No pude encontrar la señal de ' + S.cur.n, 'TubeLive no logró consultar YouTube. Si sigue así, cierra la app por completo y vuelve a abrirla.');
        showOsd(false);
        retryLater(RETRY_OFFLINE / 3);
    }

    // Vuelve a preguntar por el canal hasta que haya algo que ver.
    function retryLater(ms) {
        var token = S.token;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(function () {
            if (token !== S.token || S.videoId) return;
            refresh(S.cur.c, true, function (err) {
                if (token !== S.token || S.videoId) return;
                if (err) return retryLater(ms);
                S.byChannel = false;
                playCurrent(token);
            });
        }, ms);
    }
    // Los canales chilenos abren una transmisión nueva por programa: si la actual terminó, pasar a la
    // siguiente. Si se está viendo un video y el canal empieza a transmitir, solo avisa.
    function followChannel() {
        if (!S.cur || !S.videoId || S.paused || document.hidden) return;
        var t = player.times();
        if (!S.rec && t && !t.head) return; // la está viendo atrasada
        var token = S.token, watching = S.videoId;
        refresh(S.cur.c, false, function (err) {
            if (err || token !== S.token || S.videoId !== watching) return;
            var live = liveOf(S.cur);
            if (S.rec) {
                if (live && !S.known) tellLive();
                S.known = !!live;
                return;
            }
            var still = cache[S.cur.c].lives.some(function (l) { return l.id === watching; });
            if (!still && live) playLive(live);
        });
    }
    function tellLive() {
        S.known = true;
        toast(S.cur.n + ' está transmitiendo. En la barra, elige Ver en vivo');
    }

    // Se está viendo un canal de la lista, y no algo que salió de una búsqueda o de Descubrir.
    function inList() {
        var here = currentList().channels[S.i];
        return !W.on && !!here && !!S.cur && store.same(here, S.cur);
    }
    // El canal que está a steps del actual, siempre dentro de la lista: después del último viene el primero.
    function neighbor(steps) {
        var list = currentList(), n = list.channels.length;
        return n ? { list: list, i: (((S.i + steps) % n) + n) % n } : null;
    }
    function zap(delta) {
        if (W.on) return zapSurprise(delta);
        var spot = neighbor(delta), list = currentList(), entry = spot && list.channels[spot.i];
        if (!entry) return toast(list.name + ' no tiene canales. Abre el menú con Volver y elige otra lista.');
        if (list.channels.length === 1 && !S.want && store.same(entry, S.cur)) return toast('Es el único canal de ' + list.name);
        tune(entry, list.id, spot.i);
    }
    function backToPrevious() {
        if (!S.prev) return toast('Todavía no hay un canal anterior');
        var home = S.prev.item && S.prev.item.home, at = home ? home.trail.indexOf(S.prev.item) : -1;
        if (at >= 0) showSurprise(at, home); else tune(S.prev.entry, S.prev.listId, S.prev.i);
    }

    // --------------------------------------------------------- descubrir

    /*
     * Zapping por canales que el usuario no conoce. Cuál viene lo decide source (surprise.js y music.js). Aquí está
     * lo que ya salió, para poder volver atrás: CH ▼ retrocede, y CH ▲ avanza y, al llegar al final, trae otra.
     *
     * Es una de las secciones del menú (ver SECTIONS). doing: cómo se dice que se está en ella. topics: cómo se llaman sus
     * temas. hint: qué se le puede proponer. trail: lo que salió, y at, cuál de ellos se ve. likes: quien se queda más que
     * esto, se detuvo a mirar.
     */
    function section(home) {
        home.wild = true;
        home.trail = [];
        home.at = -1;
        home.run = function () { startSurprises(home); };
        home.options = function () { return topicOptions(home); };
        return home;
    }
    var WILDS = [
        section({
            id: 'descubrir', name: 'Descubrir', doing: 'Descubriendo', icon: 'compass', topics: 'Temas', inside: 'temas', source: TL.surprises.canales, likes: 10 * 1000,
            hint: 'Por ejemplo: trenes antiguos, cocina coreana o historia de Chiloé.',
            about: 'Un zapping por canales de YouTube que no conoces. Cada cambio trae un tema distinto, y va aprendiendo de lo que te quedas viendo.<br><br>Aquí quedarán los canales en que te detengas.'
        }),
        section({
            id: 'descubrir-musica', name: 'Descubrir música', doing: 'Descubriendo música', icon: 'music', topics: 'Estilos', inside: 'estilos', source: TL.surprises.musica, likes: 25 * 1000,
            hint: 'Un estilo, una época o un lugar. Por ejemplo: boleros de los 60, jazz chileno o rock para manejar.',
            about: 'Un zapping por música de todas partes: videos oficiales y canciones solas. Cada cambio trae otro estilo, y va aprendiendo de lo que te quedas escuchando.<br><br>Aquí quedarán los artistas en que te detengas.'
        })
    ];
    // on: la sección en que se está, o null. ask: la sorpresa que se espera. since y seen: desde cuándo se ve una y
    // cuál es, para saber si gustó.
    var W = { on: null, ask: null, fails: 0, since: 0, seen: null, timer: null, slow: null, told: false };

    function up() { return NO_CH ? '▲' : 'CH ▲'; }
    function down() { return NO_CH ? '▼' : 'CH ▼'; }
    // Se está viendo la sorpresa misma, y no otro video de su canal.
    function surprising() { return !!(S.item && S.item.v && S.want && S.want.id === S.item.v.id); }

    function startSurprises(home) {
        if (W.on !== home) return discover(home, null);
        watch();
        showOsd(true);
    }
    // De algo en particular o, con null, de todo un poco.
    function discover(home, choice) {
        if (W.on === home) return narrow(home, choice);
        watch();
        home.source.focus(choice);
        nextSurprise(home);
    }
    function proposeTopic(home, back) {
        openPrompt(home.name + ': ¿de qué?', '', function (text) { discover(home, home.source.propose(text)); }, back, home.hint);
    }
    function leaveSurprises() {
        if (W.on) W.on.source.focus(null);
        W.on = null;
    }
    function zapSurprise(delta) {
        var home = W.on, here = home.trail[home.at];
        if (Date.now() - lastZap < 450) return; // al mantener la tecla no se alcanzaría a ver ninguna
        if (delta > 0) return followSurprise(home);
        if (here && here !== S.item) return showSurprise(home.at, home); // estaba viendo otra cosa
        if (home.at < 1) return toast('Esta fue la primera. ' + up() + ' trae otra sorpresa');
        showSurprise(home.at - 1, home);
    }
    function showSurprise(at, home) {
        var item = home.trail[at];
        home.at = at;
        tune(item.entry, null, 0, item.v, null, item);
    }
    // La que ya había salido después de esta o, si no hay, una nueva.
    function followSurprise(home, auto) {
        if (home.at < home.trail.length - 1) showSurprise(home.at + 1, home); else nextSurprise(home, auto);
    }
    // auto: no la pidió el usuario; terminó la anterior o no se pudo ver.
    function nextSurprise(home, auto) {
        var mine = { home: home, token: S.token }, first = !home.trail.length;
        if (W.ask && W.ask.token === mine.token && W.ask.home === home) return;
        stopWaiting();
        W.ask = mine;
        W.slow = setTimeout(function () { W.told = true; toast('Buscando una sorpresa…', true); }, 300);
        home.source.take(function (item) {
            var late = W.ask !== mine;
            if (!late) stopWaiting();
            // Mientras tanto se puso otra cosa.
            if (late || mine.token !== S.token || (!auto && S.mode !== 'watch' && S.mode !== 'controls')) return item && home.source.giveBack(item);
            if (!item) return noSurprise(home, auto);
            item.home = home;
            home.trail = home.trail.slice(-49).concat(item);
            showSurprise(home.trail.length - 1, home);
            if (first) toast(up() + ' trae otra sorpresa y ' + down() + ' vuelve a la anterior');
        });
    }
    function stopWaiting() {
        W.ask = null;
        clearTimeout(W.slow);
        if (W.told) show('toast', false);
        W.told = false;
    }
    function noSurprise(home, auto) {
        var topic = home.source.dry(), some = topic && topic.topic.saved.given;
        if (topic || W.on !== home) home.source.focus(null);
        // De lo que propuso el usuario no apareció nada, o ya no queda.
        if (topic) {
            if (!some) home.source.drop(topic);
            toast(some ? 'No encontré más sobre ' + topic.name + '. Sigue de todo un poco' : 'No encontré nada sobre ' + topic.name + '. Prueba con otras palabras');
            return some || auto ? nextSurprise(home, auto) : undefined;
        }
        var why = home.source.calm() ? 'YouTube está limitando las búsquedas por un rato. Vuelve a probar en unos minutos.'
            : 'YouTube no respondió. Vuelve a probar en un momento.';
        if (!auto) return toast(why);
        S.videoId = '';
        player.stop();
        hidePoster();
        showNotice('No encontré otra sorpresa', why);
        showOsd(false);
    }
    // No se pudo ver: sale de la lista y viene otra.
    function skipSurprise() {
        var home = S.item.home;
        home.trail = home.trail.filter(function (item) { return item !== S.item; });
        home.at = home.trail.length - 1;
        if (++W.fails > 5) { W.fails = 0; return noSurprise(home, true); }
        nextSurprise(home, true);
    }
    // Empezó a verse: desde aquí corre el tiempo, y se va preparando la que sigue.
    function meet() {
        var item = S.item, token = S.token;
        W.fails = 0;
        W.since = Date.now();
        W.seen = item;
        W.timer = setTimeout(function () {
            item.entry.avatar = item.entry.avatar || (cache[item.entry.c] || {}).avatar; // las canciones llegan sin la imagen del artista
            item.home.source.remember(item.entry);
        }, item.home.likes);
        // Del canal todavía no se sabe qué más transmite.
        setTimeout(function () {
            if (token === S.token && age(item.entry.c) > FRESH) refresh(item.entry.c, true, function () { if (S.cur === item.entry && barSeen()) renderOsd(); });
        }, 1500);
    }
    // Cuánto gustó la que se deja, según cuánto se vio. Pasar de largo al volver atrás no dice nada.
    function judge() {
        var time = Date.now() - W.since, item = W.seen, likes = item && item.home.likes;
        clearTimeout(W.timer);
        if (!W.since) return;
        W.since = 0;
        if (time >= likes || !item.judged) item.home.source.rate(item.entry, time < likes ? -0.4 : time < 75000 ? 0 : time < 5 * MINUTE ? 1 : 1.5);
        item.judged = true;
    }
    // Desde ahora, solo de lo que se eligió o, con null, de todo un poco. Si lo que se ve ya es de eso, sigue.
    function narrow(home, choice) {
        var stay = !choice || (surprising() && home.source.within(S.item.entry, choice));
        watch();
        if (choice !== home.source.focused()) {
            home.trail = home.trail.slice(0, home.at + 1); // que lo próximo ya sea de eso
            home.source.focus(choice);
            if (stay) toast(choice ? up() + ' seguirá con ' + choice.name : 'De nuevo, de todo un poco');
            else nextSurprise(home);
        }
        showOsd(true);
    }
    // El usuario mostró que un canal le gusta. Cada sección sabe si es de los suyos.
    function liked(entry, points) {
        WILDS.forEach(function (home) { home.source.rate(entry, points); });
    }
    // Lo hecho con IA: se salta, salvo que se pida verlo. Vale para las dos secciones.
    function toggleAI() {
        var hide = !store.noAI(), item = surprising() ? S.item : null;
        store.setNoAI(hide);
        WILDS.forEach(function (home) {
            home.source.sift();
            // Al volver atrás tampoco debe aparecer lo que salió sin comprobar.
            if (hide) home.trail = home.trail.filter(function (x) { return x === S.item || !x.v || x.clean; });
            home.at = home.trail.indexOf(S.item) >= 0 ? home.trail.indexOf(S.item) : home.trail.length - 1;
        });
        toast(hide ? 'Descubrir se saltará lo hecho con IA' : 'Descubrir también mostrará contenido hecho con IA');
        if (W.on) W.on.source.prepare();
        if (S.mode === 'guide') renderGuide(); else showOsd(true);
        if (hide && item && !item.clean) yt.madeByAI(item.v, function (made) {
            if (!store.noAI() || S.item !== item || !surprising()) return;
            if (!made) { item.clean = true; return; }
            toast('Esto está hecho con IA. Viene otra sorpresa');
            skipSurprise();
        });
    }
    // Un canal de los que ya había descubierto. v: el video que eligió, o lo que el canal esté dando.
    function revisit(home, entry, v, rest) {
        var item = { entry: entry, v: null, home: home };
        home.trail = home.trail.slice(-49).concat(item);
        home.at = home.trail.length - 1;
        tune(entry, null, 0, v, rest, item);
    }
    function forgetSurprises(home) {
        function back() { backToGuide(home.id, 'cero'); }
        openMenu('Empezar de cero', [
            { label: 'No, dejarlo como está', run: back },
            { label: 'Sí, olvidar todo', run: function () { home.source.reset(); back(); toast(home.name + ' empieza de cero'); } }
        ], back, 'Borra los canales que descubriste aquí y lo que aprendió de tus gustos. Tus listas y los temas que propusiste quedan igual.');
    }

    // Número directo: 1, 12, 105…
    var dialText = '', dialTimer = null;
    function dial(digit) {
        var n = currentList().channels.length;
        dialText = (dialText + digit).slice(-3);
        $('dial').textContent = dialText;
        show('dial', true);
        clearTimeout(dialTimer);
        var complete = parseInt(dialText, 10) * 10 > n;
        dialTimer = setTimeout(function () {
            var num = parseInt(dialText, 10);
            dialText = '';
            show('dial', false);
            var list = currentList();
            if (num >= 1 && num <= list.channels.length) tune(list.channels[num - 1], list.id, num - 1);
            else toast('No hay canal ' + num + ' en ' + list.name);
        }, complete ? 350 : 1500);
    }

    // ------------------------------------------- salir de la app y volver

    // Al ir al inicio de la TV, esta se queda con el decodificador y a veces congela la página: el
    // reproductor que había ya no muestra nada. Se suelta al salir y se arma de nuevo al volver.
    var away = null, beat = Date.now();

    function leave() {
        if (away) return;
        judge();
        WILDS.forEach(function (home) { home.source.save(); });
        away = { at: Date.now(), pos: S.rec && S.started === S.videoId ? player.position() : -1 };
        clearTimeout(loadTimer);
        clearTimeout(retryTimer);
        if (saveTimer) saveNow();
        player.release();
    }
    function comeHome() {
        var was = away;
        beat = Date.now();
        TL.applyTheme(TL.themeNow());
        if (S.mode === 'dark') watch();
        if (!was) return;
        away = null;
        S.started = '';
        S.paused = false;
        yt.wake(function (ok) { if (!ok) relaunch(); });
        if (!S.cur) return;
        if (!S.rec && Date.now() - was.at > FRESH) return tune(S.cur); // puede que esa transmisión ya no exista
        if (!S.videoId || (S.rec && was.pos < 0)) return tune(S.cur, null, 0, S.want, S.queue);
        hideNotice();
        showPoster(S.rec ? yt.still(S.videoId) : yt.thumb(S.videoId));
        showOsd(false);
        if (S.rec) player.loadRecorded(S.videoId, was.pos); else player.load(S.videoId);
    }
    // La TV también detuvo el servicio local. En el paquete .wgt se puede volver a iniciar; si la
    // página no tiene permiso, lo hace la de arranque (wgt/index.html).
    function relaunch() {
        if (DROID || location.port !== '8098') return; // en Android el servicio vive con la app
        function restart() { if (history.length > 1) history.go(1 - history.length); }
        try {
            window.tizen.application.launchAppControl(new window.tizen.ApplicationControl('http://tizen.org/appcontrol/operation/service'),
                'TubeLiveCL.Servicio', function () { yt.wake(function (ok) { if (!ok) restart(); }); }, restart);
        } catch (e) { restart(); }
    }
    // Hay TVs que congelan la página sin avisar: se nota en que el reloj dio un salto.
    function heartbeat() {
        var asleep = Date.now() - beat > 10000 && !document.hidden;
        beat = Date.now();
        if (asleep) { leave(); comeHome(); }
    }

    // ------------------------------------------------ información en pantalla

    var osdTimer = null, toastTimer = null;

    // Google niega varios logos si la petición dice que viene de 127.0.0.1, así que se piden antes sin
    // ese dato. No se quita en toda la página porque el reproductor de YouTube lo exige. Mientras el
    // logo no llega, o si no se puede ver, queda la inicial.
    var logos = {};                 // dirección -> imagen; ready cuando ya se puede usar
    function logo(entry, avatar) {
        // Se ve a 64 píxeles: uno más grande solo cuesta memoria.
        avatar = (avatar || (cache[entry.c] || {}).avatar || entry.avatar || '').replace(/=s\d+/, '=s88');
        return '<span class="logo"' + (avatar ? ' data-logo="' + esc(avatar) + '"' : '') + '>' + esc(entry.n.charAt(0)) + '</span>';
    }
    function dress(box) {
        [].forEach.call(box.querySelectorAll('[data-logo]'), function (el) {
            var url = el.getAttribute('data-logo'), img = logos[url] || askLogo(url);
            if (!img.ready) return;
            el.removeAttribute('data-logo');
            el.textContent = '';
            el.style.backgroundImage = 'url(\'' + url + '\')';
        });
    }
    function askLogo(url, tries) {
        var img = logos[url] = new Image();
        img.referrerPolicy = 'no-referrer';
        img.onload = function () { img.ready = true; dress(document); };
        img.onerror = function () { // se vuelve a pedir después
            if ((tries || 0) < 5) setTimeout(function () { askLogo(url, (tries || 0) + 1); }, MINUTE);
        };
        img.src = url;
        return img;
    }
    function viewers(n) {
        if (!n) return '';
        return short(n) + (n === 1 ? ' espectador' : ' espectadores');
    }
    function short(n) {
        return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M'
            : n >= 1e4 ? Math.round(n / 1e3) + ' mil'
                : String(n).replace(/(\d)(\d{3})$/, '$1.$2');
    }

    function renderOsd() {
        var entry = S.cur;
        if (!entry) return;
        var mine = inList(), home = S.item && S.item.home;
        var live = S.want && S.want.live ? S.want : S.rec || S.want ? null : liveOf(entry);
        var t = timesNow();
        S.behind = !!t && t.live && !t.head;
        S.movable = movable();
        var meta = [];
        if (S.paused) meta.push('<b class="tag">Pausa</b>');
        else if (live) meta.push(S.behind ? '<b class="tag">Diferido</b>' : '<b class="tag on-air">En vivo</b>');
        else if (S.rec) meta.push('<b class="tag">' + (S.auto && !surprising() ? 'Último video' : 'Video') + '</b>');
        // Lo demás está arriba: la lista en su selector, y la sección a la derecha.
        if (home) meta.push(esc(S.item.entry.topic));
        if (live && live.viewers) meta.push(viewers(live.viewers));
        if (S.rec && S.item && S.rec.views) meta.push(short(S.rec.views) + ' vistas');
        if (S.rec && S.rec.when) meta.push(esc(S.rec.when));
        if (S.rate !== 1) meta.push('Velocidad ' + rateText(S.rate));
        if (store.has(store.FAV, entry)) meta.push('En favoritos');

        put('osd-where', TL.icon(home ? home.icon : mine ? 'lists' : 'search') + '<span>' + (home ? home.doing : mine ? 'Mis listas' : 'Búsqueda') + '</span>');
        put('osd-num', mine ? String(S.i + 1) : '');
        put('osd-meta', meta.join('<i></i>'));
        put('osd-name', logo(entry) + '<span>' + esc(entry.n) + '</span>');
        var tuning = !S.videoId && !S.byChannel && $('notice').classList.contains('hidden');
        put('osd-title', esc(live ? live.title : S.rec ? S.rec.title : tuning ? 'Sintonizando…' : ''));
        renderLine();
        renderButtons();
        renderVideos();
        if (S.mode === 'picker') renderPicker();
    }
    function showOsd(autoHide) {
        renderOsd();
        if (S.mode !== 'watch' && S.mode !== 'controls') return;
        show('osd', true);
        clearTimeout(osdTimer);
        if (S.mode === 'controls') {
            if (!S.paused) osdTimer = setTimeout(watch, zone() === 'videos' && V.pick !== S.videoId ? BROWSE_TIME : CONTROLS_TIME);
        } else if (autoHide) osdTimer = setTimeout(hideOsd, OSD_TIME);
    }
    function hideOsd() {
        clearTimeout(osdTimer);
        show('osd', false);
    }

    function showPoster(url) {
        var el = $('poster');
        el.style.backgroundImage = url ? 'url(' + url + ')' : 'none';
        el.classList.add('on');
        clearTimeout(posterTimer);
        // Si YouTube muestra otra cosa antes del canal (un aviso, por ejemplo), no hay que taparla.
        posterTimer = setTimeout(hidePoster, 5000);
    }
    function hidePoster() {
        clearTimeout(posterTimer);
        $('poster').classList.remove('on');
    }
    function showNotice(title, text) {
        $('notice-title').textContent = title;
        $('notice-text').textContent = text;
        show('notice', true);
    }
    function hideNotice() { show('notice', false); }

    function toast(text, sticky) {
        $('toast').textContent = text;
        show('toast', true);
        clearTimeout(toastTimer);
        if (!sticky) toastTimer = setTimeout(function () { show('toast', false); }, Math.max(2600, text.length * 75));
    }


    // ------------------------------------------------------------- modos

    var SCREENS = ['picker', 'guide', 'channel', 'search', 'proposal', 'manager', 'menu', 'prompt', 'help', 'dark'];

    function setMode(mode) {
        if (S.mode === 'guide' && mode !== 'guide') TL.applyTheme(TL.themeNow()); // ahí se pueden estar mirando otros
        S.mode = mode;
        clearTimeout(guideTimer);
        guideTimer = null;
        SCREENS.forEach(function (id) { show(id, mode === id); });
        if (mode !== 'watch' && mode !== 'controls' && mode !== 'picker') hideOsd();
        $('notice').classList.toggle('behind', mode === 'guide'); // el menú deja ver lo de atrás
        opening = '';
        if (mode !== 'search' && mode !== 'prompt') releaseInput();
    }
    function releaseInput() {
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        document.body.focus();
    }
    // Vuelve a lo que estaba puesto, sin nada encima.
    function watch() {
        setMode('watch');
        hideOsd();
        X.on = 'videos';
    }

    // --------------------------------------------------------- controles

    /*
     * La barra tiene tres partes y las flechas la recorren: la línea de tiempo, los botones y los
     * videos del canal, donde parte siempre el foco. Una cuarta está arriba a la izquierda de la pantalla: los
     * botones de la lista. Mientras se recorren, los canales se cambian solo con CH.
     *
     * on: 'line', 'buttons', 'videos' o 'top'. key: botón señalado.
     * target: segundo elegido que YouTube aún no alcanza.
     */
    var X = { on: 'videos', key: 'pause', target: null, timer: null, settle: 0, last: 0, dir: 0, presses: 0 };
    var RATES = [1, 1.25, 1.5, 1.75, 2, 0.75];

    function openControls(on) {
        if (S.mode !== 'controls') {
            X.on = on || 'videos';
            X.key = 'pause';
            V.pick = S.videoId;
            setMode('controls');
            loadBar(0);
        }
        showOsd(true);
    }
    function barSeen() { return !$('osd').classList.contains('hidden'); }
    // Dónde está el foco de verdad: sin línea de tiempo, en los videos; y mientras no hay, en los botones.
    function zone() {
        var on = X.on === 'line' && movable() === false ? 'videos' : X.on;
        return on === 'videos' && !barVideos().length ? 'buttons' : on;
    }
    // Vuelve a la barra desde una pantalla abierta con uno de sus botones.
    function backTo(on) {
        X.on = on;
        setMode('controls');
        showOsd(true);
    }
    function backToBar() { backTo('buttons'); }
    function backToTop() { backTo('top'); }
    function clockText(seconds) {
        var s = Math.max(0, Math.round(seconds)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
        return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s % 60).slice(-2);
    }
    function rateText(rate) { return String(rate).replace('.', ',') + '×'; }

    // Mientras se cambia de canal, el reproductor todavía habla del anterior.
    function timesNow() { return S.videoId || S.byChannel ? player.times() : null; }

    // Si se puede ir a otro momento del video: null mientras no llega, y false si no hay qué ver o la
    // transmisión no lo permite.
    function movable() {
        var t = timesNow();
        return t ? t.seekable : $('notice').classList.contains('hidden') ? null : false;
    }

    // Segundo que se muestra: el elegido, mientras el video llega hasta ahí.
    function shownTime(t) {
        if (X.target === null) return t.cur;
        if (X.timer || (Date.now() < X.settle && Math.abs(t.cur - X.target) > 4)) return X.target;
        X.target = null;
        return t.cur;
    }

    function renderLine() {
        var t = timesNow();
        if (S.movable !== movable()) return renderOsd(); // cambian los botones y lo que hace Volver
        var el = $('osd-line');
        el.classList.toggle('off', !t);
        el.classList.toggle('sel', S.mode === 'controls' && zone() === 'line');
        if (!t) return;
        var at = shownTime(t), behind = t.end - at, moving = X.target !== null;
        var head = t.live && (moving ? behind < 1 : t.head);
        var part = !t.seekable || head ? 100 : clamp(100 * (at - t.start) / (t.end - t.start || 1), 0, 100);
        el.classList.toggle('live', t.live);
        el.classList.toggle('fixed', !t.seekable);
        $('line-done').style.width = $('line-dot').style.left = $('line-tip').style.left = part + '%';
        // En un vivo, cuánto se va atrasado.
        var from = !t.live ? clockText(at) : head || !t.seekable ? '' : '-' + clockText(behind);
        put('line-from', from);
        put('line-tip', moving ? from : '');
        put('line-to', t.live ? 'En vivo' : clockText(t.end));
        if (t.live && !moving && S.behind === t.head) renderOsd(); // pasó a diferido o volvió al presente
    }

    // Cada toque mueve 10 segundos; al mantener la tecla, cada vez más.
    function scrub(dir, step) {
        var t = timesNow(), now = Date.now();
        if (!t) return;
        if (!t.seekable) return toast('Esta transmisión no permite retroceder');
        X.presses = X.dir === dir && now - X.last < 700 ? X.presses + 1 : 0;
        X.last = now;
        X.dir = dir;
        step = step || (X.presses < 5 ? 10 : X.presses < 12 ? 30 : t.end - t.start > 5400 ? 120 : 60);
        X.target = clamp(shownTime(t) + dir * step, t.start, t.live ? t.end : Math.max(t.start, t.end - 5));
        clearTimeout(X.timer);
        X.timer = setTimeout(goToTarget, 450);
        showOsd(true);
    }
    function goToTarget() {
        var t = timesNow(), to = X.target;
        X.timer = null;
        X.settle = Date.now() + 4000;
        if (!t || to === null) return;
        if (t.live && t.end - to < 5) player.toLive(); else player.seek(to);
    }
    function jumpTo(seconds) {
        clearTimeout(X.timer);
        X.target = seconds;
        goToTarget();
        renderOsd();
    }

    function setRate(rate) {
        S.rate = rate;
        player.setRate(rate);
    }

    // key identifica al botón: la lista cambia según lo que se esté viendo.
    function controlButtons() {
        var t = timesNow(), list = [], on = S.videoId || S.byChannel, hide = store.noAI();
        function button(key, icon, label, run) { list.push({ key: key, icon: icon, label: label, run: run }); }
        button('menu', 'menu', 'Menú', openGuide);
        if (on) button('pause', S.paused ? 'play' : 'pause', S.paused ? 'Reanudar' : 'Pausa', player.toggle);
        if (on) button('dark', 'screenOff', 'Apagar pantalla', function () { setMode('dark'); });
        if (S.rec && liveOf(S.cur)) button('live', 'live', 'Ver en vivo', function () { tune(S.cur); });
        if (t && t.live && !t.head) button('tolive', 'tolive', 'Volver al vivo', function () { jumpTo(t.end); });
        if (t && t.seekable) button('restart', 'restart', 'Desde el inicio', function () { jumpTo(t.start); });
        if (S.rec && S.queue.length) {
            button('next', 'next', 'Siguiente', function () { playNextChosen(function () { playLatest(S.token); }); });
        }
        if (S.videoId) button('captions', store.captions() ? 'captionsOn' : 'captions',
            'Subtítulos: ' + (!store.captions() ? 'no' : S.rec ? store.captionsName() : 'sí'), openCaptions);
        if (S.rec) {
            button('speed', 'speed', 'Velocidad ' + rateText(S.rate), function () {
                setRate(RATES[(RATES.indexOf(S.rate) + 1) % RATES.length]);
            });
        }
        if (on) button('quality', 'quality', qualityLabel(), openQuality);
        if (surprising()) button('ai', hide ? 'aiOff' : 'ai', 'Ocultar IA: ' + (hide ? 'sí' : 'no'), toggleAI);
        return list;
    }
    // Los de arriba a la izquierda. El primero es el selector, y dice siempre en qué lista o tema se está.
    function topButtons() {
        var fav = store.has(store.FAV, S.cur), focus = W.on && W.on.source.focused();
        return [
            { key: 'theme', icon: 'down', drop: true, label: !W.on ? currentList().name : focus ? focus.name : ANYTHING, run: openPicker },
            { key: 'fav', icon: fav ? 'heartOn' : 'heart', label: fav ? 'Quitar de favoritos' : 'Favorito', run: function () { toggleFav(S.cur); } },
            { key: 'topic', icon: 'toTopic', label: 'Agregar a una lista', run: function () { chooseList(S.cur, backToTop); } }
        ];
    }
    /*
     * Van debajo del título que YouTube pone al partir y en pausa. Ese mide siempre lo mismo en píxeles del
     * reproductor: en Android TV, donde la página es de 960 × 540, ocupa el doble que en Samsung.
     */
    function placeTop() {
        var top = clamp(Math.round(5600 * player.zoom() / (window.innerWidth * 0.00520833)) / 100, 7, 11.5);
        $('quick').style.top = $('osd-where').style.top = top + 'rem';
        $('toast').style.top = top + 6.6 + 'rem'; // bajo la sección
        $('picker').style.top = top + 6.6 + 'rem';
        $('picker').style.maxHeight = 67 - top + 'rem';
    }
    // Posición del botón señalado. Si no está entre estos, Pausa o el primero.
    function buttonAt(list) {
        var keys = list.map(function (b) { return b.key; });
        return Math.max(0, keys.indexOf(keys.indexOf(X.key) >= 0 ? X.key : 'pause'));
    }
    // Solo el señalado dice su nombre: así caben todos.
    function renderButtons() {
        var active = S.mode === 'controls', tuning = !active && !S.videoId && !S.byChannel; // cambiando de canal
        drawButtons($('osd-buttons'), tuning ? [] : controlButtons(), active && zone() === 'buttons');
        drawButtons($('quick'), topButtons(), S.mode === 'picker' || (active && zone() === 'top'));
    }
    function drawButtons(box, list, here) {
        var at = buttonAt(list);
        sync(box, list.map(function (b, k) {
            var sel = here && k === at;
            return '<span class="btn' + (sel ? ' sel' : '') + (b.drop ? ' drop' : '') + '" data-button="' + b.key + '">' + TL.icon(b.icon) +
                (sel || b.drop ? '<em>' + esc(b.label) + '</em>' : '') + '</span>';
        }));
    }

    // ▲ ▼ pasan de una parte a otra según dónde están: los botones abajo, sobre ellos la línea de tiempo, los
    // videos al lado y, en lo alto de la pantalla, los de la lista. ◀ ▶ recorren cada una, y también pasan
    // de los botones a los videos. Ninguna oculta la barra ni cambia de canal.
    function controlsKey(k) {
        var at = zone(), videos = barVideos(), list = at === 'top' ? topButtons() : controlButtons(), i = buttonAt(list);
        if (k === KEY.INFO) return watch();
        if (k !== KEY.OK) opening = ''; // se arrepintió
        if (k === KEY.BACK) return stepOut();
        if (k === KEY.UP || k === KEY.DOWN) return focusBar(nextZone(at, k === KEY.UP ? -1 : 1));
        if (k !== KEY.LEFT && k !== KEY.RIGHT && k !== KEY.OK) return watchKey(k);
        X.on = at;
        if (at === 'line') {
            if (k === KEY.OK) return player.toggle();
            return scrub(k === KEY.LEFT ? -1 : 1);
        }
        if (at !== 'videos') {
            if (k === KEY.LEFT && i > 0) X.key = list[i - 1].key;
            else if (k === KEY.RIGHT && i < list.length - 1) X.key = list[i + 1].key;
            else if (k === KEY.RIGHT && at === 'buttons' && videos.length) X.on = 'videos';
            else if (k === KEY.OK) {
                X.key = list[i].key;
                list[i].run();
                if (S.mode !== 'controls') return;
            }
        } else {
            if (k === KEY.OK) return tryVideo(videos, V.i, playFromBar);
            if (k === KEY.LEFT && !V.i) X.on = 'buttons';
            else {
                V.i = clamp(V.i + (k === KEY.LEFT ? -1 : 1), 0, videos.length - 1);
                V.pick = videos[V.i].id;
            }
        }
        showOsd(true);
    }
    // Volver, con la barra a la vista: primero a la línea de tiempo y desde ahí la oculta. Si no hay
    // cómo moverse en el tiempo, la oculta de inmediato.
    function lastStep() { return movable() === false || (S.mode === 'controls' && zone() === 'line'); }
    function stepOut() {
        if (lastStep()) return watch();
        if (S.mode === 'controls') focusBar('line'); else openControls('line');
    }
    function nextZone(at, step) {
        var line = movable() && 'line', videos = barVideos().length && 'videos';
        if (at === 'top') return step < 0 ? at : line || videos || 'buttons';
        if (step < 0) return (at !== 'line' && line) || 'top';
        return at !== 'buttons' ? 'buttons' : videos || line || at;
    }
    function focusBar(on) { X.on = on; showOsd(true); }
    // --------------------------------------- videos del canal en la barra

    // pick: el señalado, para no perderlo si la lista cambia.
    var V = { i: 0, pick: '' };
    var barTimer = null;

    function barVideos() { return (S.cur && offerOf(S.cur)) || []; }

    // Apenas aparece la barra, queda señalado lo que se está viendo: las flechas parten de ahí. Sin CH no,
    // porque al cambiar de canal ▲ ▼ siguen cambiándolo hasta que se entra a la barra con ◀ ▶ u OK.
    function renderVideos() {
        var videos = barVideos(), n = videos.length, active = S.mode === 'controls';
        var focused = n && zone() === 'videos' && (active || !NO_CH);
        if (!active) { V.i = 0; V.pick = S.videoId; }
        videos.forEach(function (v, k) { if (v.id === V.pick) V.i = k; });
        V.i = clamp(V.i, 0, Math.max(0, n - 1));
        if (active && focused) V.pick = videos[V.i].id;

        var from = clamp(V.i - 1, 0, Math.max(0, n - 3)), loading = !!S.cur && !videosOf(S.cur), cards = [], box = $('osd-videos');
        var leave = ' <b>Volver</b> ' + (lastStep() ? 'ocultar' : 'línea de tiempo');
        put('osd-head', loading ? 'Cargando videos…' : n ? livesOf(S.cur).length ? 'En vivo y últimos videos' : 'Últimos videos' : '');
        put('osd-keys', S.mode === 'picker' ? '<b>&#9650; &#9660;</b> recorrer <b>OK</b> elegir <b>Volver</b> cerrar' : focused ? (videos[V.i].id === S.videoId ? '<b>&#9664; &#9654;</b> videos' : '<b>OK</b> ver') + ' <b>&#9650; &#9660;</b> controles' + leave
            : !active ? (NO_CH ? '<b>&#9650; &#9660;</b> ' + (W.on ? 'sorpresa' : 'canal') + ' <b>&#9664; &#9654;</b> ' + (n ? 'videos' : 'controles') : '<b>OK</b> controles') + leave
                : zone() === 'line' ? '<b>&#9664; &#9654;</b> mover <b>&#9650;</b> ' + (W.on ? 'tema' : 'lista') + ' <b>&#9660;</b> botones' + leave
                    : zone() === 'top' ? '<b>OK</b> elegir <b>&#9660;</b> barra' + leave
                        : '<b>OK</b> elegir' + (n ? ' <b>&#9660;</b> videos' : '') + leave);
        videos.slice(from, from + 5).forEach(function (v, k) {
            k += from;
            var label = videoMark(v);
            cards.push('<div class="vcard" data-card="' + k + '">' +
                '<div class="vshot" style="background-image:url(' + yt.small(esc(v.id)) + ')">' +
                (label ? '<b class="tag">' + label + '</b>' : v.live ? '<b class="tag on-air">En vivo</b>' : '') + '</div>' +
                '<strong>' + esc(v.title) + '</strong><span>' + esc(videoLine(v)) + '</span></div>');
        });
        // Mientras llegan, tarjetas vacías que laten en el lugar que van a ocupar.
        for (var g = n - from; loading && g < 5; g++) cards.push('<div class="vcard ghost g' + g + '"><div class="vshot"></div><strong></strong><span></span></div>');
        if (!cards.length) cards.push('<p class="empty">' + ((uploads[S.cur.c] || {}).failed ? 'YouTube no respondió al pedir los videos del canal.'
            : 'No hay videos de este canal que se puedan ver aquí.') + '</p>');
        sync(box, cards);
        mark(box, V.i - from, focused ? 'sel' : '');
        if (active && focused) checkSoon();
    }
    // Trae los videos del canal que se está viendo, después de un rato para no preguntar en cada zapping.
    function loadBar(ms) {
        var token = S.token;
        clearTimeout(barTimer);
        barTimer = setTimeout(function () {
            if (token !== S.token) return;
            loadVideos(S.cur, function () { if (token === S.token) { renderButtons(); renderVideos(); } });
        }, ms);
    }
    function playFromBar(v, rest) {
        if (S.item) S.item.home.source.rate(S.item.entry, 1);
        tune(S.cur, null, 0, v, rest);
    }

    // --------------------------------------------- selector de lista o tema

    /*
     * En qué se hace zapping, sin salir del video: flota bajo su botón, con la barra a la vista. Están las listas y las
     * secciones para descubrir; dentro de una de estas, además, sus temas. Nada cambia hasta pulsar OK.
     *
     * key: la opción señalada, porque mientras tanto puede empezar otro video y cambiar la lista.
     */
    var L = { items: [], key: '' };
    var ANYTHING = 'De todo un poco';

    function pickerItems() {
        var home = W.on, focus = home && home.source.focused(), items = [], seen;
        function add(group, key, label, on, run) { return items[items.push({ group: group, key: key, label: label, on: on, run: run }) - 1]; }
        function limit(group, choice) {
            add(group, topicKey(choice), choice ? choice.name : ANYTHING, choice === focus, function () { narrow(home, choice); }).tag = choice && choice === seen ? 'Viendo' : '';
        }
        WILDS.forEach(function (w) { if (w !== home) add('', w.id, w.name, false, w.run).icon = w.icon; });
        if (home) {
            seen = surprising() && home.source.choiceOf(S.item.entry);
            limit(home.name, null);
            // Lo que se está viendo, para quedarse solo con eso.
            if (focus && focus.topic && !focus.own) limit(home.name, focus); else if (seen && seen.topic && !seen.own) limit(home.name, seen);
            add(home.name, 'proponer', 'Proponer un tema', false, function () { proposeTopic(home, backToTop); }).icon = 'idea';
            home.source.own().forEach(function (choice) { limit('Tus temas', choice); });
            home.source.choices().forEach(function (choice) { limit(home.topics, choice); });
        }
        store.lists().forEach(function (list) {
            var here = list.id === currentList().id;
            if (list.channels.length) add('Mis listas', 'l:' + list.id, list.name, !home && here, function () {
                var at = here && list.channels[S.i] ? S.i : 0; // a la lista que se dejó, donde estaba
                enter(list.channels[at], list, at);
                if (!barSeen()) showOsd(true);
            });
        });
        return items;
    }
    function pickerAt() {
        var at = -1;
        L.items.forEach(function (it, k) { if (it.key === L.key) at = k; });
        return at;
    }
    function openPicker() {
        setMode('picker');
        clearTimeout(osdTimer); // la barra se queda mientras se elige
        L.key = '';
        renderOsd();
    }
    function renderPicker() {
        var rows = [], heading = '', at = 0;
        L.items = pickerItems();
        if (pickerAt() < 0) L.key = (L.items.filter(function (it) { return it.on; })[0] || L.items[0]).key;
        L.items.forEach(function (it) {
            if (it.group !== heading) { heading = it.group; rows.push('<h3>' + esc(heading) + '</h3>'); }
            if (it.key === L.key) at = rows.length;
            rows.push('<div class="row" data-choice="' + esc(it.key) + '">' + (it.icon ? TL.icon(it.icon) : '') + '<span>' + esc(it.label) + '</span>' +
                (it.tag ? '<small>' + it.tag + '</small>' : '') + (it.on ? '<small><i class="check"></i></small>' : '') + '</div>');
        });
        paint($('picker').querySelector('.viewport'), rows, at, 'sel');
    }
    function pickerKey(k) {
        var n = L.items.length, at = pickerAt();
        if (k === KEY.BACK || k === KEY.LEFT) return backToTop();
        if (k === KEY.OK) return L.items[at].run();
        if (k === KEY.UP || k === KEY.DOWN) at = (at + (k === KEY.UP ? -1 : 1) + n) % n;
        else if (k === KEY.CH_UP || k === KEY.CH_DOWN) at = clamp(at + (k === KEY.CH_UP ? -8 : 8), 0, n - 1);
        L.key = L.items[at].key;
        renderPicker();
    }

    // --------------------------------------------- idioma de los subtítulos

    var LANGUAGES = [['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['it', 'Italiano'], ['de', 'Alemán']];

    function captionItems() {
        var info = player.captionsInfo(), now = store.captions(), names = {}, items = [];
        function add(group, code, label, tag) {
            items.push({
                group: group, label: label, tag: tag || '', on: code === now, run: function () {
                    if (S.rec) store.setCaptions(code, names[code]); else store.setCaptions(code, store.captionsName());
                    player.setCaptions(code);
                    watch(); // la barra los taparía
                    toast(!code ? 'Sin subtítulos' : S.rec ? 'Subtítulos: ' + names[code] : 'Subtítulos en el idioma del canal');
                }
            });
        }
        add('', '', 'No mostrar');
        if (!S.rec) {
            add('', now || 'es', 'En el idioma del canal');
            return items;
        }
        function language(group) {
            return function (code) {
                add(group, code, names[code], info.written.some(function (w) { return w.code === code; }) ? 'Del video' : code === info.auto ? 'Automáticos' : '');
            };
        }
        info.written.concat(info.others).forEach(function (l) { names[l.code] = l.name; });
        LANGUAGES.forEach(function (l) { names[l[0]] = l[1]; });
        var first = LANGUAGES.map(function (l) { return l[0]; });
        if (now && !names[now]) names[now] = store.captionsName(); // elegido en otro video
        if (now && first.indexOf(now) < 0) first.unshift(now);
        first.forEach(language('Más usados'));
        Object.keys(names).filter(function (code) { return first.indexOf(code) < 0; }).sort(function (a, b) {
            return names[a].localeCompare(names[b]);
        }).forEach(language('Todos los idiomas'));
        return items;
    }
    function openCaptions() {
        openMenu('Subtítulos', captionItems(), backToBar, S.rec ? 'Si el video no los trae en ese idioma, YouTube los traduce. A veces limita esas traducciones y no aparecen.'
            : 'En vivo, YouTube no los traduce. Algunos canales no los ofrecen.');
        M.reload = captionItems;
    }

    // -------------------------------------------------- calidad del video

    var QUALITIES = { hd2160: '4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p' };

    function qualityName(level) { return QUALITIES[level] || ''; }
    // Lo que se ve de verdad, que puede ser menos de lo elegido.
    function qualityLabel() {
        var now = qualityName(player.quality().now);
        return 'Calidad' + (now ? ': ' + now : '') + (store.quality() ? '' : ' auto');
    }
    function qualityItems() {
        var info = player.quality(), chosen = store.quality(), now = qualityName(info.now), levels = info.levels;
        // La página de Android TV mide 1080 líneas: más que eso solo le daría trabajo.
        if (DROID) levels = levels.filter(function (q) { return q !== 'hd2160' && q !== 'hd1440'; });
        if (!levels.length) levels = ['hd1080', 'hd720', 'large'];
        if (chosen && levels.indexOf(chosen) < 0) levels = [chosen].concat(levels); // este video no la trae
        return [''].concat(levels).map(function (q) {
            return {
                label: q ? qualityName(q) : 'Automática', on: q === chosen, tag: q === chosen && now ? 'Ahora ' + now : '',
                run: function () {
                    store.setQuality(q);
                    player.setQuality(q);
                    placeTop();
                    backToBar();
                }
            };
        });
    }
    function openQuality() {
        openMenu('Calidad', qualityItems(), backToBar, 'Es un máximo, y queda para los demás videos. Si la conexión no alcanza, YouTube la baja por un rato. Menos de 480p no se puede pedir.');
        M.reload = qualityItems;
    }

    // ------------------------------------------------- videos para elegir

    var opening = '';               // video que se está comprobando antes de ponerlo
    var nearTimer = null, checking = {};

    function lengthText(minutes) {
        if (minutes < 60) return minutes + ' min';
        return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
    }
    // De una búsqueda vienen además su canal y cuánto se ha visto.
    function videoLine(v) {
        return (v.live ? [v.channel, viewers(v.viewers)]
            : [v.channel, lengthText(v.minutes), v.when, v.views && short(v.views) + ' vistas']).filter(Boolean).join(' · ');
    }
    function videoMark(v) {
        return blocked[v.id] ? 'Solo en YouTube' : v.id === opening ? 'Abriendo…' : v.id === S.videoId ? 'Viendo' : done[v.id] ? 'Visto'
            : resume[v.id] > 60 ? 'Vas en ' + lengthText(Math.round(resume[v.id] / 60)) : '';
    }
    // Una columna larga, de filas iguales. Solo se dibujan las cercanas, de a seis: un programa puede traer cien.
    // top: lo que va antes de la primera; con at en -1 se señala la última de esas.
    function paintMany(view, n, at, how, draw, top) {
        if (!how) at = 0;
        top = top || [];
        var from = Math.floor(Math.max(0, at - 6) / 6) * 6, to = Math.min(n, from + 24);
        var items = top.concat('<div style="height:' + from * 10.4 + 'rem"></div>');
        for (var k = from; k < to; k++) items.push(draw(k));
        items.push('<div style="height:' + (n - to) * 10.4 + 'rem"></div>');
        paint(view, items, top.length + (at < 0 ? at : at - from + 1), how);
    }
    function videoRow(v, attr, k, label) {
        return '<div class="row ch vid' + (blocked[v.id] ? ' blocked' : '') + '" data-' + attr + '="' + k + '">' +
            '<span class="shot" style="background-image:url(' + yt.small(esc(v.id)) + ')"></span>' +
            '<div><strong>' + esc(v.title) + '</strong><span>' + esc(videoLine(v)) + '</span></div><small>' +
            (label || videoMark(v) || (v.live ? '<b class="tag on-air">En vivo</b>' : '')) + '</small></div>';
    }
    function paintVideos(view, videos, at, focused, attr) {
        paintMany(view, videos.length, at, focused ? 'sel' : '', function (k) { return videoRow(videos[k], attr, k); });
    }

    // Los videos que se están ofreciendo en la pantalla actual y cuál está señalado.
    function onView() {
        if (S.mode === 'controls' && zone() === 'videos') return { videos: barVideos(), at: V.i, reach: 3, draw: renderVideos };
        if (S.mode === 'channel') return { videos: channelVideos(), at: C.row, reach: 7, draw: renderChannel };
        if (S.mode === 'guide' && G.col === 3) return { videos: G.videos, at: G.vid, reach: 4, draw: renderGuide };
        if (S.mode === 'guide' && G.col === 2) return { videos: G.rows.map(function (row) { return row.hit || {}; }), at: G.row, reach: 4, draw: renderGuide };
        return {};
    }

    // Comprueba de fondo los videos a la vista, para marcar los que solo se ven en YouTube.
    function checkSoon() {
        clearTimeout(nearTimer);
        nearTimer = setTimeout(checkNear, 400);
    }
    function checkNear() {
        var view = onView();
        if (!view.videos || Object.keys(checking).length >= 2) return;
        var next = [0, 1, -1, 2, -2, 3, 4, 5, 6, 7].filter(function (d) { return d <= view.reach; }).map(function (d) {
            return view.videos[view.at + d];
        }).filter(function (v) {
            return v && v.id && !v.live && !blocked[v.id] && !allowed[v.id] && !checking[v.id];
        })[0];
        if (!next) return;
        checking[next.id] = true;
        yt.embeddable(next.id, function (ok) {
            delete checking[next.id];
            note(next.id, ok);
            if (ok === false && onView().draw) onView().draw();
            checkNear();
        });
        checkNear();
    }

    // Antes de cortar lo que se está viendo, confirma que el video se pueda ver aquí.
    // play(video, siguientes) lo pone.
    function tryVideo(videos, k, play) {
        var v = videos[k], mode = S.mode;
        function go() { play(v, v.live ? [] : videos.slice(k + 1)); }
        if (!v || opening) return;
        if (v.id === S.videoId) return watch();
        if (blocked[v.id]) return toast('Ese video no permite verse fuera de YouTube');
        if (v.live || allowed[v.id]) return go();
        opening = v.id;
        onView().draw();
        yt.embeddable(v.id, function (ok) {
            var here = opening === v.id && S.mode === mode;
            note(v.id, ok);
            if (!here) return;
            opening = '';
            if (ok !== false) return go();
            toast('Ese video no permite verse fuera de YouTube');
            onView().draw();
        });
    }

    // ------------------------------------------------------- menú general

    /*
     * Cuatro columnas sobre el video, que sigue andando. La primera son las secciones, y las otras dependen de cuál:
     *   Buscar              lo que se buscó, lo que se encontró y los videos de ese canal
     *   Descubrir, las dos  de qué, los canales que ya salieron y sus videos
     *   Mis listas          las listas, sus canales y sus videos
     *   Configuración       qué cambiar, cómo puede quedar y cómo se ve
     * Nada cambia de canal hasta pulsar OK.
     *
     * col: la columna del foco, de 0 a 3. sec, opt, row y vid: posición en cada una. optKey, rowKey y pick: qué hay en
     * esa posición, para no perderlo si la lista cambia; vacíos, la de costumbre. bar: copia de la barra, para mostrar los aspectos.
     */
    var G = { col: 2, sec: 3, opt: 0, row: 0, vid: 0, optKey: '', rowKey: '', pick: '', opts: [], rows: [], videos: [], bar: '' };
    var SECTIONS = [
        { id: 'buscar', name: 'Buscar', icon: 'search', inside: 'búsquedas', options: searchOptions, run: typeSearch },
        WILDS[0], WILDS[1],
        { id: 'listas', name: 'Mis listas', icon: 'lists', inside: 'listas', options: listOptions },
        { id: 'ajustes', name: 'Configuración', icon: 'gear', inside: 'opciones', options: settingOptions }
    ];
    var sideTimer = null;

    /*
     * Segunda columna. Cada opción tiene key, label y, si sirven, group (encabezado), icon, run (lo que hace OK), on (es
     * lo que hay ahora), sw (interruptor) y about (qué es). Lo que muestra la tercera sale de text (una búsqueda), de home
     * y choice (algo para descubrir), de list o de rows.
     */
    function searchOptions() {
        var recent = store.searches();
        function asked(group) {
            return function (text) { return { key: 't:' + text, group: group, label: text, text: text, run: function () { openFound(text); } }; };
        }
        return [{ key: 'escribir', label: 'Escribir', icon: 'pencil', about: 'Videos, canales y transmisiones de todo YouTube. También sirve el @usuario de un canal.', run: typeSearch }]
            .concat(recent.map(asked('Lo último que buscaste')), IDEAS.filter(function (t) { return recent.indexOf(t) < 0; }).map(asked('Ideas')));
    }
    function topicOptions(home) {
        var source = home.source, focus = source.focused(), rows = [];
        function add(key, group, choice) {
            rows.push({ key: key, group: group, label: choice ? choice.name : ANYTHING, on: W.on === home && choice === focus, home: home, choice: choice,
                run: function () { discover(home, choice); } });
        }
        add('todo', '', null);
        rows.push({ key: 'proponer', label: 'Proponer un tema', icon: 'idea', about: home.hint + '<br><br>El zapping traerá solo de eso, y tu tema quedará aquí para otra vez.',
            run: function () { proposeTopic(home, function () { backToGuide(home.id, 'proponer'); }); } });
        if (focus && focus.topic && !focus.own) add(topicKey(focus), '', focus);
        source.own().concat(source.choices()).forEach(function (choice) { add(topicKey(choice), choice.own ? 'Tus temas' : home.topics, choice); });
        if (source.found().length) rows.push({ key: 'cero', group: 'Opciones', label: 'Empezar de cero', icon: 'restart', about: 'Borra los canales que descubriste aquí y lo que aprendió de tus gustos.',
            run: function () { forgetSurprises(home); } });
        rows.push({ key: 'ia', group: 'Opciones', label: 'Ocultar IA', sw: store.noAI(), about: 'Se salta lo que YouTube o su autor dicen que está hecho con IA. Vale para Descubrir y Descubrir música.', run: toggleAI });
        return rows;
    }
    function topicKey(choice) { return !choice ? 'todo' : choice.own ? 'o:' + choice.name : choice.topic ? 'esto' : 'f:' + choice.family; }
    function listOptions() {
        return store.lists().map(function (list) {
            return { key: 'l:' + list.id, label: list.name, list: list, on: inList() && list.id === S.listId };
        }).concat(
            { key: 'crear', group: 'Opciones', label: 'Crear una lista', icon: 'add', about: 'Escribes de qué quieres ver canales y la app te los propone.', run: function () { createTopic('', function () { backToGuide('listas', 'crear'); }); } },
            { key: 'administrar', group: 'Opciones', label: 'Administrar mis listas', icon: 'pencil', about: 'Cambiar su orden y su nombre, ocultarlas, borrarlas y ordenar sus canales.', run: function () { openManager(); } });
    }
    function settingOptions() {
        return [
            { key: 'aspecto', label: 'Aspecto', icon: 'look', rows: lookRows },
            { key: 'hora', label: 'Cambio automático', icon: 'clock', rows: hourRows },
            { key: 'ayuda', label: 'Ayuda', icon: 'help', about: 'Qué hace cada tecla del control.', run: function () { openHelp(function () { backToGuide('ajustes', 'ayuda'); }); } },
            { key: 'salir', label: 'Salir', icon: 'exit', about: 'Cierra TubeLive.', run: exitApp }
        ];
    }

    /*
     * Tercera columna. Un canal tiene entry y de dónde salió: list con su lugar i, home, o hit si es algo que se encontró.
     * Lo demás tiene label, run y, si sirven, on, sw y tag. Con choices, sus opciones van en la cuarta.
     */
    function optionRows(option) {
        if (option.text) return finds[option.text] ? hitRows(finds[option.text]) : [];
        if (option.list) return channelRows(option.list);
        if (option.choice !== undefined) return foundRows(option.home, option.choice);
        return option.rows ? option.rows() : [];
    }
    function keyOf(entry) { return 'c:' + [entry.c, entry.m, entry.v].join('|'); }
    function channelRows(list) {
        return list.channels.map(function (entry, i) { return { key: keyOf(entry), entry: entry, list: list, i: i }; }).concat(
            { key: 'agregar', label: 'Agregar canales', run: function () { openSearch(list.id, guideAgain()); } },
            { key: 'editar', label: 'Editar esta lista', run: function () { openManager(list.id, 'actions', guideAgain()); } });
    }
    function foundRows(home, choice) {
        var rows = home.source.found().filter(function (entry) { return !choice || home.source.within(entry, choice); }).map(function (entry) {
            return { key: keyOf(entry), entry: entry, home: home };
        });
        if (choice && choice.own) rows.push({ key: 'quitar', label: 'Quitar este tema', run: function () {
            if (home.source.focused() === choice) home.source.focus(null);
            home.source.drop(choice);
            toast(choice.name + ' ya no está entre tus temas');
            backToGuide(home.id, 'proponer');
        } });
        return rows;
    }
    function hitRows(h) {
        var hits = hitsOf(h) || {};
        if (!hits.rows) return [];
        return [{ key: 'tipo', label: 'Mostrar', value: h.kinds[h.kind][1], choices: h.kinds.map(function (kind, k) {
            return { label: kind[1], on: k === h.kind, run: function () { h.kind = k; G.rowKey = ''; askHits(h); } };
        }) }].concat(hits.rows.map(function (r) { return { key: 'h:' + (r.id || r.channelId), entry: hitEntry(r), hit: r }; }));
    }
    function lookRows() {
        var auto = store.auto(), using = TL.themeIndex(store.theme());
        return TL.THEMES.map(function (t, k) {
            return { key: t.id, label: t.name, about: t.about, look: t, on: !auto.on && k === using,
                tag: !auto.on ? '' : t.id === auto.light ? 'De día' : t.id === auto.dark ? 'De noche' : '', run: function () { chooseTheme(t); } };
        });
    }
    function hourRows() {
        var auto = store.auto(), using = TL.THEMES[TL.themeIndex(store.theme())];
        function hour(key, label, from, to) {
            var choices = [];
            function add(h) {
                choices.push({ label: h + ':00', on: h === auto[key], run: function () { var change = {}; change[key] = h; store.setAuto(change); } });
            }
            for (var h = from; h <= to; h++) add(h);
            return { key: key, label: label, value: auto[key] + ':00', choices: choices };
        }
        return [{ key: 'auto', label: 'Claro de día y oscuro de noche', sw: auto.on, run: function () {
            store.setAuto(auto.on ? { on: false } : using.dark ? { on: true, dark: using.id } : { on: true, light: using.id });
            renderGuide();
        } }].concat(auto.on ? [hour('day', 'Claro desde las', 4, 12), hour('night', 'Oscuro desde las', 14, 23)] : []);
    }
    // Con el cambio automático, el elegido queda para el día o para la noche, según cómo sea.
    function chooseTheme(theme) {
        var auto = store.auto();
        if (!auto.on) store.setTheme(theme.id); else store.setAuto(theme.dark ? { dark: theme.id } : { light: theme.id });
        toast('Aspecto ' + theme.name + (!auto.on ? '' : ' desde las ' + (theme.dark ? auto.night : auto.day) + ':00'));
        renderGuide();
    }

    // ------------------------------------------- abrir el menú y volver a él

    function goTo(secId, optKey, col) {
        SECTIONS.forEach(function (s, k) { if (s.id === secId) G.sec = k; });
        G.optKey = optKey;
        G.rowKey = '';
        G.col = col;
    }
    // Se abre donde se está: en el canal de la lista o en lo que se está descubriendo.
    function openGuide() { if (W.on) backToGuide(W.on.id, ''); else openGuideAt(currentList().id, S.i); }
    function openGuideAt(listId, i) {
        var list = listById(listId);
        goTo('listas', 'l:' + listId, 2);
        G.opt = 1;  // si está oculta o ya no existe, la primera después de Favoritos
        if (list) {
            G.row = i;
            G.rowKey = list.channels[i] ? keyOf(list.channels[i]) : 'fin';
            warmSoon(list, i);
        }
        showGuide();
    }
    // A la segunda columna, en la opción de donde salió.
    function backToGuide(secId, optKey) {
        goTo(secId, optKey, 1);
        showGuide();
    }
    function showGuide(pick) {
        comeBack = null;
        G.vid = 0;
        G.pick = pick || '';
        G.bar = '';
        setMode('guide');
        renderGuide();
    }
    // Para volver al menú tal como está ahora. Si se puso un video de la última columna, al que se esté viendo entonces.
    function guideAgain() {
        var was = { col: G.col, sec: G.sec, opt: G.opt, row: G.row, optKey: G.optKey, rowKey: G.rowKey };
        return function () {
            Object.keys(was).forEach(function (k) { G[k] = was[k]; });
            showGuide(was.col === 3 ? S.videoId : '');
        };
    }
    function typeSearch() { openSearch(null, function () { backToGuide('buscar', 'escribir'); }); }
    // Busca algo, o muestra lo que ya se había encontrado hace poco.
    function openFound(text) {
        var h = finds[text];
        store.addSearch(text);
        if (!h || Date.now() - h.at > FRESH) h = finds[text] = newSearch(text, KINDS);
        goTo('buscar', 't:' + text, 2);
        askHits(h);
        showGuide();
    }

    // ---------------------------------------------------- dibujar el menú

    // Al moverse, el cursor cambia altiro. Lo demás, que depende de dónde quedó, espera a que se detenga.
    var guideTimer = null;
    function guideLater(ms) {
        clearTimeout(guideTimer);
        guideTimer = setTimeout(renderGuide, ms);
    }
    // Llegaron datos: al abrir el menú llegan de a muchos, y se dibujan juntos.
    function guideSoon() { if (S.mode === 'guide' && !guideTimer) guideLater(200); }
    function column(id) { return $(id).querySelector('.viewport'); }
    function how(col) { return G.col === col ? 'sel' : G.col > col ? 'open' : ''; }
    function spotOf(rows, key, otherwise) {
        for (var k = 0; k < rows.length; k++) if (rows[k].key === key) return k;
        return clamp(otherwise, 0, Math.max(0, rows.length - 1));
    }
    // Dónde parte la segunda columna y dónde la tercera: en lo que se está viendo o en lo que está puesto.
    function usualOption(sec) {
        return sec.wild ? topicKey(W.on === sec ? sec.source.focused() : null) : sec.id === 'listas' ? 'l:' + currentList().id : '';
    }
    function usualRow(option) {
        var at = 0;
        if (option.list) return !W.on && option.list.id === S.listId ? S.i : 0;
        if (option.text) return 1; // antes está qué mostrar
        G.rows.forEach(function (row, k) { if (row.on) at = k; });
        return at;
    }

    function renderGuide() {
        var sec = SECTIONS[G.sec], option, row, items = [], heading = '';
        clearTimeout(guideTimer);
        guideTimer = null;
        G.opts = sec.options();
        G.opt = spotOf(G.opts, G.optKey || usualOption(sec), G.optKey ? G.opt : 0);
        option = G.opts[G.opt];
        G.optKey = option.key;
        G.rows = optionRows(option);
        if (G.col > 1 && !G.rows.length && !option.text) G.col = 1;
        G.row = spotOf(G.rows, G.rowKey, G.rowKey ? G.row : usualRow(option));
        row = G.rows[G.row];
        G.rowKey = row ? row.key : '';
        TL.applyTheme(G.col > 1 && row && row.look ? row.look.id : TL.themeNow()); // un aspecto señalado se ve en todo el menú

        sync($('guide-sections'), SECTIONS.map(function (s, k) { return '<div class="sec" data-sec="' + k + '">' + TL.icon(s.icon) + '<span>' + esc(s.name) + '</span></div>'; }));
        mark($('guide-sections'), G.sec, how(0));

        fill($('guide-options').querySelector('.panel-head'), esc(sec.name));
        G.optAt = G.opts.map(function (o, k) {
            if ((o.group || '') !== heading) { heading = o.group || ''; items.push('<h3>' + esc(heading) + '</h3>'); }
            return items.push(plainRow(o, 'opt', k)) - 1;
        });
        paint(column('guide-options'), items, G.optAt[G.opt], how(1), G.optAt[G.opt]);

        renderRows(option);
        renderSide(option, row);
        clearTimeout(sideTimer);
        sideTimer = setTimeout(guideVideos, 250);
    }
    function plainRow(r, attr, k) {
        return '<div class="row' + (attr === 'row' && r.run && r.sw === undefined ? ' action' : '') + '" data-' + attr + '="' + k + '">' + (r.icon ? TL.icon(r.icon) : '') +
            '<span>' + esc(r.label) + '</span>' + (r.value ? '<small>' + esc(r.value) + '</small>' : '') + (r.on ? '<small><i class="check"></i></small>' : '') +
            (r.sw === undefined ? '' : '<i class="switch' + (r.sw ? ' on' : '') + '"></i>') + '</div>';
    }

    function renderRows(option) {
        var view = column('guide-rows'), rows = G.rows, h = option.text && finds[option.text], items = [], tuned = -1, about;
        fill($('guide-rows').querySelector('.panel-head'), esc(option.label));
        about = aboutOption(option);
        if (about) items.push('<p class="empty">' + about + '</p>');
        // Lo encontrado puede ser largo: se dibuja solo lo cercano.
        if (h && rows.length > 1) return paintMany(view, rows.length - 1, G.row - 1, how(2), function (k) { return entryRow(rows[k + 1], k + 1); }, [plainRow(rows[0], 'row', 0)]);
        G.rowAt = rows.map(function (row, k) {
            if (row.entry && S.cur && store.same(row.entry, S.cur)) tuned = items.length;
            return items.push(row.entry ? entryRow(row, k) : row.look ? '<div class="row act" data-row="' + k + '"><div><strong>' + esc(row.label) + '</strong><em>' + esc(row.about) + '</em></div>' +
                (row.tag ? '<small>' + row.tag + '</small>' : '') + (row.on ? '<small><i class="check"></i></small>' : '') + '</div>' : plainRow(row, 'row', k)) - 1;
        });
        paint(view, items, G.rowAt[G.row], how(2), tuned);
    }
    // Qué decir cuando la tercera columna no tiene canales.
    function aboutOption(option) {
        var h = option.text && finds[option.text], hits = h && hitsOf(h), inside;
        if (option.text) {
            return !h ? 'Pulsa OK para buscarlo en YouTube.' : !hits || !hits.rows ? 'Buscando…' : hits.rows.length ? ''
                : hits.failed ? 'YouTube no respondió. Espera un momento y vuelve a pulsar OK en la búsqueda.'
                    : h.kinds[h.kind][0] === 'live' ? 'Nadie está transmitiendo eso ahora.' : 'No encontré nada con eso. Prueba con otras palabras.';
        }
        if (option.list) return option.list.channels.length ? '' : option.list.fixed ? 'Aún no tienes favoritos. Mientras ves un canal, elige el corazón de arriba a la izquierda.'
            : 'Esta lista está vacía. Agrega los canales que quieras ver.';
        if (option.choice === undefined) return option.about || '';
        if (G.rows.length > (option.choice && option.choice.own ? 1 : 0)) return '';
        if (!option.choice) return option.home.about;
        inside = option.home.source.inside(option.choice);
        return 'Aquí quedarán los que descubras de ' + esc(option.label) + '.' + (!inside.length ? '' : '<br><br>' + esc(inside.slice(0, 6).join(' · ')) + (inside.length > 6 ? ' y ' + (inside.length - 6) + ' más' : ''));
    }
    function entryRow(row, k) {
        var entry = row.entry, r = row.hit, st, live, videos, last, line;
        if (r && r.id) return videoRow(r, 'row', k);
        st = r ? '' : status(entry);
        if (r) line = r.about || 'Canal';
        else if (row.home) line = entry.topic;
        else {
            live = liveOf(entry);
            videos = st === 'videos' && videosOf(entry);
            last = videos && videos[0];
            line = live && st === 'live' ? live.title : st === 'unknown' ? 'Consultando…'
                : last ? (last.when ? last.when.charAt(0).toUpperCase() + last.when.slice(1) + ' · ' : '') + last.title : videos ? 'Sin videos por ahora' : 'Últimos videos';
        }
        return '<div class="row ch ' + st + (S.cur && store.same(entry, S.cur) ? ' tuned' : '') + '" data-row="' + k + '">' + (row.list ? '<b>' + (row.i + 1) + '</b>' : '') + logo(entry, r && r.avatar) +
            '<div><strong>' + esc(entry.n) + '</strong><span>' + (st === 'live' ? '<i class="tag on-air">En vivo</i>' : '') + esc(line) + '</span></div></div>';
    }

    // Cuarta columna: lo que transmite el canal señalado y sus videos, o las opciones de la fila. Mientras se recorren las
    // dos primeras, qué se está viendo.
    function renderSide(option, row) {
        var side = $('guide-side'), view = column('guide-side'), here = (G.col > 1 && row) || {}, entry = here.entry, now = '', head = '', on;
        G.videos = entry ? offerOf(entry) || [] : here.choices || [];
        if (here.choices && G.col < 3) here.choices.forEach(function (c, k) { if (c.on) G.vid = k; });
        if (entry && G.pick) G.videos.forEach(function (v, k) { if (v.id === G.pick) G.vid = k; });
        G.vid = clamp(G.vid, 0, Math.max(0, G.videos.length - 1));
        if (entry && G.videos.length) G.pick = G.videos[G.vid].id;

        if (entry) head = here.hit && here.hit.id ? 'Más de ' + entry.n : status(entry) === 'live' ? 'En vivo y últimos videos' : 'Últimos videos';
        else if (here.choices) head = here.label;
        else if (here.look) now = barShot(here.look);
        else if (S.cur) {
            on = S.rec || (S.want && S.want.live ? S.want : liveOf(S.cur));
            now = '<h3>Estás viendo</h3><div class="osd-name">' + logo(S.cur) + '<span>' + esc(S.cur.n) + '</span></div>' + (on ? '<p>' + esc(on.title) + '</p>' : '');
        }
        fill(side.querySelector('.panel-head'), esc(head));
        put('guide-now', now);
        if (here.choices) paint(view, here.choices.map(function (c, k) { return plainRow({ label: c.label, on: c.on }, 'vid', k); }), G.vid, how(3), G.vid);
        else if (G.videos.length) paintVideos(view, G.videos, G.vid, G.col === 3, 'vid');
        else paint(view, !entry ? [] : ['<p class="empty">' + (!videosOf(entry) ? 'Consultando…' : (uploads[entry.c] || {}).failed ? 'YouTube no respondió. Espera un momento y vuelve a intentarlo.' : 'Este canal no tiene videos que se puedan ver aquí.') + '</p>'], -1, '');

        put('guide-foot', guideHint(option, here) + '<b>Volver</b> al video');
        if (G.col > 1) checkSoon();
    }
    // Cómo se ve la barra con un aspecto: es una copia de la que hay, achicada.
    function barShot(theme) {
        var image = S.cur && preview(S.cur);
        if (!G.bar) {
            renderOsd();
            G.bar = $('osd').innerHTML.replace(/ (id|data-button|data-card)="[^"]*"/g, '');
        }
        return '<div class="theme-shot"' + (image ? ' style="background-image:url(' + esc(image) + ')"' : '') + '><div class="theme-screen"><div class="osd ' + TL.themeClass(theme) + '">' + G.bar + '</div></div></div>';
    }
    function guideHint(option, here) {
        var sec = SECTIONS[G.sec], into = G.rows.length, keys = [];
        function key(name, what) { keys.push('<b>' + name + '</b> ' + what + ' &nbsp; '); }
        if (!G.col) {
            key('OK', sec.wild ? (W.on === sec ? 'seguir descubriendo' : 'empezar') : sec.id === 'buscar' ? 'escribir' : 'entrar');
            if (sec.run) key('&#9654;', sec.wild ? 'elegir de qué' : 'lo último que buscaste');
        } else if (G.col === 1) {
            key('OK', option.sw !== undefined ? (option.sw ? 'mostrarlo' : 'ocultarlo') : option.text ? (into ? 'ver lo encontrado' : 'buscar') : option.choice !== undefined ? 'descubrir esto' : option.list ? 'ver sus canales' : 'elegir');
            if (option.choice !== undefined && into) key('&#9654;', G.rows[0].entry ? 'lo que descubriste' : 'quitarlo');
            key('&#9664;', 'secciones');
        } else if (G.col === 2) {
            key('OK', here.entry ? (here.hit && here.hit.id ? 'ver este video' : 'ver este canal') : here.choices ? 'cambiar' : here.look ? 'usar este' : here.sw !== undefined ? (here.sw ? 'apagar' : 'encender') : 'elegir');
            if (here.entry) key('&#9654;', 'sus videos');
            key('&#9664;', sec.inside);
        } else {
            key('OK', here.choices ? 'elegir' : 'ver');
            if (here.entry) key('&#9654;', 'más del canal');
            key('&#9664;', here.choices ? 'dejarlo así' : 'atrás');
        }
        return keys.join('');
    }
    // Consulta los videos del canal señalado y, de a uno, los de los canales a la vista que no transmiten.
    var guideAsking = false;
    function guideVideos() {
        if (S.mode !== 'guide') return;
        var here = G.col > 1 && G.rows[G.row] && G.rows[G.row].entry;
        if (here && age(here.c) > FRESH) refresh(here.c, true); // el señalado no hace fila
        if (here && !uploads[here.c]) loadVideos(here, guideSoon);
        if (guideAsking) return;
        var next = null, near = 8;
        G.rows.forEach(function (row, k) {
            var far = Math.abs(k - G.row);
            if (far < near && row.list && !uploads[row.entry.c] && !asking[row.entry.c] && status(row.entry) === 'videos') { next = row.entry; near = far; }
        });
        if (!next) return;
        guideAsking = true;
        loadVideos(next, function () {
            guideAsking = false;
            guideVideos(); // sigue con el próximo, sin esperar a que se dibuje este
            guideSoon();
        });
    }

    // ---------------------------------------------------- recorrer el menú

    function guideKey(k) {
        var step = k === KEY.UP ? -1 : k === KEY.DOWN ? 1 : k === KEY.CH_UP ? -7 : k === KEY.CH_DOWN ? 7 : 0, ok = k === KEY.OK, option, row;
        if (!ok) opening = ''; // se arrepintió
        if (k === KEY.BACK || k === KEY.GUIDE || k === KEY.CH_LIST) return watch();
        if (step) return stepGuide(step);
        // Lo que sigue depende de lo que se ve: si el resto todavía no se dibujaba, ahora sí.
        if (guideTimer) renderGuide();
        option = G.opts[G.opt];
        row = G.rows[G.row];
        if (k === KEY.LEFT) {
            if (!G.col) return;
            G.col--;
        } else if (!ok && k !== KEY.RIGHT) return;
        else if (!G.col) {
            if (ok && SECTIONS[G.sec].run) return SECTIONS[G.sec].run();
            G.col = 1;
        } else if (G.col === 1) {
            if (option.run && (ok || (option.text && !row))) return option.run();
            if (!row) return;
            G.col = 2;
            if (row.list) warmSoon(row.list, row.i);
        } else if (G.col === 2) {
            if (!row) return;
            if (row.choices) G.col = 3;
            else if (ok) return row.run ? row.run() : pickRow(row);
            else if (row.entry && G.videos.length) G.col = 3;
            else return;
        } else if (row.choices) {
            if (!ok) return;
            row.choices[G.vid].run();
            G.col = 2;
        } else if (!ok) return openChannel(row.entry, guideAgain(), row.list, row.i);
        else return tryVideo(G.videos, G.vid, function (v, rest) { playRow(row, v, rest); });
        renderGuide();
    }
    function stepGuide(step) {
        var name = ['sec', 'opt', 'row', 'vid'][G.col], n = [SECTIONS, G.opts, G.rows, G.videos][G.col].length, was = G[name], option = G.opts[G.opt];
        var around = G.col < 3 && Math.abs(step) === 1 && !(G.col === 2 && option.text);
        G[name] = around ? (was + step + n) % (n || 1) : clamp(was + step, 0, Math.max(0, n - 1));
        if (G[name] === was) return;
        G.pick = '';
        if (G.col === 3) return renderSide(option, G.rows[G.row]);
        G.vid = 0;
        if (!G.col) {
            G.optKey = G.rowKey = '';
            mark($('guide-sections'), G.sec, 'sel');
            if (SECTIONS[G.sec].wild) warmSoon(SECTIONS[G.sec], 0);
        } else if (G.col === 1) {
            option = G.opts[G.opt];
            G.optKey = option.key;
            G.rowKey = '';
            point(column('guide-options'), G.optAt[G.opt], 'sel');
            if (option.list) warmSoon(option.list, 0);
        } else {
            G.rowKey = G.rows[G.row].key;
            if (G.rows[G.row].list) warmSoon(G.rows[G.row].list, G.row);
            if (option.text) {
                renderRows(option);
                moreHits(finds[option.text], G.row - 1);
            } else point(column('guide-rows'), G.rowAt[G.row], 'sel');
        }
        guideLater(130);
    }

    // Cambia al canal señalado. Si es el que se está viendo, solo cierra el menú.
    function watching(entry) { return S.cur && store.same(entry, S.cur) && (S.videoId || S.byChannel) && !(S.rec && liveOf(entry)); }
    function enter(entry, list, i) {
        var same = watching(entry);
        watch();
        if (!same) return tune(entry, list.id, i);
        leaveSurprises();
        S.listId = list.id;
        S.i = i;
        store.setLast(list.id, i);
    }
    function pickRow(row) {
        if (row.list) return enter(row.entry, row.list, row.i);
        if (row.hit && row.hit.id) return tryVideo(G.rows.map(function (r) { return r.hit || {}; }), G.row, function (v) { playRow(row, v); });
        if (watching(row.entry)) watch(); else playRow(row);
    }
    // v: el video que se eligió, y rest, los que siguen. Sin él, lo que el canal esté dando.
    function playRow(row, v, rest) {
        var back = guideAgain(), entry = row.entry;
        watch();
        if (row.home) revisit(row.home, entry, v, rest); else tune(entry, row.list ? row.list.id : null, row.i || 0, v, rest);
        if (v || row.hit) comeBack = back;
        // De uno recién encontrado todavía no se sabe nada: su logo y lo demás que transmite.
        if (row.hit && v && age(entry.c) > FRESH) refresh(entry.c, true, function () { if (S.cur === entry && barSeen()) renderOsd(); });
    }

    // -------------------------------------------------- menú de opciones

    // items: { label, run } y, si sirven, group (encabezado), tag (dato a la derecha) y on (el elegido).
    // reload: vuelve a pedir las opciones si llegan datos nuevos.
    var M = { items: [], i: 0, back: null, reload: null };

    function openMenu(title, items, back, note) {
        M = { items: items, i: 0, back: back, reload: null };
        items.forEach(function (it, k) { if (it.on) M.i = k; });
        $('menu-title').textContent = title;
        $('menu-note').textContent = note || '';
        setMode('menu');
        renderMenu();
    }
    function renderMenu() {
        var items = [], heading = '', at = 0;
        M.items.forEach(function (it, k) {
            if (it.group && it.group !== heading) { heading = it.group; items.push('<h3>' + esc(it.group) + '</h3>'); }
            if (k === M.i) at = items.length;
            items.push('<div class="row" data-item="' + k + '"><span>' + esc(it.label) + '</span>' +
                (it.tag ? '<small>' + esc(it.tag) + '</small>' : '') + (it.on ? '<small><i class="check"></i></small>' : '') + '</div>');
        });
        paint($('menu-items'), items, at, 'sel');
    }
    function reloadMenu() {
        if (S.mode !== 'menu' || !M.reload) return;
        var label = M.items[M.i].label;
        M.items = M.reload();
        M.i = 0;
        M.items.forEach(function (it, k) { if (it.label === label) M.i = k; });
        renderMenu();
    }
    function menuKey(k) {
        var n = M.items.length;
        if (k === KEY.UP || k === KEY.DOWN) M.i = (M.i + (k === KEY.UP ? -1 : 1) + n) % n;
        else if (k === KEY.CH_UP || k === KEY.CH_DOWN) M.i = clamp(M.i + (k === KEY.CH_UP ? -8 : 8), 0, n - 1);
        else if (k === KEY.OK) return M.items[M.i].run();
        else if (k === KEY.BACK || k === KEY.LEFT) return M.back();
        renderMenu();
    }

    function moveChannel(list, i, delta) {
        var to = store.move(list.id, i, delta);
        if (S.listId === list.id) {
            if (S.i === i) S.i = to;
            else if (S.i === to) S.i = i;
        }
        return to;
    }

    function removeChannel(list, i) {
        store.remove(list.id, list.channels[i]);
        if (S.listId === list.id && S.i >= i && S.i > 0) S.i--;
    }

    function chooseList(entry, back) {
        var items = [{ label: 'Una lista nueva', run: function () { createList(entry, back, back); } }];
        store.allLists().forEach(function (l) {
            var there = l.channels.some(function (e) { return store.same(e, entry) || (e.c === entry.c && !entry.m && !entry.v); });
            if (!l.fixed) items.push({
                group: 'Mis listas', label: l.name, tag: there ? 'Ya está' : '',
                run: function () {
                    if (!there) store.add(l.id, entry);
                    if (!there) liked(entry, 2);
                    toast(entry.n + (there ? ' ya estaba en ' : ' quedó en ') + l.name);
                    back();
                }
            });
        });
        openMenu('Agregar ' + entry.n + ' a', items, back);
    }

    function toggleFav(entry) {
        if (!entry) return;
        var list = listById(store.FAV);
        if (store.has(store.FAV, entry)) {
            list.channels.some(function (e, i) {
                if (store.same(e, entry)) { removeChannel(list, i); return true; }
                return false;
            });
            toast(entry.n + ' salió de favoritos');
        } else {
            store.add(store.FAV, entry);
            liked(entry, 2);
            toast(entry.n + ' está en favoritos');
        }
    }

    // ------------------------------------------ crear y cambiar listas

    var P = { ok: null, back: null };

    function openPrompt(label, value, ok, back, hint) {
        P = { ok: ok, back: back };
        $('prompt-label').textContent = label;
        $('prompt-hint').textContent = hint || 'Escribe el nombre y pulsa Listo. Volver cancela.';
        $('prompt-input').value = value;
        setMode('prompt');
        if (DROID) openKeys($('prompt-input'), value, 'Listo', true, null, ok); else $('prompt-input').focus();
    }

    // entry: canal con que parte, o null si queda vacío.
    function createList(entry, done, cancel) {
        openPrompt('Nombre de la lista nueva', '', function (name) {
            var id = store.createList(name);
            if (entry) { store.add(id, entry); toast(entry.n + ' está en ' + name); }
            done(id);
        }, cancel);
    }
    function renameList(list, back) {
        openPrompt('Nuevo nombre', list.name, function (name) { store.renameList(list.id, name); back(); }, back);
    }
    function confirmDelete(list, back, after) {
        openMenu('¿Eliminar ' + list.name + '?', [
            { label: 'Conservar', run: back },
            {
                label: 'Eliminar', run: function () {
                    store.deleteList(list.id);
                    if (S.listId === list.id) { S.listId = firstList().id; S.i = 0; }
                    toast('La lista ' + list.name + ' ya no está');
                    after();
                }
            }
        ], back);
    }
    function confirmRestore(list, back) {
        openMenu('¿Dejar ' + list.name + ' como venía?', [
            { label: 'Conservar mis cambios', run: back },
            {
                label: 'Dejarla como venía', run: function () {
                    store.restoreList(list.id);
                    if (S.listId === list.id) S.i = clamp(S.i, 0, listById(list.id).channels.length - 1);
                    back();
                }
            }
        ], back, 'Vuelven su nombre y sus canales originales.');
    }
    // ---------------------------------------------------- teclado en pantalla

    /*
     * Android TV no siempre abre su teclado sobre una página, y sin él no hay cómo escribir. Ahí la app
     * dibuja el suyo, que se recorre con las flechas. En Samsung se usa el de la TV.
     */
    var LETTERS = '1234567890qwertyuiopasdfghjklñzxcvbnm@.-'.split('');
    var PLAIN = 'aeiouAEIOUáéíóúÁÉÍÓÚ', ACCENTED = 'áéíóúÁÉÍÓÚaeiouAEIOU';
    // Cuatro filas de diez teclas y una quinta de cinco, el doble de anchas. col va siempre de 0 a 9.
    var K = { input: null, text: '', row: 2, col: 4, upper: false, name: false, done: '', change: null, ok: null };

    // name: es un nombre, que parte con mayúscula.
    function openKeys(input, text, done, name, change, ok) {
        K = { input: input, text: text, row: 2, col: 4, upper: name && !text, name: name, done: done, change: change, ok: ok };
        renderKeys();
    }
    function writing() { return !!DROID && (S.mode === 'prompt' || (S.mode === 'search' && Q.on === 'text')); }
    function keyAt() { return K.row < 4 ? K.row * 10 + K.col : 40 + (K.col >> 1); }
    function renderKeys() {
        var box = $(S.mode).querySelector('.keys');
        sync(box, LETTERS.map(function (c) { return K.upper ? c.toUpperCase() : c; })
            .concat('Mayús', 'Tilde', 'Espacio', 'Borrar', K.done).map(function (label, k) {
                return '<span class="key' + (k < 40 ? '' : ' wide') + '" data-key="' + k + '">' + label + '</span>';
            }));
        mark(box, keyAt(), writing() ? 'sel' : '');
        K.input.value = K.text || !K.input.placeholder ? K.text + (writing() ? '|' : '') : '';
    }
    function write(text) {
        if (text.length > (K.input.maxLength > 0 ? K.input.maxLength : 60)) return;
        K.upper = K.name && !text;
        K.text = text;
        renderKeys();
        if (K.change) K.change(text);
    }
    function erase() { write(K.text.slice(0, -1)); }
    function pressKey(at) {
        var last = PLAIN.indexOf(K.text.slice(-1));
        if (at < 40) return write(K.text + (K.upper ? LETTERS[at].toUpperCase() : LETTERS[at]));
        if (at === 40) { K.upper = !K.upper; return renderKeys(); }
        if (at === 41) {
            if (!K.text || last < 0) return toast('Primero la vocal y después la tilde');
            return write(K.text.slice(0, -1) + ACCENTED.charAt(last));
        }
        if (at === 42) return write(K.text + ' ');
        if (at === 43) return erase();
        if (K.text.trim()) K.ok(K.text.trim()); else toast('Escribe algo primero');
    }
    // aside: a dónde lleva ▶ desde el borde derecho, si hay algo ahí.
    function keysKey(k, aside) {
        var wide = K.row === 4;
        if (k >= 48 && k <= 57) return write(K.text + (k - 48));
        if (k === KEY.OK) return pressKey(keyAt());
        if (k === KEY.RIGHT && aside && K.col > (wide ? 7 : 8)) return aside();
        if (k === KEY.LEFT || k === KEY.RIGHT) K.col = (K.col + (k === KEY.LEFT ? -1 : 1) * (wide ? 2 : 1) + 10) % 10;
        else if (k === KEY.UP || k === KEY.DOWN) K.row = (K.row + (k === KEY.UP ? 4 : 1)) % 5;
        renderKeys();
    }

    // ----------------------------------------------------------- búsqueda

    var IDEAS = ['noticias de hoy', 'resumen del fútbol chileno', 'documentales en español', 'recetas chilenas', 'música en vivo', 'entrevistas', 'cámaras en vivo', 'dibujos animados'];
    var KINDS = [['all', 'Todo'], ['videos', 'Videos'], ['channels', 'Canales'], ['live', 'En vivo']];

    /*
     * Una búsqueda en YouTube: el texto, qué tipos se pueden pedir y cuál está elegido. found: tipo -> {rows, more,
     * failed}; rows es null mientras se consulta, y more, la clave de lo que sigue. Las que se hacen para ver algo se
     * muestran en el menú, y quedan en finds mientras la app esté abierta.
     */
    var finds = {};                 // texto -> búsqueda
    function newSearch(text, kinds) { return { text: text, at: Date.now(), kinds: kinds, kind: 0, found: {} }; }
    // Lo encontrado del tipo elegido, o undefined si todavía no se pide.
    function hitsOf(h) { return h.found[h.kinds[h.kind][0]]; }
    function askHits(h) {
        var kind = h.kinds[h.kind][0];
        if (hitsOf(h) && !hitsOf(h).failed) return;
        h.found[kind] = { rows: null };
        yt.explore(h.text, kind, function (err, rows, more) {
            h.found[kind] = { rows: rows || [], more: more, failed: !!err };
            if (S.mode === 'search' && h === Q.hits && !hits().length && Q.on === 'rows') Q.on = 'kinds';
            drawHits(h);
        });
        drawHits(h);
    }
    // Cerca del final, trae los siguientes. at: la fila señalada.
    function moreHits(h, at) {
        var now = h && hitsOf(h), more = now && now.more;
        if (!more || at < now.rows.length - 7) return;
        now.more = '';
        yt.nextPage(more, function (err, rows, next) {
            var seen = {};
            if (err) { now.more = more; return; } // se vuelve a pedir al seguir bajando
            now.rows.forEach(function (r) { seen[r.id || r.channelId] = true; });
            now.rows = now.rows.concat(rows.filter(function (r) { return !seen[r.id || r.channelId]; }));
            now.more = next;
            drawHits(h);
        });
    }
    function drawHits(h) { if (S.mode === 'guide') guideSoon(); else if (S.mode === 'search' && h === Q.hits) renderSearch(); }
    // saved: para guardarlo en una lista. Una transmisión se guarda con su título: así se reconoce entre las del canal.
    function hitEntry(r, saved) {
        var e = { n: r.channel, c: r.channelId };
        if (saved && r.id) { e.v = r.id; e.t = r.title; }
        return e;
    }

    /*
     * La pantalla donde se escribe. Mientras tanto, propone qué buscar. Si es para agregar canales a una lista, muestra ahí
     * mismo lo encontrado, y arriba se elige de qué tipo; si es para ver algo, sigue en el menú.
     *
     * target: la lista a la que se agregan. on: dónde está el foco: 'text' (escribiendo), 'kinds' (el tipo) o 'rows' (lo de
     * abajo). text: lo escrito. ideas: abajo se propone, en vez de mostrar lo encontrado, que está en hits.
     */
    var Q = { target: null, back: null, on: 'text', text: '', ideas: true, hints: [], hits: null, i: 0 };
    var hintTimer = null, kindTimer = null;

    function openSearch(listId, back) {
        Q = { target: listId, back: back, on: 'text', text: '', ideas: true, hints: [], hits: null, i: 0 };
        $('search-input').value = '';
        setMode('search');
        editText();
    }

    function editText() {
        Q.on = 'text';
        Q.i = 0;
        if (DROID) {
            Q.ideas = true;
            openKeys($('search-input'), Q.text, 'Buscar', false, textChanged, runSearch);
            hintSoon();
        } else $('search-input').focus();
        renderSearch();
    }
    // De escribir a lo que hay debajo.
    function leaveText() {
        Q.on = Q.ideas ? 'rows' : 'kinds';
        releaseInput();
        renderSearch();
    }
    function textChanged(text) {
        Q.text = text;
        Q.ideas = true;
        Q.i = 0;
        hintSoon();
        renderSearch();
    }
    function hintSoon() {
        var mine = Q, text = Q.text.trim();
        clearTimeout(hintTimer);
        if (!text) { Q.hints = []; return; }
        hintTimer = setTimeout(function () {
            yt.suggest(text, function (rows) {
                if (mine !== Q || text !== Q.text.trim()) return;
                Q.hints = rows.slice(0, 10);
                if (S.mode === 'search' && Q.ideas && Q.on === 'text') renderSearch();
            });
        }, 250);
    }
    // Qué se propone: cómo sigue lo escrito o, sin nada escrito, lo último que se buscó y algunas ideas.
    function ideas() {
        if (Q.text.trim()) return Q.hints;
        var recent = store.searches();
        return recent.concat(IDEAS.filter(function (t) { return recent.indexOf(t) < 0; }));
    }
    function hits() { return (Q.hits && hitsOf(Q.hits) || {}).rows || []; }
    function searchRows() { return Q.ideas ? ideas() : hits(); }

    function runSearch(text) {
        text = text.trim();
        if (!text) return;
        clearTimeout(hintTimer);
        if (!Q.target) return openFound(text);
        store.addSearch(text);
        Q.hits = newSearch(text, KINDS.slice(2));
        showHits();
        askHits(Q.hits);
    }
    function showHits() {
        Q.ideas = false;
        Q.on = 'rows';
        Q.i = 0;
        clearTimeout(hintTimer);
        $('search-input').value = Q.text = Q.hits.text;
        releaseInput();
        renderSearch();
    }
    function pickKind(k) {
        var h = Q.hits;
        h.kind = clamp(k, 0, h.kinds.length - 1);
        Q.i = 0;
        clearTimeout(kindTimer);
        if (!hitsOf(h)) kindTimer = setTimeout(function () { askHits(h); }, 350); // al pasar rápido por varios, solo se pide el último
        renderSearch();
    }

    function hitRow(r, k) {
        var added = store.has(Q.target, hitEntry(r, true)) ? 'Agregado' : '';
        if (r.id) return videoRow(r, 'hit', k, added);
        return '<div class="row ch" data-hit="' + k + '">' + logo(hitEntry(r), r.avatar) +
            '<div><strong>' + esc(r.channel) + '</strong><span>' + esc(r.about) + '</span></div><small>' + (added || 'Canal') + '</small></div>';
    }

    function renderSearch() {
        var box = $('search'), view = box.querySelector('.viewport'), list = Q.target && listById(Q.target), h = Q.hits;
        var rows = searchRows(), here = Q.on === 'rows', now = h && hitsOf(h) || {}, recent = store.searches().length, items = [], at = -1;
        fill(box.querySelector('.panel-head'), esc(list ? 'Agregar a ' + list.name : 'Buscar'));
        box.classList.toggle('ideas', Q.ideas);
        sync($('search-kinds'), Q.ideas ? [] : h.kinds.map(function (kind, k) {
            return '<div class="row" data-kind="' + k + '"><span>' + kind[1] + '</span></div>';
        }));
        mark($('search-kinds'), h ? h.kind : -1, Q.on === 'kinds' ? 'sel' : 'open');
        if (Q.ideas) {
            rows.forEach(function (text, k) {
                var group = Q.text.trim() ? '' : !k && recent ? 'Lo último que buscaste' : k === recent ? 'Ideas' : '';
                if (group) items.push('<h3>' + group + '</h3>');
                if (here && k === Q.i) at = items.length;
                items.push('<div class="row" data-hit="' + k + '"><span>' + esc(text) + '</span></div>');
            });
            paint(view, items, at, 'sel');
            if (DROID) renderKeys();
        } else if (rows.length) {
            paintMany(view, rows.length, Q.i, here ? 'sel' : '', function (k) { return hitRow(rows[k], k); });
        } else {
            paint(view, ['<p class="empty">' + (!now.rows ? 'Buscando…' : now.failed ? 'YouTube no respondió. Revisa la conexión de la TV y busca otra vez.'
                : h.kinds[h.kind][0] === 'live' ? 'Nadie está transmitiendo eso ahora.' : 'No encontré nada con eso. Prueba con otras palabras.') + '</p>'], -1, '');
        }
        fill(box.querySelector('.panel-foot'), (Q.on === 'text' ? (DROID ? (rows.length ? '<b>&#9654;</b> elegir de la lista' : '<b>OK</b> escribir') : '<b>&#9660;</b> ir a la lista')
            : Q.on === 'kinds' ? '<b>&#9664; &#9654;</b> qué mostrar &nbsp; <b>&#9660;</b> resultados &nbsp; <b>&#9650;</b> buscar otra cosa'
                : Q.ideas ? '<b>OK</b> buscar esto' + (DROID ? ' &nbsp; <b>&#9664;</b> teclado' : '')
                    : '<b>OK</b> agregar o quitar') + ' &nbsp; <b>Volver</b> salir');
    }
    function pickHit(r) {
        var entry = hitEntry(r, true), list = listById(Q.target);
        if (!store.has(Q.target, entry)) store.add(Q.target, entry);
        else list.channels.some(function (e, i) {
            if (store.same(e, entry)) { removeChannel(list, i); return true; }
            return false;
        });
        renderSearch();
    }

    function leaveSearch() {
        // Si se iba a buscar otra cosa, vuelve a lo que había.
        if (Q.hits && (Q.ideas || Q.on === 'text')) return showHits();
        clearTimeout(hintTimer);
        clearTimeout(kindTimer);
        Q.back();
    }

    function searchKey(k) {
        var rows = searchRows();
        if (k === KEY.BACK) return leaveSearch();
        if (Q.on === 'text') {
            if (DROID) return keysKey(k, rows.length && leaveText);
            return k === KEY.DOWN ? leaveText() : editText(); // el campo había perdido el foco
        }
        if (Q.on === 'kinds') {
            if (k === KEY.LEFT || k === KEY.RIGHT) return pickKind(Q.hits.kind + (k === KEY.LEFT ? -1 : 1));
            if (k === KEY.UP) return editText();
            if ((k === KEY.DOWN || k === KEY.OK) && rows.length) Q.on = 'rows';
            return renderSearch();
        }
        if (k === KEY.UP && !Q.i) { if (Q.ideas) return editText(); Q.on = 'kinds'; }
        else if (k === KEY.UP || k === KEY.DOWN) Q.i = clamp(Q.i + (k === KEY.UP ? -1 : 1), 0, Math.max(0, rows.length - 1));
        else if (k === KEY.CH_UP || k === KEY.CH_DOWN) Q.i = clamp(Q.i + (k === KEY.CH_UP ? -5 : 5), 0, Math.max(0, rows.length - 1));
        else if (k === KEY.LEFT && Q.ideas && DROID) Q.on = 'text';
        else if (k === KEY.OK && rows[Q.i]) return Q.ideas ? runSearch(rows[Q.i]) : pickHit(rows[Q.i]);
        if (!Q.ideas) moreHits(Q.hits, Q.i);
        renderSearch();
    }

    // -------------------------------------------------- ficha de un canal

    // A la izquierda: en vivo, últimos videos, programas (sus listas de reproducción) y opciones.
    var C = { entry: null, key: 'recent', col: 'tabs', row: 0, list: null, i: 0, back: null, bare: false };
    var programs = {};              // channelId -> [{id, name, count}]
    var programVideos = {};         // programId -> {until, failed, list}
    var tabTimer = null;


    // bare: solo videos, sin opciones. list e i dicen de qué lugar de qué lista viene el canal.
    function openChannel(entry, back, list, i, bare) {
        C = { entry: entry, key: 'recent', col: 'tabs', row: 0, list: list || null, i: i || 0, back: back, bare: !!bare };
        showChannel(C);
        if (!programs[entry.c]) {
            yt.programs(entry.c, function (err, rows) {
                if (!err) programs[entry.c] = rows;
                if (S.mode === 'channel') renderChannel();
            });
        }
    }
    function showChannel(state) {
        C = state;
        setMode('channel');
        renderChannel();
        loadTab(0);
    }

    function channelTabs() {
        var entry = C.entry, list = C.list, i = C.i, self = C;
        var again = function () { showChannel(self); };
        var lives = livesOf(entry);
        var tabs = [];
        if (lives.length) tabs.push({ key: 'live', name: 'En vivo ahora', count: lives.length, group: entry.n });
        tabs.push({ key: 'recent', name: 'Últimos videos', group: entry.n });
        (programs[entry.c] || []).forEach(function (p) {
            tabs.push({ key: p.id, name: p.name, count: p.count, group: 'Programas' });
        });
        if (C.bare) return tabs;
        function option(name, run) { tabs.push({ key: 'o:' + name, name: name, run: run, group: 'Opciones' }); }
        option(store.has(store.FAV, entry) ? 'Quitar de favoritos' : 'Agregar a favoritos', function () {
            toggleFav(entry);
            C.key = 'recent';
            renderChannel();
        });
        option('Agregar a otra lista', function () { chooseList(entry, again); });
        if (list) {
            if (i > 0) option('Subir un lugar', function () { openGuideAt(list.id, moveChannel(list, i, -1)); });
            if (i < list.channels.length - 1) option('Bajar un lugar', function () { openGuideAt(list.id, moveChannel(list, i, 1)); });
            option('Quitar de esta lista', function () { removeChannel(list, i); openGuideAt(list.id, i); });
        }
        return tabs;
    }
    // Videos de la pestaña elegida, o null si todavía se están consultando.
    function channelVideos() {
        if (C.key === 'recent') return allVideos(C.entry.c);
        if (C.key === 'live') return livesOf(C.entry).map(function (l) { return { id: l.id, title: l.title, viewers: l.viewers, live: true }; });
        if (!programVideos[C.key]) return null;
        var seen = {};
        return programVideos[C.key].list.filter(function (v) {
            if (seen[v.id]) return false;
            return (seen[v.id] = true);
        });
    }
    // Consulta la pestaña elegida. Al pasar rápido por varias, solo se pide la última.
    function loadTab(delay) {
        clearTimeout(tabTimer);
        tabTimer = setTimeout(function () {
            var id = C.entry.c, key = C.key;
            function done() { if (S.mode === 'channel') renderChannel(); }
            if (key === 'live' || key === 'recent') {
                if (age(id) > FRESH) refresh(id, true, done);
                if (key === 'recent') loadVideos(C.entry, done);
                return;
            }
            if (key.indexOf('o:') === 0) return;
            var known = programVideos[key];
            if (known && Date.now() < known.until) return;
            yt.programVideos(key, function (err, list) {
                programVideos[key] = {
                    until: Date.now() + (err ? MINUTE / 2 : 60 * MINUTE),
                    failed: !!err, list: list || (known ? known.list : [])
                };
                done();
            });
        }, delay);
    }
    function pickTab(tab) {
        if (!tab) return;
        C.key = tab.key;
        C.row = 0;
        loadTab(250);
    }

    function renderChannel() {
        var tabs = channelTabs();
        var at = 0, items = [], heading = '', html = '', spot = 0;
        tabs.forEach(function (t, k) { if (t.key === C.key) at = k; });
        C.key = tabs[at].key;
        tabs.forEach(function (t, k) {
            if (t.group !== heading) { heading = t.group; items.push('<h3>' + esc(heading) + '</h3>'); }
            if (k === at) spot = items.length;
            items.push('<div class="row" data-tab="' + k + '"><span>' + esc(t.name) + '</span>' +
                (t.count ? '<small>' + t.count + '</small>' : '') + '</div>');
        });
        paint($('channel-tabs'), items, spot, C.col === 'tabs' ? 'sel' : 'open');

        var right = $('channel-videos'), view = right.querySelector('.viewport');
        var tab = tabs[at], videos = tab.run ? [] : channelVideos();
        var n = videos ? videos.length : 0;
        C.row = clamp(C.row, 0, Math.max(0, n - 1));
        fill(right.querySelector('.panel-head'), esc(tab.run ? C.entry.n : tab.name));
        var failed = (C.key === 'recent' ? uploads[C.entry.c] : programVideos[C.key] || {}) || {};
        if (tab.run) html = '';
        else if (!videos) html = '<p class="empty">Consultando…</p>';
        else if (!n) html = '<p class="empty">' + (failed.failed ? 'YouTube no respondió. Espera un momento y vuelve a entrar.' : 'No hay videos que se puedan ver aquí.') + '</p>';
        if (n) paintVideos(view, videos, C.row, C.col === 'videos', 'video'); else paint(view, html ? [html] : [], -1, '');
        fill(right.querySelector('.panel-foot'), tab.run ? '<b>OK</b> elegir'
            : C.col === 'tabs' ? '<b>&#9654;</b> elegir un video &nbsp; <b>Volver</b> salir'
                : '<b>OK</b> ver &nbsp; <b>&#9664;</b> programas y opciones &nbsp; <b>Volver</b> salir');
        checkSoon();
    }

    function channelKey(k) {
        if (k !== KEY.OK) opening = ''; // se arrepintió
        if (k === KEY.BACK) { clearTimeout(tabTimer); return C.back(); }
        var tabs = channelTabs(), at = 0, videos;
        tabs.forEach(function (t, i) { if (t.key === C.key) at = i; });
        if (C.col === 'tabs') {
            if (k === KEY.UP || k === KEY.DOWN) pickTab(tabs[(at + (k === KEY.UP ? -1 : 1) + tabs.length) % tabs.length]);
            else if (k === KEY.LEFT) return C.back();
            else if (k === KEY.OK || k === KEY.RIGHT) {
                if (tabs[at].run) return k === KEY.OK ? tabs[at].run() : undefined;
                videos = channelVideos();
                if (videos && videos.length) C.col = 'videos';
            }
            return renderChannel();
        }
        videos = channelVideos() || [];
        if (k === KEY.UP || k === KEY.DOWN) C.row = (C.row + (k === KEY.UP ? -1 : 1) + videos.length) % (videos.length || 1);
        else if (k === KEY.CH_UP) C.row = clamp(C.row - 7, 0, videos.length - 1);
        else if (k === KEY.CH_DOWN) C.row = clamp(C.row + 7, 0, videos.length - 1);
        else if (k === KEY.LEFT) C.col = 'tabs';
        else if (k === KEY.OK && videos[C.row]) return tryVideo(videos, C.row, playFromChannel);
        renderChannel();
    }

    function playFromChannel(v, rest) {
        var state = C;
        setMode('watch');
        tune(C.entry, C.list && C.list.id, C.i, v, rest);
        comeBack = function () {
            comeBack = null;
            showChannel(state);
            // Si mientras tanto pasó a otro video del programa, dejar ese a la vista.
            (channelVideos() || []).forEach(function (x, i) { if (x.id === S.videoId) state.row = i; });
            renderChannel();
        };
    }

    // --------------------------------------------- propuesta de canales

    var N = { rows: null };         // propuesta en curso

    function createTopic(text, back) {
        openPrompt('¿De qué quieres ver canales?', text, function (topic) {
            openProposal(topic, null, back);
        }, back, 'Por ejemplo: Deportes - Tenis, cocina chilena o trenes. Pulsa Listo y buscaré canales para ti.');
    }

    // Con listId, propone canales que esa lista todavía no tiene.
    function openProposal(topic, listId, back) {
        if (N.cancel) N.cancel();
        var mine = N = { topic: topic, listId: listId, back: back, rows: null, row: 0, failed: false, blocked: [], progress: null };
        var list = listId && listById(listId);
        setMode('proposal');
        mine.cancel = TL.discover(topic, function (channelId) {
            return !!list && list.channels.some(function (e) { return e.c === channelId; });
        }, function (progress) {
            mine.progress = progress;
            if (S.mode === 'proposal' && mine === N) renderProposal();
        }, function (err, result) {
            mine.cancel = null;
            mine.failed = !!err;
            // Primero los que están en vivo; dentro de cada grupo, los mejores antes.
            mine.rows = err ? [] : result.channels.filter(function (r) { return r.live; })
                .concat(result.channels.filter(function (r) { return !r.live; }));
            mine.blocked = err ? [] : result.blocked;
            if (S.mode === 'proposal' && mine === N) renderProposal();
        });
    }

    function chosenOnes() { return N.rows.filter(function (r) { return r.on; }); }
    function proposalActions() {
        var again = function () { openProposal(N.topic, N.listId, N.back); };
        if (N.failed) return [{ label: 'Intentar de nuevo', run: again }];
        if (!N.rows.length) {
            if (N.listId) return [{ label: 'Volver', run: N.back }];
            return [
                { label: 'Escribir otro tema', run: function () { createTopic(N.topic, N.back); } },
                { label: 'Crear la lista vacía', run: function () { openGuideAt(store.createList(N.topic, N.topic), 0); } }
            ];
        }
        var n = chosenOnes().length, many = n + (n === 1 ? ' canal' : ' canales');
        return [{ label: N.listId ? 'Agregar ' + many : 'Guardar lista con ' + many, run: saveProposal }];
    }

    function saveProposal() {
        var chosen = chosenOnes();
        if (!chosen.length) return toast('Elige al menos un canal');
        var id = N.listId;
        // Lo ya consultado queda listo: así el primer cambio de canal es inmediato.
        chosen.forEach(function (r) {
            remember(r.entry.c, r.info);
            uploads[r.entry.c] = { ts: Date.now(), until: Date.now() + 60 * MINUTE, failed: false, list: r.uploads };
        });
        if (id) chosen.forEach(function (r) { store.add(id, r.entry); });
        else id = store.createList(N.topic, N.topic, chosen.map(function (r) { return r.entry; }));
        toast(N.listId ? 'Canales agregados' : 'Lista ' + N.topic + ' creada');
        if (N.listId) N.back(); else openGuideAt(id, 0);
    }

    function renderProposal() {
        var box = $('proposal'), view = box.querySelector('.viewport');
        var text = '', items = [], at = -1, p = N.progress;
        fill(box.querySelector('.panel-head'), esc(N.listId ? 'Más canales para ' + listById(N.listId).name : N.topic));
        if (!N.rows) {
            text = !p || p.step === 'search' ? 'Buscando canales que hablen de esto…'
                : 'Revisando ' + p.done + ' de ' + p.total + ' canales: que hablen del tema, sigan activos y se puedan ver aquí';
            var part = !p ? 0 : p.step === 'search' ? 25 * p.done / p.total : 25 + 75 * p.done / (p.total || 1);
            items.push('<div class="bar"><i style="width:' + Math.round(part) + '%"></i></div>');
            if (p && p.found && p.step === 'check') items.push('<p class="empty">' + p.found + (p.found === 1 ? ' canal encontrado' : ' canales encontrados') + '</p>');
        } else {
            var lives = N.rows.filter(function (r) { return r.live; }).length;
            if (N.failed) text = 'YouTube no respondió. Revisa la conexión de la TV e intenta otra vez.';
            else if (!N.rows.length) text = 'No encontré canales activos ' + (N.listId ? 'nuevos ' : '') + 'sobre esto. Prueba con otra palabra o algo más general.';
            else {
                text = 'Encontré ' + N.rows.length + (N.rows.length === 1 ? ' canal' : ' canales') + ', ' + (lives ? lives + ' en vivo ahora' : 'ninguno en vivo en este momento') + '.' +
                    (N.blocked.length ? ' No se dejan ver fuera de YouTube: ' + N.blocked.join(', ') + '.' : '');
            }
            var acts = proposalActions();
            N.row = clamp(N.row, 0, acts.length + N.rows.length - 1);
            acts.forEach(function (a, k) {
                if (k === N.row) at = items.length;
                items.push('<div class="row action" data-pick="' + k + '"><span>' + esc(a.label) + '</span></div>');
            });
            var heading = '';
            N.rows.forEach(function (r, k) {
                var group = r.live ? 'En vivo ahora' : 'Con videos para ver cuando quieras';
                if (group !== heading) { heading = group; items.push('<h3>' + group + '</h3>'); }
                k += acts.length;
                if (k === N.row) at = items.length;
                var v = r.live || r.latest;
                items.push('<div class="row ch' + (r.on ? '' : ' off') + '" data-pick="' + k + '">' +
                    '<b>' + (r.on ? '<i class="check"></i>' : '') + '</b>' + logo(r.entry, r.info.avatar) +
                    '<div><strong>' + esc(r.entry.n) + '</strong><span>' + esc(v ? v.title : '') + '</span></div>' +
                    '<small>' + (r.live ? '<b class="tag on-air">En vivo</b>' : esc(v ? v.when : '')) + '</small></div>');
            });
        }
        put('proposal-text', esc(text));
        paint(view, items, at, 'sel');
        fill(box.querySelector('.panel-foot'), !N.rows || !N.rows.length ? '<b>Volver</b> cancelar'
            : N.row ? '<b>OK</b> incluir o quitar &nbsp; <b>&#9654;</b> ver sus videos &nbsp; <b>Volver</b> cancelar'
                : '<b>OK</b> guardar &nbsp; <b>&#9660;</b> revisar los canales &nbsp; <b>Volver</b> cancelar');
    }

    function proposalKey(k) {
        if (k === KEY.BACK) {
            if (N.cancel) N.cancel();
            return N.back();
        }
        if (!N.rows) return;
        var acts = proposalActions(), n = acts.length + N.rows.length;
        var row = N.rows[N.row - acts.length], mine = N;
        if (k === KEY.UP) N.row = (N.row - 1 + n) % n;
        else if (k === KEY.DOWN) N.row = (N.row + 1) % n;
        else if (k === KEY.CH_UP) N.row = clamp(N.row - 6, 0, n - 1);
        else if (k === KEY.CH_DOWN) N.row = clamp(N.row + 6, 0, n - 1);
        else if (k === KEY.OK) {
            if (!row) return acts[N.row].run();
            row.on = !row.on;
        } else if (k === KEY.RIGHT && row) {
            return openChannel(row.entry, function () { N = mine; setMode('proposal'); renderProposal(); }, null, 0, true);
        }
        renderProposal();
    }

    // ------------------------------------------ administrador de listas

    // Tres columnas: las listas, qué se puede hacer con la señalada y sus canales.
    // col: 'lists', 'actions' o 'channels'. moving: 'list' o 'channel' mientras ▲ ▼ lo cambian de lugar.
    var A = { col: 'lists', row: 0, act: 0, ch: 0, moving: '', back: null };

    function managerRows() { return [{ label: 'Crear una lista', create: true }].concat(store.allLists()); }

    function openManager(listId, col, back) {
        if (back || !listId) { // recién abierto; si no, vuelve de una de sus acciones
            A.back = back || function () { backToGuide('listas', 'administrar'); };
            A.act = 0;
        }
        A.col = col || 'lists';
        A.moving = '';
        A.ch = 0;
        pointList(listId || S.listId);
        setMode('manager');
        renderManager();
    }
    function pointList(listId) {
        A.row = 1;
        managerRows().forEach(function (r, k) { if (r.id === listId) A.row = k; });
    }

    // Lo que se puede hacer con una lista. Es igual para todas; solo cambia cómo deshacerse de ella.
    function managerActions(list) {
        var acts = [], row = A.row;
        function here() { openManager(list.id, 'actions'); }
        function act(icon, label, about, run) { acts.push({ icon: icon, label: label, about: about, run: run }); }
        if (list.create) {
            here = function () { openManager(null, 'actions', A.back); A.row = row; renderManager(); };
            act('idea', 'Con sugerencias', 'Escribes de qué, y la app propone canales', function () { createTopic('', here); });
            act('add', 'Vacía', 'Le pones nombre y tú agregas los canales', function () {
                createList(null, function (id) { A.act = 2; openManager(id, 'actions'); }, here); // en Agregar canales
            });
            return acts;
        }
        var hidden = store.hidden(list.id);
        if (!list.fixed) {
            act('move', 'Cambiar de lugar', 'Subirla o bajarla en el menú', function () { A.col = 'lists'; A.moving = 'list'; renderManager(); });
            act(hidden ? 'eye' : 'eyeOff', hidden ? 'Mostrar' : 'Ocultar', hidden ? 'Volver a ponerla en el menú' : 'Sacarla del menú, sin borrarla', function () {
                var others = store.lists().filter(function (l) { return l.id !== list.id && l.channels.length; });
                if (!hidden && !others.length) return toast('Deja al menos una lista a la vista');
                store.setHidden(list.id, !hidden);
                renderManager();
            });
        }
        act('add', 'Agregar canales', 'Buscarlos por nombre o por lo que transmiten', function () { openSearch(list.id, here); });
        if (list.fixed) return acts;
        act('idea', 'Sugerir canales', 'La app busca otros que hablen de lo mismo', function () { openProposal(list.topic || list.name, list.id, here); });
        act('pencil', 'Cambiar nombre', 'Como quieres verla en el menú', function () { renameList(list, here); });
        if (list.own) act('trash', 'Eliminar', 'Borrarla con todos sus canales', function () {
            confirmDelete(list, here, function () { openManager(); });
        });
        else if (list.edited) act('restart', 'Dejarla como venía', 'Deshacer tus cambios', function () { confirmRestore(list, here); });
        return acts;
    }
    function channelMenu(list, i) {
        var entry = list.channels[i];
        function back() { openManager(list.id, 'channels'); A.ch = i; renderManager(); }
        openMenu(entry.n, [
            { label: 'Cambiar de lugar', run: function () { back(); A.moving = 'channel'; renderManager(); } },
            { label: 'Quitar de ' + list.name, run: function () { removeChannel(list, i); back(); } },
            { label: 'Ver ahora', run: function () { watch(); tune(entry, list.id, i); } }
        ], back);
    }

    function renderManager() {
        var rows = managerRows();
        A.row = clamp(A.row, 0, rows.length - 1);
        var list = rows[A.row], acts = managerActions(list), channels = list.channels || [], items;
        if (A.col === 'channels' && !channels.length) A.col = 'actions';
        A.act = clamp(A.act, 0, acts.length - 1);
        A.ch = clamp(A.ch, 0, Math.max(0, channels.length - 1));
        function how(col) { return A.col === col ? 'sel' : col === 'lists' ? 'open' : ''; }
        function grabbed(what, on) { return on && A.moving === what ? '<small class="grab">' + TL.icon('move') + '</small>' : ''; }

        paint($('manager-lists').querySelector('.viewport'), rows.map(function (r, k) {
            var hidden = !r.create && store.hidden(r.id), on = k === A.row;
            return '<div class="row' + (r.create ? ' action' : '') + (hidden ? ' off' : '') + '" data-manage="' + k + '">' +
                '<span>' + esc(r.label || r.name) + '</span>' + (grabbed('list', on) || (r.create ? '' : '<small>' + (hidden ? TL.icon('eyeOff') : r.channels.length) + '</small>')) + '</div>';
        }), A.row, how('lists'));

        var box = $('manager-actions');
        fill(box.querySelector('.panel-head'), esc(list.label || list.name));
        put('manager-about', list.create ? '¿Cómo quieres partir?'
            : channels.length + (channels.length === 1 ? ' canal' : ' canales') + (store.hidden(list.id) ? ' · Oculta' : '') + (list.edited ? ' · Con cambios tuyos' : ''));
        sync($('manager-acts'), acts.map(function (a, k) {
            return '<div class="row act" data-act="' + k + '">' + TL.icon(a.icon) +
                '<div><strong>' + esc(a.label) + '</strong><em>' + esc(a.about) + '</em></div></div>';
        }));
        mark($('manager-acts'), A.act, how('actions'));

        box = $('manager-channels');
        fill(box.querySelector('.panel-head'), list.create ? '' : 'Canales');
        items = channels.map(function (entry, k) {
            return '<div class="row ch" data-mch="' + k + '"><b>' + (k + 1) + '</b>' + logo(entry) +
                '<div><strong>' + esc(entry.n) + '</strong></div>' + grabbed('channel', k === A.ch) + '</div>';
        });
        if (!items.length && !list.create) items.push('<p class="empty">Todavía no tiene canales.</p>');
        paint(box.querySelector('.viewport'), items, A.ch, how('channels'));

        fill($('manager').querySelector('.panel-foot'), A.moving ? '<b>&#9650; &#9660;</b> mover &nbsp; <b>OK</b> dejar aquí'
            : A.col === 'lists' ? '<b>OK</b> qué hacer con ella &nbsp; <b>Volver</b> al menú'
                : A.col === 'actions' ? '<b>OK</b> elegir &nbsp; ' + (channels.length ? '<b>&#9654;</b> sus canales &nbsp; ' : '') + '<b>&#9664;</b> listas'
                    : '<b>OK</b> mover o quitar &nbsp; <b>&#9664;</b> atrás');
    }

    function managerKey(k) {
        var rows = managerRows(), list = rows[A.row], acts = managerActions(list), channels = list.channels || [];
        var step = k === KEY.UP ? -1 : k === KEY.DOWN ? 1 : k === KEY.CH_UP ? -6 : k === KEY.CH_DOWN ? 6 : 0;
        function go(at, n) { return Math.abs(step) === 1 ? (at + step + n) % n : clamp(at + step, 0, n - 1); }
        if (A.moving) {
            if (!step) A.moving = ''; // OK, Volver o ◀ ▶ lo dejan donde está
            else if (A.moving === 'list') { store.moveList(list.id, step); pointList(list.id); }
            else A.ch = moveChannel(list, A.ch, Math.abs(step) === 1 ? step : 0);
        } else if (k === KEY.BACK || k === KEY.LEFT) {
            if (A.col === 'lists') return A.back();
            A.col = A.col === 'channels' ? 'actions' : 'lists';
        } else if (A.col === 'lists') {
            if (step) { A.row = go(A.row, rows.length); A.act = A.ch = 0; }
            else if (k === KEY.OK || k === KEY.RIGHT) A.col = 'actions';
        } else if (A.col === 'actions') {
            if (step) A.act = go(A.act, acts.length);
            else if (k === KEY.OK) return acts[A.act].run();
            else if (k === KEY.RIGHT && channels.length) A.col = 'channels';
        } else {
            if (step) A.ch = go(A.ch, channels.length);
            else if (k === KEY.OK) return channelMenu(list, A.ch);
        }
        renderManager();
    }
    // ------------------------------------------------------------- ayuda

    var closeHelp = null;

    // back: a dónde vuelve. Sin él, es la bienvenida.
    function openHelp(back) {
        var rows = [
            ['CH &#9650; &#9660;', 'Cambiar de canal dentro de la lista'],
            ['Flechas', 'Mostrar la barra y recorrerla. Arriba a la izquierda, la lista y favoritos'],
            ['OK', 'Mostrar la barra y elegir'],
            ['Volver', 'En la barra, ir a la línea de tiempo y después ocultarla. Sin ella, abrir el menú'],
            ['0 – 9', 'Ir directo a un número de canal de la lista'],
            ['<i class="k red"></i>', 'Guardar o quitar de favoritos'],
            ['<i class="k green"></i>', 'Buscar videos y canales'],
            ['<i class="k yellow"></i>', 'Agregar este canal a una lista'],
            ['<i class="k blue"></i>', 'Volver al canal anterior']
        ];
        if (NO_CH) rows = [
            ['&#9650; &#9660;', 'Cambiar de canal dentro de la lista'],
            ['&#9664; &#9654; u OK', 'Entrar a la barra del canal'],
            ['En la barra', 'Las flechas la recorren. Arriba a la izquierda, la lista y favoritos'],
            ['Volver', 'En la barra, ir a la línea de tiempo y después ocultarla. Sin ella, abrir el menú'],
            ['En el menú', 'Buscar, descubrir canales y música, y elegir o cambiar tus listas']
        ];
        closeHelp = back || function () { watch(); showOsd(true); };
        $('help').innerHTML = '<div class="card"><h2>Tu control remoto</h2>' + rows.map(function (r) {
            return '<div class="help-row"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>';
        }).join('') + '<div class="panel-foot">' + (back ? '<b>Volver</b> al menú' : '<b>OK</b> empezar a ver') + '</div></div>';
        setMode('help');
    }

    // ------------------------------------------------------------ teclado

    function exitApp() {
        if (DROID) return DROID.exit();
        try { window.tizen.application.getCurrentApplication().exit(); return; } catch (e) { }
        if (history.length > 1) history.go(1 - history.length);
        else toast('Usa el botón Home del control para salir');
    }

    function watchKey(k) {
        var seen;
        if (NO_CH && (k === KEY.UP || k === KEY.DOWN)) return zap(k === KEY.UP ? 1 : -1);
        switch (k) {
            case KEY.CH_UP: return zap(1);
            case KEY.CH_DOWN: return zap(-1);
            case KEY.UP: case KEY.DOWN: case KEY.LEFT: case KEY.RIGHT:
                // Con la barra a la vista, las flechas ya la recorren. Si no, solo la muestran.
                seen = barSeen() && barVideos().length && !NO_CH;
                openControls();
                return seen ? controlsKey(k) : undefined;
            case KEY.REWIND: openControls(); X.on = 'line'; return scrub(-1, 30);
            case KEY.FORWARD: openControls(); X.on = 'line'; return scrub(1, 30);
            case KEY.OK: case KEY.INFO: return openControls();
            case KEY.CH_LIST: case KEY.GUIDE: return openGuide();
            case KEY.CAPTION: if (!S.videoId) return; X.key = 'captions'; return openCaptions();
            case KEY.BLUE: case KEY.PREV_CH: return backToPrevious();
            case KEY.RED: toggleFav(S.cur); return showOsd(true);
            case KEY.GREEN: return openSearch(null, watch);
            case KEY.YELLOW: return chooseList(S.cur, watch);
            case KEY.PLAY_PAUSE: openControls('buttons'); return player.toggle();
            case KEY.PLAY: return player.play();
            case KEY.PAUSE: case KEY.STOP: openControls('buttons'); return player.pause();
            case KEY.BACK: return (barSeen() ? stepOut : comeBack || openGuide)();
        }
        if (k >= 48 && k <= 57) dial(k - 48);
    }
    function onKey(ev) {
        var k = ev.keyCode;
        var input = document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement : null;
        var keys = writing(), letter = keys && ev.key && (ev.key.length === 1 ? ev.key : k === 8 && 'borrar'); // de un teclado de verdad
        if (k === KEY.ESC) k = KEY.BACK;
        if (k === KEY.PAGE_UP) k = KEY.CH_UP;
        if (k === KEY.PAGE_DOWN) k = KEY.CH_DOWN;
        if (k === KEY.SPACE && !input) k = KEY.PLAY_PAUSE;

        player.restoreSound();
        touched = Date.now();
        if (letter) {
            ev.preventDefault();
            return k === 8 ? erase() : write(K.text + letter);
        }

        if (input) {
            var accept = k === KEY.OK || k === KEY.IME_DONE;
            var cancel = k === KEY.BACK || k === KEY.IME_CANCEL;
            var down = k === KEY.DOWN;
            if (!accept && !cancel && !down) return; // que escriba tranquilo
            ev.preventDefault();
            if (S.mode === 'prompt') {
                var name = input.value.trim();
                if (accept && name) P.ok(name);
                else if (cancel) P.back();
            } else if (S.mode === 'search') {
                if (accept) runSearch(input.value);
                else if (down || k === KEY.IME_CANCEL) leaveText();
                else leaveSearch();
            }
            return;
        }

        if (k === KEY.OK && ev.repeat && !(keys && keyAt() === 43)) return; // Borrar sí se puede mantener
        ev.preventDefault();
        // Con la pantalla apagada, cualquier tecla solo la enciende.
        if (S.mode === 'dark') { if (!ev.repeat) { watch(); showOsd(true); } return; }
        switch (S.mode) {
            case 'watch': return watchKey(k);
            case 'controls': return controlsKey(k);
            case 'picker': return pickerKey(k);
            case 'guide': return guideKey(k);
            case 'channel': return channelKey(k);
            case 'manager': return managerKey(k);
            case 'proposal': return proposalKey(k);
            case 'menu': return menuKey(k);
            case 'search': return searchKey(k);
            case 'prompt': return keys && k !== KEY.BACK ? keysKey(k) : P.back();
            case 'help':
                if (k === KEY.OK || k === KEY.BACK) { store.setHelpSeen(); closeHelp(); }
        }
    }

    // Clics: sirven para probar en el computador y para controles con puntero.
    function onClick(ev) {
        player.restoreSound();
        if (S.mode === 'dark') { watch(); return showOsd(true); }
        var el = ev.target;
        while (el && el !== document.body && !(el.dataset && Object.keys(el.dataset).length)) el = el.parentNode;
        if (!el || el === document.body) {
            if (S.mode === 'watch') openControls(); else if (S.mode === 'controls' || S.mode === 'picker') watch();
            return;
        }
        var d = el.dataset;
        if (S.mode === 'watch') openControls();
        if (S.mode === 'picker' && d.choice === undefined) return backToTop();
        if (d.sec !== undefined) { G.col = 0; G.sec = +d.sec; G.optKey = G.rowKey = ''; renderGuide(); guideKey(KEY.OK); }
        else if (d.opt !== undefined) { G.col = 1; G.optKey = G.opts[+d.opt].key; G.rowKey = ''; renderGuide(); guideKey(KEY.OK); }
        else if (d.row !== undefined) { G.col = 2; G.rowKey = G.rows[+d.row].key; renderGuide(); guideKey(KEY.OK); }
        else if (d.vid !== undefined) { G.col = 3; G.vid = +d.vid; G.pick = ''; guideKey(KEY.OK); }
        else if (d.choice !== undefined) { L.key = d.choice; pickerKey(KEY.OK); }
        else if (d.button !== undefined) { X.on = el.parentNode === $('quick') ? 'top' : 'buttons'; X.key = d.button; controlsKey(KEY.OK); }
        else if (d.card !== undefined) { X.on = 'videos'; V.i = +d.card; V.pick = ''; controlsKey(KEY.OK); }
        else if (d.tab !== undefined) { C.col = 'tabs'; pickTab(channelTabs()[+d.tab]); channelKey(KEY.OK); }
        else if (d.video !== undefined) { C.col = 'videos'; C.row = +d.video; channelKey(KEY.OK); }
        else if (d.manage !== undefined) { A.col = 'lists'; A.row = +d.manage; A.act = A.ch = 0; managerKey(KEY.OK); }
        else if (d.act !== undefined) { A.col = 'actions'; A.act = +d.act; managerKey(KEY.OK); }
        else if (d.mch !== undefined) { A.col = 'channels'; A.ch = +d.mch; managerKey(KEY.OK); }
        else if (d.pick !== undefined) { N.row = +d.pick; proposalKey(KEY.OK); }
        else if (d.item !== undefined) { M.i = +d.item; menuKey(KEY.OK); }
        else if (d.hit !== undefined) { releaseInput(); Q.on = 'rows'; Q.i = +d.hit; searchKey(KEY.OK); }
        else if (d.kind !== undefined) { releaseInput(); Q.on = 'kinds'; pickKind(+d.kind); }
        else if (d.key !== undefined) { if (S.mode === 'search') Q.on = 'text'; K.row = Math.min(4, Math.floor(d.key / 10)); K.col = d.key < 40 ? d.key % 10 : (d.key - 40) * 2; pressKey(+d.key); }
    }

    // ----------------------------------------------------------- arranque

    // Evento atrasado del canal anterior: llega cuando el usuario ya cambió.
    function stale(videoId) {
        return !S.byChannel && (!S.videoId || (!!videoId && videoId !== S.videoId));
    }

    player.init({
        playing: function (videoId) {
            if (stale(videoId)) return;
            var fresh = S.started !== S.videoId || S.byChannel;
            S.started = S.videoId;
            S.paused = false;
            S.tries = 0;
            if (DROID) DROID.awake(true);
            if (S.rate !== 1) player.setRate(S.rate); // un reproductor nuevo parte en 1×
            if (TL.zapStart) { TL.lastZapMs = Date.now() - TL.zapStart; TL.zapStart = 0; }
            hidePoster();
            hideNotice();
            // Al reanudar o saltar dentro del mismo video, la barra no reaparece si ya se ocultó.
            if (fresh || S.mode === 'controls') showOsd(true);
            if (S.mode === 'guide') renderGuide();
            if (fresh) loadBar(1500);
            if (fresh && surprising()) meet();
            if (fresh) { if (W.on) W.on.source.prepare(); else preloadNear(); }
        },
        paused: function () { S.paused = true; if (DROID) DROID.awake(false); showOsd(false); },
        ended: function () {
            if (!S.cur || !S.videoId) return;
            var token = S.token, finished = S.videoId, video = !!S.rec;
            if (video) { done[finished] = true; delete resume[finished]; delete drift[finished]; }
            if (surprising()) return followSurprise(S.item.home, true);
            playNextChosen(function () {
                if (video) return playLatest(token);
                refresh(S.cur.c, true, function () {
                    if (token !== S.token) return;
                    var next = liveOf(S.cur);
                    if (next && next.id !== finished) playLive(next); else playLatest(token);
                });
            });
        },
        error: function (code, videoId) {
            if (stale(videoId)) return;
            if (code === 153) {
                hidePoster();
                return showNotice('YouTube rechazó el reproductor', 'No recibió el origen de la app (error 153). Cierra y vuelve a abrir TubeLive.');
            }
            if (!S.videoId) return noSignal();
            // 100: ya no existe. 101 y 150: el dueño no permite verlo en otras apps. Probar otra señal del canal.
            unplayable(code);
        },
        captions: reloadMenu,
        quality: function () { reloadMenu(); if (barSeen()) renderButtons(); },
        edge: store.saveEdge,
        muted: function (yes) {
            if (yes) toast('Sin sonido. Pulsa cualquier tecla para activarlo.', true);
            else show('toast', false);
        }
    }, store.loadEdges());

    var hooks = {
        // Los que ya están en una lista no son un descubrimiento.
        skip: function (channelId, videoId) {
            return !!blocked[videoId] || store.allLists().some(function (l) { return l.channels.some(function (e) { return e.c === channelId; }); });
        },
        note: note,
        ready: function (item) {
            new Image().src = yt.still(item.v.id);
            if (item.v.live && !player.knows(item.v.id)) yt.began(item.v.id, function (began) { if (began) player.hint(item.v.id, began); });
        }
    };
    WILDS.forEach(function (home) { home.source.init(hooks); });

    // Estas teclas no existen en todos los controles: si la TV no las conoce, se ignoran.
    ['ChannelList', 'PreviousChannel', 'Guide', 'Info', 'Caption', 'MediaStop', 'MediaRewind', 'MediaFastForward'].forEach(function (name) {
        try { window.tizen.tvinputdevice.registerKey(name); } catch (e) { }
    });

    if (DROID) {
        TL.press = function (k, repeat) { onKey({ keyCode: k, repeat: repeat, preventDefault: function () { } }); };
        TL.sleep = leave;
        TL.wake = comeHome;
        document.documentElement.classList.add('droid');
        // El campo solo muestra lo escrito con el teclado de la app: sin foco, el de Android no aparece.
        ['search-input', 'prompt-input'].forEach(function (id) { $(id).readOnly = true; $(id).disabled = true; });
    } else $('search-input').addEventListener('input', function () { textChanged(this.value); });

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick);
    // Si el iframe de YouTube se queda con el foco, el control deja de llegar a la app.
    setInterval(function () {
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') releaseInput();
    }, 400);

    player.setCaptions(store.captions());
    player.setQuality(store.quality());
    placeTop();
    window.addEventListener('resize', placeTop);
    setInterval(function () { if (S.mode !== 'guide') TL.applyTheme(TL.themeNow()); }, 20000);
    setInterval(function () { if (!$('osd').classList.contains('hidden')) renderLine(); }, 500);
    setInterval(followChannel, 3 * MINUTE);
    setInterval(function () { if (!document.hidden && !W.on) warmList(currentList(), S.i); }, 5 * MINUTE);
    setInterval(heartbeat, 1000);
    ['visibilitychange', 'webkitvisibilitychange'].forEach(function (name) {
        document.addEventListener(name, function () { if (document.hidden || document.webkitHidden) leave(); else comeHome(); });
    });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) { leave(); comeHome(); } });

    var last = store.last();
    var list = last && listById(last.list);
    if (!list || !list.channels.length) { list = firstList(); last = { i: 0 }; }
    var first = clamp(last.i || 0, 0, list.channels.length - 1);
    tune(list.channels[first], list.id, first);
    if (!store.helpSeen()) openHelp();

    TL.state = S;
})();
