(function () {
    'use strict';

    var TL = window.TL;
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
        mode: 'watch',              // watch | controls | guide | channel | search | proposal | manager | menu | prompt | settings | help | dark
        listId: 'chile', i: 0,      // posición en la lista
        cur: null,                  // canal sintonizado
        prev: null,                 // canal anterior {listId, i, entry}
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
    // En un tema, un canal que también trata otras cosas muestra solo lo que calza.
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

    // Deja listos los canales de la lista para que el cambio sea inmediato. En los temas largos, solo
    // los 25 más cercanos: se van sumando otros a medida que se avanza.
    function warmList(list, from) {
        var n = list.channels.length;
        for (var d = 0; d < Math.min(n, 25); d++) {
            var step = d % 2 ? (d + 1) / 2 : -d / 2; // del canal actual hacia afuera
            var entry = list.channels[(((from + step) % n) + n) % n];
            if (age(entry.c) > FRESH * 0.8) refresh(entry.c, false);
        }
    }

    // Lo mismo al recorrer el menú: espera a que se detenga, para no consultar los temas que solo pasan.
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
    function note(videoId, ok) {
        if (ok !== false) { allowed[videoId] = true; return; }
        blocked[videoId] = true;
        store.saveBlocked(videoId);
    }

    // ---------------------------------------------------------- sintonizar

    var loadTimer = null, retryTimer = null, posterTimer = null, lastZap = 0;
    var comeBack = null;            // pantalla a la que vuelve "Volver" si el video se eligió desde ella

    // chosen: video elegido a mano, en vivo o grabado. queue: los que siguen después.
    function tune(entry, listId, i, chosen, queue) {
        comeBack = null;
        // Solo si alcanzó a partir: antes, la posición sigue siendo la del canal anterior.
        if (S.rec && S.started === S.rec.id && !done[S.rec.id]) {
            (S.auto && !resume[S.rec.id] ? drift : resume)[S.rec.id] = player.position();
        }
        if (S.mode === 'controls') setMode('watch');
        X.on = 'videos';
        if (S.cur && !store.same(S.cur, entry)) S.prev = { entry: S.cur, listId: S.listId, i: S.i };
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
            if (S.want.live) playLive(S.want); else playVideo(S.want);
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
        warmList(currentList(), S.i);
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

    // El canal que está a steps del actual, siempre dentro del tema: después del último viene el primero.
    function neighbor(steps) {
        var list = currentList(), n = list.channels.length;
        return n ? { list: list, i: (((S.i + steps) % n) + n) % n } : null;
    }
    function zap(delta) {
        var spot = neighbor(delta), list = currentList(), entry = spot && list.channels[spot.i];
        if (!entry) return toast(list.name + ' no tiene canales. Abre el menú con Volver y elige otro tema.');
        if (list.channels.length === 1 && !S.want && store.same(entry, S.cur)) return toast('Es el único canal de ' + list.name);
        tune(entry, list.id, spot.i);
    }
    function backToPrevious() {
        if (!S.prev) return toast('Todavía no hay un canal anterior');
        tune(S.prev.entry, S.prev.listId, S.prev.i);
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
        avatar = (avatar || (cache[entry.c] || {}).avatar || '').replace(/=s\d+/, '=s88');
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
        var list = currentList();
        var inList = list.channels[S.i] && store.same(list.channels[S.i], entry);
        var live = S.want && S.want.live ? S.want : S.rec || S.want ? null : liveOf(entry);
        var t = timesNow();
        S.behind = !!t && t.live && !t.head;
        S.movable = movable();
        var meta = [];
        if (S.paused) meta.push('<b class="tag">Pausa</b>');
        else if (live) meta.push(S.behind ? '<b class="tag">Diferido</b>' : '<b class="tag on-air">En vivo</b>');
        else if (S.rec) meta.push('<b class="tag">' + (S.auto ? 'Último video' : 'Video') + '</b>');
        meta.push(esc(inList ? list.name : 'Búsqueda'));
        if (live && live.viewers) meta.push(viewers(live.viewers));
        if (S.rec && S.rec.when) meta.push(esc(S.rec.when));
        if (S.rate !== 1) meta.push('Velocidad ' + rateText(S.rate));
        if (store.has(store.FAV, entry)) meta.push('En favoritos');

        put('osd-num', inList ? String(S.i + 1) : '');
        put('osd-meta', meta.join('<i></i>'));
        put('osd-name', logo(entry) + '<span>' + esc(entry.n) + '</span>');
        var tuning = !S.videoId && !S.byChannel && $('notice').classList.contains('hidden');
        put('osd-title', esc(live ? live.title : S.rec ? S.rec.title : tuning ? 'Sintonizando…' : ''));
        renderLine();
        renderButtons();
        renderVideos();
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

    var SCREENS = ['guide', 'channel', 'search', 'proposal', 'manager', 'menu', 'prompt', 'settings', 'help', 'dark'];

    function setMode(mode) {
        S.mode = mode;
        clearTimeout(guideTimer);
        guideTimer = null;
        SCREENS.forEach(function (id) { show(id, mode === id); });
        if (mode !== 'watch' && mode !== 'controls') hideOsd();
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
     * videos del canal, donde parte siempre el foco. Mientras se recorre, los canales se cambian solo con CH.
     *
     * on: 'line', 'buttons' o 'videos'. key: botón señalado.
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
    function backToBar() {
        X.on = 'buttons';
        setMode('controls');
        showOsd(true);
    }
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
        var t = timesNow(), list = [], on = S.videoId || S.byChannel, fav = store.has(store.FAV, S.cur);
        function button(key, icon, label, run) { list.push({ key: key, icon: icon, label: label, run: run }); }
        button('menu', 'menu', 'Menú', openGuide);
        if (on) button('pause', S.paused ? 'play' : 'pause', S.paused ? 'Reanudar' : 'Pausa', player.toggle);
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
        if (on) button('dark', 'screenOff', 'Apagar pantalla', function () { setMode('dark'); });
        button('fav', fav ? 'heartOn' : 'heart', fav ? 'Quitar de favoritos' : 'Favorito', function () { toggleFav(S.cur); });
        button('topic', 'toTopic', 'Agregar a tema', function () { chooseList(S.cur, backToBar); });
        return list;
    }
    // Posición del botón señalado. Si dejó de estar, el foco vuelve a Pausa.
    function buttonAt(list) {
        var keys = list.map(function (b) { return b.key; });
        return Math.max(0, keys.indexOf(keys.indexOf(X.key) >= 0 ? X.key : 'pause'));
    }
    // Solo el señalado dice su nombre: así caben todos.
    function renderButtons() {
        var active = S.mode === 'controls';
        if (!active && !S.videoId && !S.byChannel) return sync($('osd-buttons'), []); // cambiando de canal
        var list = controlButtons(), at = buttonAt(list);
        var here = active && zone() === 'buttons';
        $('osd-buttons').classList.toggle('many', list.length > 10);
        sync($('osd-buttons'), list.map(function (b, k) {
            var sel = here && k === at;
            return '<span class="btn' + (sel ? ' sel' : '') + '" data-button="' + b.key + '">' + TL.icon(b.icon) + (sel ? '<em>' + esc(b.label) + '</em>' : '') + '</span>';
        }));
    }

    // ▲ ▼ pasan de una parte a otra según dónde están: la línea de tiempo arriba, los botones abajo y los
    // videos al lado. ◀ ▶ recorren cada una, y también pasan de los botones a los videos. Desde
    // cualquiera se llega a las otras dos con una tecla, y ninguna oculta la barra ni cambia de canal.
    function controlsKey(k) {
        var at = zone(), videos = barVideos(), list = controlButtons(), i = buttonAt(list);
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
        if (at === 'buttons') {
            if (k === KEY.LEFT && i > 0) X.key = list[i - 1].key;
            else if (k === KEY.RIGHT && i < list.length - 1) X.key = list[i + 1].key;
            else if (k === KEY.RIGHT && videos.length) X.on = 'videos';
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
        if (at === 'videos') return (step < 0 && line) || 'buttons';
        if (at === 'line') return (step < 0 && videos) || 'buttons';
        return (step < 0 ? line || videos : videos || line) || at;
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
        put('osd-keys', focused ? (videos[V.i].id === S.videoId ? '<b>&#9664; &#9654;</b> videos' : '<b>OK</b> ver') + ' <b>&#9650; &#9660;</b> controles' + leave
            : !active ? (NO_CH ? '<b>&#9650; &#9660;</b> canal <b>&#9664; &#9654;</b> ' + (n ? 'videos' : 'controles') : '<b>OK</b> controles') + leave
                : zone() === 'line' ? '<b>&#9664; &#9654;</b> mover <b>&#9660;</b> botones' + leave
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
    function playFromBar(v, rest) { tune(S.cur, null, 0, v, rest); }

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
    function paintMany(view, n, at, focused, draw) {
        if (!focused) at = 0;
        var from = Math.floor(Math.max(0, at - 6) / 6) * 6, to = Math.min(n, from + 24);
        var items = ['<div style="height:' + from * 10.4 + 'rem"></div>'];
        for (var k = from; k < to; k++) items.push(draw(k));
        items.push('<div style="height:' + (n - to) * 10.4 + 'rem"></div>');
        paint(view, items, at - from + 1, focused ? 'sel' : '');
    }
    function videoRow(v, attr, k, label) {
        return '<div class="row ch vid' + (blocked[v.id] ? ' blocked' : '') + '" data-' + attr + '="' + k + '">' +
            '<span class="shot" style="background-image:url(' + yt.small(esc(v.id)) + ')"></span>' +
            '<div><strong>' + esc(v.title) + '</strong><span>' + esc(videoLine(v)) + '</span></div><small>' +
            (label || videoMark(v) || (v.live ? '<b class="tag on-air">En vivo</b>' : '')) + '</small></div>';
    }
    function paintVideos(view, videos, at, focused, attr) {
        paintMany(view, videos.length, at, focused, function (k) { return videoRow(videos[k], attr, k); });
    }

    // Los videos que se están ofreciendo en la pantalla actual y cuál está señalado.
    function onView() {
        if (S.mode === 'controls' && zone() === 'videos') return { videos: barVideos(), at: V.i, reach: 3, draw: renderVideos };
        if (S.mode === 'channel') return { videos: channelVideos(), at: C.row, reach: 7, draw: renderChannel };
        if (S.mode === 'guide' && G.col === 'videos') return { videos: G.videos, at: G.vid, reach: 4, draw: renderGuide };
        if (S.mode === 'search' && !Q.ideas) return { videos: searchRows(), at: Q.i, reach: 6, draw: renderSearch };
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

    // Tres columnas sobre el video, que sigue andando: temas, canales y, del canal señalado, lo que
    // transmite y sus videos. Nada cambia de canal hasta pulsar OK.
    // vid: posición en la tercera. pick: el video señalado, para no perderlo si la lista cambia.
    var G = { col: 'channels', list: 0, row: 0, vid: 0, pick: '', rows: [], videos: [] };
    var sideTimer = null;
    var SEARCH = { label: 'Buscar', icon: 'search', run: function () { openSearch(null, function () { backToGuide('Buscar'); }); } };
    var ACTIONS = [
        { label: 'Crear tema', run: function () { createTopic('', function () { backToGuide('Crear tema'); }); } },
        { label: 'Administrar temas', run: function () { openManager(); } },
        { label: 'Configuración', run: function () { openSettings(); } },
        { label: 'Ayuda', run: function () { openHelp(function () { backToGuide('Ayuda'); }); } },
        { label: 'Salir', run: function () { exitApp(); } }
    ];
    // La primera columna: Buscar, los temas y las opciones. Un tema es el que tiene canales.
    function guideRows() { return [SEARCH].concat(store.lists(), ACTIONS); }
    function guideList() {
        var row = guideRows()[G.list];
        return row && row.channels ? row : null;
    }

    // Filas de la columna del medio: los canales y cómo cambiarlos.
    function channelRows(list) {
        if (!list) return [];
        var rows = list.channels.map(function (entry, i) { return { entry: entry, i: i }; });
        rows.push({ label: 'Agregar canales', run: function () { openSearch(list.id); } });
        rows.push({ label: 'Editar este tema', run: function () { openManager(list.id, 'actions', function () { openGuideAt(list.id, 0); }); } });
        return rows;
    }

    function openGuideAt(listId, row) {
        var at = -1;
        guideRows().forEach(function (r, k) { if (r.id === listId) at = k; });
        if (at < 0) row = 0; // está oculto o ya no existe
        G.list = at < 0 ? 2 : at; // el primero después de Favoritos
        G.col = 'channels';
        G.row = row || 0;
        showGuide();
        var list = guideList();
        if (list) warmList(list, G.row);
    }
    function openGuide() { openGuideAt(currentList().id, S.i); }
    // A la columna izquierda, en la opción de donde salió.
    function backToGuide(label) {
        G.col = 'lists';
        guideRows().forEach(function (r, k) { if (r.label === label) G.list = k; });
        showGuide();
    }
    function showGuide() {
        comeBack = null;
        G.vid = 0;
        G.pick = '';
        setMode('guide');
        renderGuide();
    }
    // La tercera columna con los videos del canal que se está viendo.
    function openVideos() {
        var list = currentList(), here = list.channels[S.i];
        if (!here || !store.same(here, S.cur) || store.hidden(list.id)) return openChannel(S.cur, watch);
        openGuideAt(list.id, S.i);
        G.col = 'videos';
        G.pick = S.videoId;
        renderGuide();
    }
    // Al moverse, el cursor cambia altiro. Lo demás, que depende de dónde quedó, espera a que se detenga.
    var guideTimer = null;
    function guideLater(ms) {
        clearTimeout(guideTimer);
        guideTimer = setTimeout(renderGuide, ms);
    }
    // Llegaron datos: al abrir el menú llegan de a muchos, y se dibujan juntos.
    function guideSoon() { if (S.mode === 'guide' && !guideTimer) guideLater(200); }
    function moveGuide() {
        if (G.col === 'lists') point($('guide-lists'), G.listAt[G.list], 'sel');
        else point($('guide-channels').querySelector('.viewport'), G.rowAt[G.row], 'sel');
        guideLater(130);
    }

    function renderGuide() {
        clearTimeout(guideTimer);
        guideTimer = null;
        var items = [], heading = '', tuned = -1;
        G.listAt = guideRows().map(function (row, k) {
            var group = row === SEARCH ? '' : row.channels ? 'Temas' : 'Opciones';
            if (group !== heading) { heading = group; items.push('<h3>' + group + '</h3>'); }
            return items.push('<div class="row" data-list="' + k + '">' + (row.icon ? TL.icon(row.icon) : '') + '<span>' + esc(row.name || row.label) + '</span></div>') - 1;
        });
        paint($('guide-lists'), items, G.listAt[G.list], G.col === 'lists' ? 'sel' : 'open');

        var list = guideList();
        var middle = $('guide-channels');
        fill(middle.querySelector('.panel-head'), esc(list ? list.name : ''));
        var rows = channelRows(list);
        G.row = clamp(G.row, 0, Math.max(0, rows.length - 1));
        items = [];
        if (list && !list.channels.length) {
            items.push('<p class="empty">' + (list.fixed
                ? 'Aún no tienes favoritos. Mientras ves un canal, elige Favorito en la barra.'
                : 'Este tema está vacío. Agrega los canales que quieras ver.') + '</p>');
        }
        G.rowAt = rows.map(function (row, k) {
            if (!row.entry) return items.push('<div class="row action" data-row="' + k + '"><span>' + esc(row.label) + '</span></div>') - 1;
            var st = status(row.entry), live = liveOf(row.entry);
            var here = S.cur && store.same(row.entry, S.cur);
            if (here) tuned = items.length;
            var videos = st === 'videos' && videosOf(row.entry), last = videos && videos[0];
            var line = live && st === 'live' ? live.title : st === 'unknown' ? 'Consultando…'
                : last ? (last.when ? last.when.charAt(0).toUpperCase() + last.when.slice(1) + ' · ' : '') + last.title
                    : videos ? 'Sin videos por ahora' : 'Últimos videos';
            return items.push('<div class="row ch ' + st + (here ? ' tuned' : '') + '" data-row="' + k + '">' +
                '<b>' + (row.i + 1) + '</b>' + logo(row.entry) +
                '<div><strong>' + esc(row.entry.n) + '</strong><span>' + esc(line) + '</span></div>' +
                (st === 'live' ? '<small><b class="tag on-air">En vivo</b></small>' : '') + '</div>') - 1;
        });
        paint(middle.querySelector('.viewport'), items, G.rowAt[G.row], { lists: '', channels: 'sel', videos: 'open' }[G.col], tuned);

        renderSide(list, rows[G.row]);
        clearTimeout(sideTimer);
        G.rows = rows;
        sideTimer = setTimeout(guideVideos, 250);
    }

    // Tercera columna: lo que transmite el canal señalado y sus videos. Mientras se recorren los
    // temas, qué se está viendo.
    function renderSide(list, row) {
        var side = $('guide-side'), view = side.querySelector('.viewport');
        var entry = G.col === 'lists' ? null : row && row.entry;
        var on = S.rec || (S.want && S.want.live ? S.want : S.cur && liveOf(S.cur));
        G.videos = entry ? offerOf(entry) || [] : [];
        if (G.pick) G.videos.forEach(function (v, k) { if (v.id === G.pick) G.vid = k; });
        G.vid = clamp(G.vid, 0, Math.max(0, G.videos.length - 1));
        if (G.videos.length) G.pick = G.videos[G.vid].id;

        fill(side.querySelector('.panel-head'), !entry ? '' : status(entry) === 'live' ? 'En vivo y últimos videos' : 'Últimos videos');
        put('guide-now', entry || !S.cur ? '' : '<h3>Estás viendo</h3><div class="osd-name">' + logo(S.cur) + '<span>' + esc(S.cur.n) + '</span></div>' +
            (on ? '<p>' + esc(on.title) + '</p>' : ''));
        if (G.videos.length) paintVideos(view, G.videos, G.vid, G.col === 'videos', 'vid');
        else paint(view, !entry ? [] : ['<p class="empty">' + (!videosOf(entry) ? 'Consultando…' : (uploads[entry.c] || {}).failed ? 'YouTube no respondió. Espera un momento y vuelve a intentarlo.' : 'Este canal no tiene videos que se puedan ver aquí.') + '</p>'], -1, '');

        put('guide-foot', (G.col === 'lists' ? (list ? '<b>OK</b> ver sus canales' : '<b>OK</b> elegir')
            : !entry ? '<b>OK</b> elegir &nbsp; <b>&#9664;</b> temas'
                : G.col === 'channels' ? '<b>OK</b> ver este canal &nbsp; <b>&#9654;</b> elegir un video &nbsp; <b>&#9664;</b> temas'
                    : '<b>OK</b> ver &nbsp; <b>&#9664;</b> canales &nbsp; <b>&#9654;</b> más del canal') + ' &nbsp; <b>Volver</b> al video');
        if (G.col === 'videos') checkSoon();
    }
    // Consulta los videos del canal señalado y, de a uno, los de los canales a la vista que no transmiten.
    var guideAsking = false;
    function guideVideos() {
        if (S.mode !== 'guide') return;
        var here = G.col !== 'lists' && G.rows[G.row] && G.rows[G.row].entry;
        if (here && age(here.c) > FRESH) refresh(here.c, true); // el señalado no hace fila
        if (here && !uploads[here.c]) loadVideos(here, guideSoon);
        if (guideAsking) return;
        var next = null, near = 8;
        G.rows.forEach(function (row, k) {
            var far = Math.abs(k - G.row);
            if (far < near && row.entry && !uploads[row.entry.c] && !asking[row.entry.c] && status(row.entry) === 'videos') { next = row.entry; near = far; }
        });
        if (!next) return;
        guideAsking = true;
        loadVideos(next, function () {
            guideAsking = false;
            guideVideos(); // sigue con el próximo, sin esperar a que se dibuje este
            guideSoon();
        });
    }

    // Cambia al canal señalado. Si es el que se está viendo, solo cierra el menú.
    function enter(entry, list, i) {
        var same = S.cur && store.same(entry, S.cur) && (S.videoId || S.byChannel) && !(S.rec && liveOf(entry));
        watch();
        if (!same) return tune(entry, list.id, i);
        S.listId = list.id;
        S.i = i;
        store.setLast(list.id, i);
    }

    function guideKey(k) {
        var rows;
        if (k !== KEY.OK) opening = ''; // se arrepintió
        if (k === KEY.BACK || k === KEY.GUIDE || k === KEY.CH_LIST) return watch();
        // Lo que sigue depende de lo que se ve: si el resto todavía no se dibujaba, ahora sí.
        if (guideTimer && k !== KEY.UP && k !== KEY.DOWN && k !== KEY.CH_UP && k !== KEY.CH_DOWN) renderGuide();
        G.pick = '';
        if (G.col === 'lists') {
            rows = guideRows();
            if (k === KEY.UP || k === KEY.DOWN) {
                G.list = (G.list + (k === KEY.UP ? -1 : 1) + rows.length) % rows.length;
                G.row = 0;
                if (guideList()) warmSoon(guideList(), 0);
                return moveGuide();
            } else if (k === KEY.OK || k === KEY.RIGHT) {
                if (rows[G.list].run) { if (k === KEY.OK) rows[G.list].run(); return; }
                G.col = 'channels';
                G.row = rows[G.list].id === S.listId ? S.i : 0;
                G.vid = 0;
                warmSoon(rows[G.list], G.row);
            }
            return renderGuide();
        }

        var list = guideList();
        rows = channelRows(list);
        var row = rows[G.row], was = G.row;
        if (G.col === 'videos' && row && row.entry) {
            var last = Math.max(0, G.videos.length - 1);
            if (k === KEY.UP) G.vid = Math.max(0, G.vid - 1);
            else if (k === KEY.DOWN) G.vid = Math.min(last, G.vid + 1);
            else if (k === KEY.CH_UP) G.vid = clamp(G.vid - 7, 0, last);
            else if (k === KEY.CH_DOWN) G.vid = clamp(G.vid + 7, 0, last);
            else if (k === KEY.LEFT) G.col = 'channels';
            else if (k === KEY.RIGHT) return openChannel(row.entry, function () { openGuideAt(list.id, row.i); }, list, row.i);
            else if (k === KEY.OK) return tryVideo(G.videos, G.vid, function (v, rest) { playFromGuide(row.entry, list, row.i, v, rest); });
            return G.col === 'videos' ? renderSide(list, row) : renderGuide();
        }

        if (k === KEY.UP) G.row = (G.row - 1 + rows.length) % (rows.length || 1);
        else if (k === KEY.DOWN) G.row = (G.row + 1) % (rows.length || 1);
        else if (k === KEY.CH_UP) G.row = clamp(G.row - 7, 0, rows.length - 1);
        else if (k === KEY.CH_DOWN) G.row = clamp(G.row + 7, 0, rows.length - 1);
        else if (k === KEY.LEFT) G.col = 'lists';
        else if (k === KEY.OK && row) return row.run ? row.run() : enter(row.entry, list, row.i);
        else if (k === KEY.RIGHT && row && row.entry && G.videos.length) G.col = 'videos';
        if (G.row !== was) {
            G.vid = 0;
            warmSoon(list, G.row);
            return moveGuide();
        }
        renderGuide();
    }

    function playFromGuide(entry, list, i, v, rest) {
        watch();
        tune(entry, list.id, i, v, rest);
        comeBack = openVideos;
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
        var items = [{ label: 'Un tema nuevo', run: function () { createList(entry, back, back); } }];
        store.allLists().forEach(function (l) {
            var there = l.channels.some(function (e) { return store.same(e, entry) || (e.c === entry.c && !entry.m && !entry.v); });
            if (!l.fixed) items.push({
                group: 'Tus temas', label: l.name, tag: there ? 'Ya está' : '',
                run: function () {
                    if (!there) store.add(l.id, entry);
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
            toast(entry.n + ' está en favoritos');
        }
    }

    // ------------------------------------------- crear y cambiar temas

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
        openPrompt('Nombre del tema nuevo', '', function (name) {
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
                    toast(list.name + ' eliminado');
                    after();
                }
            }
        ], back);
    }
    function confirmRestore(list, back) {
        openMenu('¿Dejar ' + list.name + ' como venía?', [
            { label: 'Conservar mis cambios', run: back },
            {
                label: 'Dejarlo como venía', run: function () {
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

    // name: es el nombre de un tema, que parte con mayúscula.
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
     * Mientras se escribe, la lista propone qué buscar. Después muestra lo encontrado, y arriba se elige
     * de qué tipo.
     *
     * on: dónde está el foco: 'text' (escribiendo), 'kinds' (el tipo) o 'rows' (la lista).
     * text: lo escrito. asked: lo que se buscó. ideas: la lista propone, en vez de mostrar lo encontrado.
     * found: tipo -> {rows, more, failed}. rows es null mientras se consulta; more, la clave de lo que sigue.
     */
    var Q = { target: null, back: null, on: 'text', text: '', asked: '', ideas: true, hints: [], kinds: KINDS, kind: 0, found: {}, i: 0 };
    var hintTimer = null, kindTimer = null;

    // listId: tema al que se agregan los canales. Sin él se busca algo para ver. back: a dónde vuelve.
    function openSearch(listId, back) {
        Q = {
            target: listId, back: back || function () { openGuideAt(listId, 0); },
            on: 'text', text: '', asked: '', ideas: true, hints: [], kinds: listId ? KINDS.slice(2) : KINDS, kind: 0, found: {}, i: 0
        };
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

    // Lo encontrado del tipo elegido, o undefined si todavía no se pide.
    function hits() { return Q.found[Q.kinds[Q.kind][0]]; }
    function searchRows() { return Q.ideas ? ideas() : (hits() || {}).rows || []; }

    function runSearch(text) {
        text = text.trim();
        if (!text) return;
        store.addSearch(text);
        Q.text = Q.asked = text;
        Q.found = {};
        showHits();
        askHits();
    }
    function showHits() {
        Q.ideas = false;
        Q.on = 'rows';
        Q.i = 0;
        clearTimeout(hintTimer);
        $('search-input').value = Q.text = Q.asked;
        releaseInput();
        renderSearch();
    }
    function pickKind(k) {
        Q.kind = clamp(k, 0, Q.kinds.length - 1);
        Q.i = 0;
        clearTimeout(kindTimer);
        if (!hits()) kindTimer = setTimeout(askHits, 350); // al pasar rápido por varios, solo se pide el último
        renderSearch();
    }
    function askHits() {
        var found = Q.found, kind = Q.kinds[Q.kind][0];
        if (found[kind]) return;
        found[kind] = { rows: null };
        yt.explore(Q.asked, kind, function (err, rows, more) {
            found[kind] = { rows: rows || [], more: more, failed: !!err };
            if (found !== Q.found || S.mode !== 'search') return;
            if (!searchRows().length && Q.on === 'rows') Q.on = 'kinds';
            renderSearch();
        });
        renderSearch();
    }
    // Cerca del final, trae los siguientes.
    function moreHits() {
        var h = !Q.ideas && hits(), more = h && h.more;
        if (!more || Q.i < h.rows.length - 7) return;
        h.more = '';
        yt.nextPage(more, function (err, rows, next) {
            var seen = {};
            if (err) { h.more = more; return; } // se vuelve a pedir al seguir bajando
            h.rows.forEach(function (r) { seen[r.id || r.channelId] = true; });
            h.rows = h.rows.concat(rows.filter(function (r) { return !seen[r.id || r.channelId]; }));
            h.more = next;
            if (S.mode === 'search' && h === hits()) renderSearch();
        });
    }

    // Al agregar a un tema, una transmisión se guarda con su título: así se reconoce entre las del canal.
    function hitEntry(r) {
        var e = { n: r.channel, c: r.channelId };
        if (Q.target && r.id) { e.v = r.id; e.t = r.title; }
        return e;
    }
    function hitRow(r, k) {
        var added = Q.target && store.has(Q.target, hitEntry(r)) ? 'Agregado' : '';
        if (r.id) return videoRow(r, 'hit', k, added);
        return '<div class="row ch" data-hit="' + k + '">' + logo(hitEntry(r), r.avatar) +
            '<div><strong>' + esc(r.channel) + '</strong><span>' + esc(r.about) + '</span></div><small>' + (added || 'Canal') + '</small></div>';
    }

    function renderSearch() {
        var box = $('search'), view = box.querySelector('.viewport'), list = Q.target && listById(Q.target);
        var rows = searchRows(), here = Q.on === 'rows', h = hits() || {}, row = rows[Q.i], recent = store.searches().length, items = [], at = -1;
        fill(box.querySelector('.panel-head'), esc(list ? 'Agregar a ' + list.name : 'Buscar'));
        box.classList.toggle('ideas', Q.ideas);
        sync($('search-kinds'), Q.ideas ? [] : Q.kinds.map(function (kind, k) {
            return '<div class="row" data-kind="' + k + '"><span>' + kind[1] + '</span></div>';
        }));
        mark($('search-kinds'), Q.kind, Q.on === 'kinds' ? 'sel' : 'open');
        if (Q.ideas) {
            rows.forEach(function (text, k) {
                var group = Q.text.trim() ? '' : !k && recent ? 'Búsquedas recientes' : k === recent ? 'Ideas' : '';
                if (group) items.push('<h3>' + group + '</h3>');
                if (here && k === Q.i) at = items.length;
                items.push('<div class="row" data-hit="' + k + '"><span>' + esc(text) + '</span></div>');
            });
            paint(view, items, at, 'sel');
            if (DROID) renderKeys();
        } else if (rows.length) {
            paintMany(view, rows.length, Q.i, here, function (k) { return hitRow(rows[k], k); });
            checkSoon();
        } else {
            paint(view, ['<p class="empty">' + (!h.rows ? 'Buscando…' : h.failed ? 'YouTube no respondió. Revisa la conexión de la TV y busca otra vez.'
                : Q.kinds[Q.kind][0] === 'live' ? 'Nadie está transmitiendo eso ahora.' : 'No encontré nada con eso. Prueba con otras palabras.') + '</p>'], -1, '');
        }
        fill(box.querySelector('.panel-foot'), (Q.on === 'text' ? (DROID ? (rows.length ? '<b>&#9654;</b> elegir de la lista' : '<b>OK</b> escribir') : '<b>&#9660;</b> ir a la lista')
            : Q.on === 'kinds' ? '<b>&#9664; &#9654;</b> qué ver &nbsp; <b>&#9660;</b> resultados &nbsp; <b>&#9650;</b> buscar otra cosa'
                : Q.ideas ? '<b>OK</b> buscar esto' + (DROID ? ' &nbsp; <b>&#9664;</b> teclado' : '')
                    : Q.target ? '<b>OK</b> agregar o quitar'
                        : row && row.id ? '<b>OK</b> ver &nbsp; <b>&#9654;</b> ir al canal' : '<b>OK</b> ver el canal') + ' &nbsp; <b>Volver</b> salir');
    }

    // Para volver a lo encontrado, en el mismo lugar.
    function hitsAgain() {
        var mine = Q;
        return function () {
            Q = mine;
            comeBack = null;
            setMode('search');
            renderSearch();
        };
    }
    function pickHit(rows, at) {
        var r = rows[at], entry = hitEntry(r);
        if (Q.target) {
            var list = listById(Q.target);
            if (!store.has(Q.target, entry)) store.add(Q.target, entry);
            else list.channels.some(function (e, i) {
                if (store.same(e, entry)) { removeChannel(list, i); return true; }
                return false;
            });
            return renderSearch();
        }
        if (!r.id) return openChannel(entry, hitsAgain());
        tryVideo(rows, at, function (v) {
            var back = hitsAgain();
            watch();
            tune(entry, null, 0, v);
            comeBack = back;
            // Del canal todavía no se sabe nada: su logo y lo demás que transmite.
            if (age(entry.c) > FRESH) refresh(entry.c, true, function () { if (S.cur === entry && barSeen()) renderOsd(); });
        });
    }

    function leaveSearch() {
        // Si se iba a buscar otra cosa, vuelve a lo que había.
        if (Q.asked && (Q.ideas || Q.on === 'text')) return showHits();
        clearTimeout(hintTimer);
        clearTimeout(kindTimer);
        Q.back();
    }

    function searchKey(k) {
        var rows = searchRows();
        if (k !== KEY.OK) opening = ''; // se arrepintió
        if (k === KEY.BACK) return leaveSearch();
        if (Q.on === 'text') {
            if (DROID) return keysKey(k, rows.length && leaveText);
            return k === KEY.DOWN ? leaveText() : editText(); // el campo había perdido el foco
        }
        if (Q.on === 'kinds') {
            if (k === KEY.LEFT || k === KEY.RIGHT) return pickKind(Q.kind + (k === KEY.LEFT ? -1 : 1));
            if (k === KEY.UP) return editText();
            if ((k === KEY.DOWN || k === KEY.OK) && rows.length) Q.on = 'rows';
            return renderSearch();
        }
        if (k === KEY.UP && !Q.i) { if (Q.ideas) return editText(); Q.on = 'kinds'; }
        else if (k === KEY.UP || k === KEY.DOWN) Q.i = clamp(Q.i + (k === KEY.UP ? -1 : 1), 0, Math.max(0, rows.length - 1));
        else if (k === KEY.CH_UP || k === KEY.CH_DOWN) Q.i = clamp(Q.i + (k === KEY.CH_UP ? -5 : 5), 0, Math.max(0, rows.length - 1));
        else if (k === KEY.LEFT && Q.ideas && DROID) Q.on = 'text';
        else if (k === KEY.RIGHT && rows[Q.i] && !Q.ideas && !Q.target) return openChannel(hitEntry(rows[Q.i]), hitsAgain());
        else if (k === KEY.OK && rows[Q.i]) return Q.ideas ? runSearch(rows[Q.i]) : pickHit(rows, Q.i);
        moreHits();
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
        option('Agregar a otro tema', function () { chooseList(entry, again); });
        if (list) {
            if (i > 0) option('Subir un lugar', function () { openGuideAt(list.id, moveChannel(list, i, -1)); });
            if (i < list.channels.length - 1) option('Bajar un lugar', function () { openGuideAt(list.id, moveChannel(list, i, 1)); });
            option('Quitar de este tema', function () { removeChannel(list, i); openGuideAt(list.id, i); });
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

    // Con listId, propone canales que ese tema todavía no tiene.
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
                { label: 'Crear el tema vacío', run: function () { openGuideAt(store.createList(N.topic, N.topic), 0); } }
            ];
        }
        var n = chosenOnes().length, many = n + (n === 1 ? ' canal' : ' canales');
        return [{ label: N.listId ? 'Agregar ' + many : 'Guardar tema con ' + many, run: saveProposal }];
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
        toast(N.listId ? 'Canales agregados' : 'Tema ' + N.topic + ' creado');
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

    // ------------------------------------------- administrador de temas

    // Tres columnas, como en el menú: los temas, qué se puede hacer con el señalado y sus canales.
    // col: 'lists', 'actions' o 'channels'. moving: 'list' o 'channel' mientras ▲ ▼ lo cambian de lugar.
    var A = { col: 'lists', row: 0, act: 0, ch: 0, moving: '', back: null };

    function managerRows() { return [{ label: 'Crear tema', create: true }].concat(store.allLists()); }

    function openManager(listId, col, back) {
        if (back || !listId) { // recién abierto; si no, vuelve de una de sus acciones
            A.back = back || function () { backToGuide('Administrar temas'); };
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

    // Lo que se puede hacer con un tema. Es igual para todos; solo cambia cómo deshacerse de él.
    function managerActions(list) {
        var acts = [], row = A.row;
        function here() { openManager(list.id, 'actions'); }
        function act(icon, label, about, run) { acts.push({ icon: icon, label: label, about: about, run: run }); }
        if (list.create) {
            here = function () { openManager(null, 'actions', A.back); A.row = row; renderManager(); };
            act('idea', 'Con sugerencias', 'Escribes de qué, y la app propone canales', function () { createTopic('', here); });
            act('add', 'Vacío', 'Le pones nombre y tú agregas los canales', function () {
                createList(null, function (id) { A.act = 2; openManager(id, 'actions'); }, here); // en Agregar canales
            });
            return acts;
        }
        var hidden = store.hidden(list.id);
        if (!list.fixed) {
            act('move', 'Cambiar de lugar', 'Subirlo o bajarlo en el menú', function () { A.col = 'lists'; A.moving = 'list'; renderManager(); });
            act(hidden ? 'eye' : 'eyeOff', hidden ? 'Mostrar' : 'Ocultar', hidden ? 'Volver a ponerlo en el menú' : 'Sacarlo del menú, sin borrarlo', function () {
                var others = store.lists().filter(function (l) { return l.id !== list.id && l.channels.length; });
                if (!hidden && !others.length) return toast('Deja al menos un tema a la vista');
                store.setHidden(list.id, !hidden);
                renderManager();
            });
        }
        act('add', 'Agregar canales', 'Buscarlos por nombre o por lo que transmiten', function () { openSearch(list.id, here); });
        if (list.fixed) return acts;
        act('idea', 'Sugerir canales', 'La app busca otros que hablen de lo mismo', function () { openProposal(list.topic || list.name, list.id, here); });
        act('pencil', 'Cambiar nombre', 'Como quieres verlo en el menú', function () { renameList(list, here); });
        if (list.own) act('trash', 'Eliminar', 'Borrarlo con todos sus canales', function () {
            confirmDelete(list, here, function () { openManager(); });
        });
        else if (list.edited) act('restart', 'Dejarlo como venía', 'Deshacer tus cambios', function () { confirmRestore(list, here); });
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
            : channels.length + (channels.length === 1 ? ' canal' : ' canales') + (store.hidden(list.id) ? ' · Oculto' : '') + (list.edited ? ' · Con cambios tuyos' : ''));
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
            : A.col === 'lists' ? '<b>OK</b> qué hacer con él &nbsp; <b>Volver</b> al menú'
                : A.col === 'actions' ? '<b>OK</b> elegir &nbsp; ' + (channels.length ? '<b>&#9654;</b> sus canales &nbsp; ' : '') + '<b>&#9664;</b> temas'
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
    // ----------------------------------------------------- configuración

    // Arriba los aspectos, y debajo el cambio según la hora. row: 0 en los aspectos; si no, la fila señalada.
    var T = { at: 0, row: 0 };

    function settingsRows() {
        var auto = store.auto();
        function hour(label, key, min, max) {
            return {
                label: label, value: auto[key] + ':00', change: function (step) {
                    var change = {};
                    change[key] = clamp(auto[key] + step, min, max);
                    store.setAuto(change);
                }
            };
        }
        var rows = [{
            label: 'Claro de día y oscuro de noche', value: auto.on ? 'Sí' : 'No', change: function () {
                var using = TL.THEMES[TL.themeIndex(store.theme())];
                store.setAuto(auto.on ? { on: false } : using.dark ? { on: true, dark: using.id } : { on: true, light: using.id });
            }
        }];
        return !auto.on ? rows : rows.concat(hour('Claro desde las', 'day', 4, 12), hour('Oscuro desde las', 'night', 14, 23));
    }

    function openSettings() {
        var image = S.cur && preview(S.cur);
        // Cada miniatura es una copia de la barra del canal que se está viendo.
        renderOsd();
        var bar = $('osd').innerHTML.replace(/ id="[^"]*"/g, '');
        $('themes').innerHTML = TL.THEMES.map(function (t, k) {
            return '<div class="row theme" data-theme="' + k + '">' +
                '<div class="theme-shot"' + (image ? ' style="background-image:url(' + esc(image) + ')"' : '') + '>' +
                '<div class="theme-screen"><div class="osd ' + TL.themeClass(t) + '">' + bar + '</div></div></div>' +
                '<div class="theme-text"><i></i><strong>' + esc(t.name) + '</strong><em>' + esc(t.about) + '</em></div></div>';
        }).join('');
        T = { at: TL.themeIndex(TL.themeNow()), row: 0 };
        setMode('settings');
        renderSettings();
    }

    // Al pasar por un aspecto, la pantalla ya se ve con él. Se guarda solo con OK.
    function renderSettings() {
        var auto = store.auto(), box = $('settings-rows');
        [].forEach.call($('themes').children, function (card, k) {
            var id = TL.THEMES[k].id;
            card.classList.toggle('sel', !T.row && k === T.at);
            fill(card.querySelector('.theme-text i'), !auto.on ? (k === TL.themeIndex(store.theme()) ? 'En uso' : '')
                : id === auto.light ? 'De día' : id === auto.dark ? 'De noche' : '');
        });
        sync(box, settingsRows().map(function (r, k) {
            return '<div class="row" data-setting="' + k + '"><span>' + esc(r.label) + '</span><small><u>&#9664;</u>' + esc(r.value) + '<u>&#9654;</u></small></div>';
        }));
        mark(box, T.row - 1, 'sel');
        put('settings-foot', (T.row ? '<b>&#9664; &#9654;</b> cambiar &nbsp; <b>&#9650;</b> aspectos' : '<b>OK</b> usar este &nbsp; <b>&#9660;</b> cambio automático') + ' &nbsp; <b>Volver</b> al menú');
        TL.applyTheme(T.row ? TL.themeNow() : TL.THEMES[T.at].id);
    }

    // Con el cambio automático, el elegido queda para el día o para la noche, según cómo sea.
    function chooseTheme(theme) {
        var auto = store.auto();
        if (!auto.on) {
            store.setTheme(theme.id);
            toast('Aspecto ' + theme.name);
            watch();
            return showOsd(true);
        }
        store.setAuto(theme.dark ? { dark: theme.id } : { light: theme.id });
        toast(theme.name + ' desde las ' + (theme.dark ? auto.night : auto.day) + ':00');
        renderSettings();
    }

    function settingsKey(k) {
        var rows = settingsRows(), side = k === KEY.LEFT ? -1 : k === KEY.RIGHT ? 1 : 0;
        if (k === KEY.BACK) {
            TL.applyTheme(TL.themeNow());
            setMode('guide');
            return renderGuide();
        }
        if (k === KEY.UP || k === KEY.DOWN) {
            T.row = clamp(T.row + (k === KEY.UP ? -1 : 1), 0, rows.length);
            if (!T.row) T.at = TL.themeIndex(TL.themeNow());
        } else if (T.row) {
            if (side || k === KEY.OK) rows[T.row - 1].change(side || 1);
        } else if (side) T.at = clamp(T.at + side, 0, TL.THEMES.length - 1);
        else if (k === KEY.OK) return chooseTheme(TL.THEMES[T.at]);
        renderSettings();
    }
    // ------------------------------------------------------------- ayuda

    var closeHelp = null;

    // back: a dónde vuelve. Sin él, es la bienvenida.
    function openHelp(back) {
        var rows = [
            ['CH &#9650; &#9660;', 'Cambiar de canal dentro del tema'],
            ['Flechas', 'Mostrar la barra y recorrerla: videos del canal, botones y línea de tiempo'],
            ['OK', 'Mostrar la barra y elegir'],
            ['Volver', 'En la barra, ir a la línea de tiempo y después ocultarla. Sin ella, abrir el menú'],
            ['0 – 9', 'Ir directo a un número de canal del tema'],
            ['<i class="k red"></i>', 'Guardar o quitar de favoritos'],
            ['<i class="k green"></i>', 'Buscar videos y canales'],
            ['<i class="k yellow"></i>', 'Agregar este canal a un tema'],
            ['<i class="k blue"></i>', 'Volver al canal anterior']
        ];
        if (NO_CH) rows = [
            ['&#9650; &#9660;', 'Cambiar de canal dentro del tema'],
            ['&#9664; &#9654; u OK', 'Entrar a la barra del canal'],
            ['En la barra', 'Las flechas recorren los videos, los botones y la línea de tiempo'],
            ['Volver', 'En la barra, ir a la línea de tiempo y después ocultarla. Sin ella, abrir el menú'],
            ['En el menú', 'Buscar, elegir tema o canal, administrar los temas y salir']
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
            case 'guide': return guideKey(k);
            case 'channel': return channelKey(k);
            case 'manager': return managerKey(k);
            case 'proposal': return proposalKey(k);
            case 'menu': return menuKey(k);
            case 'search': return searchKey(k);
            case 'prompt': return keys && k !== KEY.BACK ? keysKey(k) : P.back();
            case 'settings': return settingsKey(k);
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
            if (S.mode === 'watch') openControls(); else if (S.mode === 'controls') watch();
            return;
        }
        var d = el.dataset;
        if (S.mode === 'watch') openControls();
        if (d.list !== undefined) { G.col = 'lists'; G.list = +d.list; guideKey(KEY.OK); }
        else if (d.row !== undefined) { G.col = 'channels'; G.row = +d.row; guideKey(KEY.OK); }
        else if (d.vid !== undefined) { G.col = 'videos'; G.vid = +d.vid; guideKey(KEY.OK); }
        else if (d.button !== undefined) { X.on = 'buttons'; X.key = d.button; controlsKey(KEY.OK); }
        else if (d.card !== undefined) { X.on = 'videos'; V.i = +d.card; V.pick = ''; controlsKey(KEY.OK); }
        else if (d.tab !== undefined) { C.col = 'tabs'; pickTab(channelTabs()[+d.tab]); channelKey(KEY.OK); }
        else if (d.video !== undefined) { C.col = 'videos'; C.row = +d.video; channelKey(KEY.OK); }
        else if (d.manage !== undefined) { A.col = 'lists'; A.row = +d.manage; A.act = A.ch = 0; managerKey(KEY.OK); }
        else if (d.act !== undefined) { A.col = 'actions'; A.act = +d.act; managerKey(KEY.OK); }
        else if (d.mch !== undefined) { A.col = 'channels'; A.ch = +d.mch; managerKey(KEY.OK); }
        else if (d.pick !== undefined) { N.row = +d.pick; proposalKey(KEY.OK); }
        else if (d.item !== undefined) { M.i = +d.item; menuKey(KEY.OK); }
        else if (d.theme !== undefined) { T = { at: +d.theme, row: 0 }; settingsKey(KEY.OK); }
        else if (d.setting !== undefined) { T.row = +d.setting + 1; settingsKey(KEY.OK); }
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
            if (fresh) { loadBar(1500); preloadNear(); }
        },
        paused: function () { S.paused = true; if (DROID) DROID.awake(false); showOsd(false); },
        ended: function () {
            if (!S.cur || !S.videoId) return;
            var token = S.token, finished = S.videoId, video = !!S.rec;
            if (video) { done[finished] = true; delete resume[finished]; delete drift[finished]; }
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
            if (code >= 100) note(S.videoId, false); else blocked[S.videoId] = true;
            if (S.want) toast('Ese video no permite verse fuera de YouTube');
            S.tries++;
            if (S.auto || S.tries > 3) return playLatest(S.token);
            playNextChosen(function () { playCurrent(S.token); });
        },
        captions: reloadMenu,
        quality: function () { reloadMenu(); if (barSeen()) renderButtons(); },
        edge: store.saveEdge,
        muted: function (yes) {
            if (yes) toast('Sin sonido. Pulsa cualquier tecla para activarlo.', true);
            else show('toast', false);
        }
    }, store.loadEdges());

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
    setInterval(function () { if (S.mode !== 'settings') TL.applyTheme(TL.themeNow()); }, 20000);
    setInterval(function () { if (!$('osd').classList.contains('hidden')) renderLine(); }, 500);
    setInterval(followChannel, 3 * MINUTE);
    setInterval(function () { if (!document.hidden) warmList(currentList(), S.i); }, 5 * MINUTE);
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
