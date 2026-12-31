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

    var MINUTE = 60 * 1000;
    var FRESH = 10 * MINUTE;        // hasta aquí se confía en el video guardado sin volver a preguntar
    var BURST = 260;                // ms de espera cuando se pulsan varios cambios seguidos
    var OSD_TIME = 4500;
    var CONTROLS_TIME = 6000;
    var PEEK = 700;                 // ms detenido en un canal de la guía antes de mostrarlo en vivo
    var RETRY_OFFLINE = 45 * 1000;

    var S = {
        mode: 'watch',              // watch | controls | shelf | guide | channel | search | proposal | manager | menu | prompt | settings | help
        listId: 'chile', i: 0,      // posición en la lista
        cur: null,                  // canal sintonizado
        prev: null,                 // canal anterior {listId, i, entry}
        token: 0,                   // identifica el último cambio de canal
        videoId: '',                // video pedido al reproductor; vacío mientras se cambia de canal
        rec: null,                  // episodio grabado que se está viendo, si no es una transmisión
        want: null,                 // video que el usuario eligió a mano
        queue: [],                  // los que siguen a ese en la lista de donde salió
        started: '',                // último video que efectivamente empezó a verse
        idle: false,                // el canal no transmite: se ofrecen sus videos y no hay nada puesto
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

    // ---------------------------------------------------------------- listas

    function listById(id) {
        var all = store.allLists();
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
    }
    function currentList() { return listById(S.listId) || TL.PRESETS[0]; }

    // ------------------------------------------- qué transmite cada canal

    var cache = store.loadCache();  // channelId -> {ts, name, avatar, lives, past}
    var blocked = {};               // videos que su dueño no deja ver fuera de YouTube
    var allowed = {};               // y los que ya se comprobó que sí
    var waiting = {};               // channelId -> callbacks de la consulta en curso
    var queue = [];
    var running = 0;
    var saveTimer = null;

    function age(channelId) { return cache[channelId] ? Date.now() - cache[channelId].ts : Infinity; }
    function liveOf(entry) {
        var c = cache[entry.c];
        return c ? yt.pick(c.lives, entry, blocked) : null;
    }
    function livesOf(entry) {
        return ((cache[entry.c] || {}).lives || []).filter(function (l) { return !blocked[l.id]; });
    }
    // unknown | live | videos: si no está transmitiendo, se ofrecen sus últimos videos.
    function status(entry) {
        if (!cache[entry.c] || age(entry.c) > 3 * FRESH) return 'unknown';
        return liveOf(entry) ? 'live' : 'videos';
    }

    var uploads = {};               // channelId -> {until, failed, list} con los videos que subió
    var asking = {};                // channelId -> callbacks de la consulta en curso
    var done = {};                  // videos vistos hasta el final
    var resume = {};                // videoId -> segundo donde quedó

    // Videos y transmisiones pasadas, del más nuevo al más antiguo. null si todavía se consultan.
    function allVideos(channelId) {
        var seen = {};
        if (!uploads[channelId] || (!cache[channelId] && waiting[channelId])) return null;
        return ((cache[channelId] || {}).past || []).concat(uploads[channelId].list).filter(function (v) {
            if (seen[v.id]) return false;
            return (seen[v.id] = true);
        }).map(function (v, i) { return { v: v, i: i }; }).sort(function (a, b) {
            return a.v.age - b.v.age || a.i - b.i;
        }).map(function (x) { return x.v; });
    }
    // En una temática, un canal que también trata otras cosas muestra solo lo que calza.
    function videosOf(entry) {
        var all = allVideos(entry.c);
        var fit = all && all.filter(function (v) { return yt.about(v.title, entry); });
        return fit && fit.length ? fit : all;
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
                until: Date.now() + (err ? MINUTE : 60 * MINUTE),
                failed: !!err, list: list || (u ? u.list : [])
            };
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
            if (S.mode === 'guide') renderGuide();
        });
    }
    function remember(channelId, info) {
        cache[channelId] = {
            ts: Date.now(), name: info.name, avatar: info.avatar,
            lives: info.lives.slice(0, 30), past: info.past.slice(0, 30)
        };
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { store.saveCache(cache); }, 1500);
    }

    // Deja listos los videos de toda la lista para que el cambio de canal sea inmediato.
    function warmList(list, from) {
        var n = list.channels.length;
        for (var d = 0; d < n; d++) {
            var step = d % 2 ? (d + 1) / 2 : -d / 2; // del canal actual hacia afuera
            var entry = list.channels[(((from + step) % n) + n) % n];
            if (age(entry.c) > FRESH * 0.8) refresh(entry.c, false);
        }
    }

    // Imagen de lo que se verá al sintonizar el canal.
    function preview(entry) {
        var live = liveOf(entry);
        if (live) return yt.thumb(live.id);
        var videos = status(entry) === 'videos' && offerOf(entry);
        return videos && videos.length ? yt.still(videos[0].id) : '';
    }
    // Deja listos los canales de arriba y de abajo, que son los próximos del zapping.
    function preloadNear() {
        var list = currentList().channels, n = list.length;
        if (n > 1) { preload(list[(S.i + 1) % n]); preload(list[(S.i - 1 + n) % n]); }
    }
    function preload(entry) {
        function image() {
            var url = preview(entry);
            if (url) new Image().src = url;
        }
        if (status(entry) !== 'videos') return image();
        loadVideos(entry, function () {
            // Los primeros se comprueban ahora, para no ofrecer videos que después no se puedan ver.
            (function next(left) {
                var v = (offerOf(entry) || []).slice(0, 4).filter(function (x) { return !x.live && !allowed[x.id]; })[0];
                if (!v || !left) return image();
                yt.embeddable(v.id, function (ok) { mark(v.id, ok); next(left - 1); });
            })(8);
        });
    }
    // Si no se pudo averiguar se da por bueno: al ponerlo se sabrá.
    function mark(videoId, ok) {
        if (ok === false) blocked[videoId] = true; else allowed[videoId] = true;
    }

    // ---------------------------------------------------------- sintonizar

    var loadTimer = null, retryTimer = null, posterTimer = null, lastZap = 0;
    var comeBack = null;            // pantalla a la que vuelve "Volver" si el video se eligió desde ella

    // chosen: video elegido a mano, en vivo o grabado. queue: los que siguen después.
    // peek: se está mirando desde la guía; todavía no cuenta como cambio de canal.
    function tune(entry, listId, i, chosen, queue, peek) {
        comeBack = null;
        // Solo si alcanzó a partir: antes, la posición sigue siendo la del canal anterior.
        if (S.rec && S.started === S.rec.id && !done[S.rec.id]) resume[S.rec.id] = player.position();
        if (!peek) {
            if (S.mode === 'shelf' || S.mode === 'controls') setMode('watch');
            leaving(entry, listId);
        }
        S.cur = entry;
        if (listId) {
            S.listId = listId;
            S.i = i;
            if (!peek) store.setLast(listId, i);
        }
        S.token++;
        S.tries = 0;
        S.paused = false;
        S.idle = false;
        S.videoId = '';
        S.rec = null;
        S.want = chosen || null;
        S.queue = queue || [];
        S.byChannel = false;
        setRate(1);
        TL.zapStart = Date.now();

        clearTimeout(retryTimer);
        clearTimeout(loadTimer);
        hideNotice();
        // Ya se sabe que no transmite: mostrar sus videos de inmediato.
        if (!chosen && status(entry) === 'videos' && age(entry.c) < FRESH) {
            showVideos(S.token);
            return warmList(currentList(), S.i);
        }
        showPoster(S.want ? yt.still(S.want.id) : preview(entry));
        showOsd(false); // queda visible hasta saber qué transmite el canal

        // Un cambio suelto parte altiro; una ráfaga espera a que el usuario se detenga.
        var now = Date.now();
        var delay = now - lastZap < 600 ? BURST : 0;
        lastZap = now;
        var token = S.token;
        loadTimer = setTimeout(function () { start(token); }, delay);
    }

    // Anota el canal que se deja, para poder volver a él. Si se venía de la guía, es el que se
    // veía antes de abrirla y no los que se fueron mirando.
    function leaving(entry, listId) {
        var from = G.home ? { entry: G.home.entry, listId: G.home.listId, i: G.home.i }
            : S.cur && { entry: S.cur, listId: S.listId, i: S.i };
        G.home = null;
        if (from && from.entry && !(store.same(from.entry, entry) && from.listId === listId)) S.prev = from;
    }

    function start(token) {
        if (token !== S.token) return;
        var entry = S.cur;
        var live = liveOf(entry);
        if (S.want) {
            if (S.want.live) playLive(S.want); else playVideo(S.want);
        } else if (live && age(entry.c) < FRESH) {
            playLive(live);
        } else {
            refresh(entry.c, true, function (err) {
                if (token !== S.token) return;
                var found = liveOf(entry);
                if (found && (!err || age(entry.c) < 3 * FRESH)) return playLive(found);
                if (err) { // sin servicio local: que elija YouTube
                    S.byChannel = true;
                    showOsd(true);
                    return player.loadChannel(entry.c);
                }
                showVideos(token);
            });
        }
        warmList(currentList(), S.i);
    }

    function playLive(live) {
        S.idle = false;
        S.rec = null;
        S.videoId = live.id;
        setRate(1);
        player.load(live.id);
        showOsd(true);
    }

    function playVideo(v) {
        S.idle = false;
        S.rec = v;
        S.videoId = v.id;
        delete done[v.id];
        player.loadRecorded(v.id, resume[v.id]);
        showOsd(true);
    }

    // El canal no está transmitiendo: ofrecer sus últimos videos.
    function showVideos(token) {
        S.idle = true;
        S.videoId = '';
        S.rec = null;
        S.want = null;
        player.stop();
        if (S.mode === 'watch' || S.mode === 'controls') openShelf();
        else if (S.mode === 'guide') renderGuide();
        else showPoster(preview(S.cur), true);
        loadVideos(S.cur, function () {
            if (token !== S.token || !S.idle) return;
            if (S.mode === 'shelf') renderShelf();
            else if (S.mode === 'guide') renderGuide();
            preloadNear();
        });
        retryLater(RETRY_OFFLINE);
    }
    // cb(video): el primero de la lista que se pueda ver fuera de YouTube, o null.
    function firstPlayable(list, cb, left) {
        var v = list.filter(function (e) { return !blocked[e.id]; })[0];
        if (left === undefined) left = 15;
        if (!v || !left) return cb(null);
        if (allowed[v.id]) return cb(v);
        yt.embeddable(v.id, function (ok) {
            mark(v.id, ok);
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
        showOsd(true);
        retryLater(RETRY_OFFLINE / 3);
    }

    // Vuelve a preguntar por el canal hasta que transmita. Si ya se están ofreciendo sus videos,
    // el vivo aparece entre ellos: nada empieza a sonar mientras se elige.
    function retryLater(ms) {
        var token = S.token;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(function () {
            if (token !== S.token || (!S.idle && S.videoId)) return;
            refresh(S.cur.c, true, function (err) {
                if (token !== S.token || (!S.idle && S.videoId)) return;
                var live = liveOf(S.cur);
                if (!live) return S.byChannel && !err ? showVideos(token) : retryLater(ms);
                if (!S.idle) { S.byChannel = false; hideNotice(); return playLive(live); }
                toast(S.cur.n + ' empezó a transmitir');
                if (S.mode === 'shelf') renderShelf();
            });
        }, ms);
    }
    // Los canales chilenos abren una transmisión nueva por programa: si la actual terminó, pasar a la siguiente.
    function followChannel() {
        if (!S.cur || !S.videoId || S.paused || S.rec) return;
        var t = player.times();
        if (t && !t.head) return; // la está viendo atrasada
        var token = S.token, watching = S.videoId;
        refresh(S.cur.c, false, function (err) {
            if (err || token !== S.token || S.videoId !== watching) return;
            var still = cache[S.cur.c].lives.some(function (l) { return l.id === watching; });
            var next = liveOf(S.cur);
            if (!still && next) playLive(next);
        });
    }

    function zap(delta) {
        var list = currentList(), n = list.channels.length;
        if (!n) return toast('Esta lista está vacía. Pulsa OK para agregar canales.');
        var i = (((S.i + delta) % n) + n) % n;
        tune(list.channels[i], list.id, i);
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

    // ------------------------------------------------ información en pantalla

    var osdTimer = null, toastTimer = null;

    function logo(entry, avatar) {
        avatar = avatar || (cache[entry.c] || {}).avatar;
        if (avatar) return '<span class="logo" style="background-image:url(\'' + esc(avatar) + '\')"></span>';
        return '<span class="logo">' + esc(entry.n.charAt(0)) + '</span>';
    }
    function viewers(n) {
        if (!n) return '';
        var t = n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M'
            : n >= 1e4 ? Math.round(n / 1e3) + ' mil'
                : String(n).replace(/(\d)(\d{3})$/, '$1.$2');
        return t + (n === 1 ? ' espectador' : ' espectadores');
    }

    function renderOsd() {
        var entry = S.cur;
        if (!entry) return;
        var list = currentList();
        var inList = list.channels[S.i] && store.same(list.channels[S.i], entry);
        var live = S.want && S.want.live ? S.want : S.rec || S.want ? null : liveOf(entry);
        var t = timesNow();
        S.behind = !!t && t.live && !t.head;
        var meta = [];
        if (S.paused) meta.push('<b class="tag">Pausa</b>');
        else if (live) meta.push(S.behind ? '<b class="tag">Diferido</b>' : '<b class="tag on-air">En vivo</b>');
        else if (S.rec) meta.push('<b class="tag">Video</b>');
        meta.push(esc(inList ? list.name : 'Búsqueda'));
        if (live && live.viewers) meta.push(viewers(live.viewers));
        if (S.rec && S.rec.when) meta.push(esc(S.rec.when));
        if (S.rate !== 1) meta.push('Velocidad ' + rateText(S.rate));
        if (store.has(store.FAV, entry)) meta.push('En favoritos');

        $('osd-num').textContent = inList ? S.i + 1 : '';
        $('osd-meta').innerHTML = meta.join('<i></i>');
        $('osd-name').innerHTML = logo(entry) + '<span>' + esc(entry.n) + '</span>';
        var tuning = !S.videoId && !S.byChannel && $('notice').classList.contains('hidden');
        $('osd-title').textContent = live ? live.title : S.rec ? S.rec.title : tuning ? 'Sintonizando…' : '';
        $('osd-near').innerHTML = nearHtml(list);
        renderLine();
        renderButtons();
    }
    // Los canales vecinos en el zapping; el punto rojo dice que están en vivo.
    function nearHtml(list) {
        var n = list.channels.length;
        return (n > 2 ? [1, -1] : n > 1 ? [1] : []).map(function (d) {
            var k = (((S.i + d) % n) + n) % n;
            return '<div' + (status(list.channels[k]) === 'live' ? ' class="live"' : '') + '><em>' + (d > 0 ? '&#9650;' : '&#9660;') + '</em><b>' + (k + 1) +
                '</b><span>' + esc(list.channels[k].n) + '</span></div>';
        }).join('');
    }

    function showOsd(autoHide) {
        renderOsd();
        if (S.mode !== 'watch' && S.mode !== 'controls') return;
        show('osd', true);
        clearTimeout(osdTimer);
        if (S.mode === 'controls') {
            if (!S.paused) osdTimer = setTimeout(closeControls, CONTROLS_TIME);
        } else if (autoHide) osdTimer = setTimeout(hideOsd, OSD_TIME);
    }
    function hideOsd() {
        clearTimeout(osdTimer);
        show('osd', false);
    }

    // stay: queda hasta que algo la reemplace, porque no hay un video por aparecer.
    function showPoster(url, stay) {
        var el = $('poster');
        el.style.backgroundImage = url ? 'url(' + url + ')' : 'none';
        el.classList.add('on');
        clearTimeout(posterTimer);
        // Si YouTube muestra otra cosa antes del canal (un aviso, por ejemplo), no hay que taparla.
        if (!stay) posterTimer = setTimeout(hidePoster, 5000);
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
        if (!sticky) toastTimer = setTimeout(function () { show('toast', false); }, 2600);
    }

    function tick() {
        var d = new Date();
        $('clock').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }

    // Mantiene visible la fila seleccionada dentro de su columna.
    function scrollTo(box, el) {
        var scroll = box.querySelector('.scroll');
        if (!el) { scroll.style.transform = 'none'; return; }
        var room = box.clientHeight;
        var max = Math.max(0, scroll.scrollHeight - room);
        var y = clamp(el.offsetTop - (room - el.offsetHeight) / 2, 0, max);
        var t = 'translateY(' + -Math.round(y) + 'px)';
        scroll.style.webkitTransform = t;
        scroll.style.transform = t;
    }

    // ------------------------------------------------------------- modos

    var SCREENS = ['shelf', 'guide', 'channel', 'search', 'proposal', 'manager', 'menu', 'prompt', 'settings', 'help'];

    function setMode(mode) {
        S.mode = mode;
        SCREENS.forEach(function (id) { show(id, mode === id); });
        // En la guía el video se ve dentro de la tercera columna.
        document.body.classList.toggle('framed', mode === 'guide');
        if (mode !== 'guide') {
            document.body.classList.remove('lifted');
            clearTimeout(peekTimer);
            G.aim = '';
            if (S.videoId && S.started === S.videoId) hidePoster(); // quedó la imagen de otro canal
        }
        if (mode !== 'watch' && mode !== 'controls') hideOsd();
        $('osd').classList.toggle('full', mode === 'controls');
        opening = '';
        if (mode !== 'search' && mode !== 'prompt') releaseInput();
    }
    function releaseInput() {
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        document.body.focus();
    }
    // Vuelve a lo que estaba puesto, sin pantallas encima.
    function watch() {
        G.home = null;
        if (S.idle) return openShelf();
        setMode('watch');
        showOsd(true);
    }

    // --------------------------------------------------------- controles

    // on: 'line' (línea de tiempo) o 'buttons'. target: segundo elegido que YouTube aún no alcanza.
    var X = { on: 'line', i: 0, target: null, timer: null, settle: 0, last: 0, dir: 0, presses: 0 };
    var RATES = [1, 1.25, 1.5, 1.75, 2, 0.75];

    function openControls() {
        if (S.mode !== 'controls') { X.on = 'line'; X.i = 0; setMode('controls'); }
        showOsd(true);
    }
    function closeControls() {
        if (S.mode !== 'controls') return;
        setMode('watch');
        if (S.paused) showOsd(false); else hideOsd();
    }

    function clockText(seconds) {
        var s = Math.max(0, Math.round(seconds)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
        return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s % 60).slice(-2);
    }
    function rateText(rate) { return String(rate).replace('.', ',') + '×'; }

    // Mientras se cambia de canal, el reproductor todavía habla del anterior.
    function timesNow() { return S.videoId || S.byChannel ? player.times() : null; }

    // Segundo que se muestra: el elegido, mientras el video llega hasta ahí.
    function shownTime(t) {
        if (X.target === null) return t.cur;
        if (X.timer || (Date.now() < X.settle && Math.abs(t.cur - X.target) > 4)) return X.target;
        X.target = null;
        return t.cur;
    }

    function renderLine() {
        var t = timesNow();
        var el = $('osd-line');
        el.classList.toggle('off', !t);
        el.classList.toggle('sel', S.mode === 'controls' && X.on === 'line');
        if (!t) return;
        var at = shownTime(t), behind = t.end - at, moving = X.target !== null;
        var head = t.live && (moving ? behind < 1 : t.head);
        var part = !t.seekable || head ? 100 : clamp(100 * (at - t.start) / (t.end - t.start || 1), 0, 100);
        el.classList.toggle('live', t.live);
        el.classList.toggle('fixed', !t.seekable);
        $('line-done').style.width = $('line-dot').style.left = $('line-tip').style.left = part + '%';
        // En un vivo, cuánto se va atrasado.
        $('line-from').textContent = !t.live ? clockText(at) : head || !t.seekable ? '' : '-' + clockText(behind);
        $('line-tip').textContent = moving ? $('line-from').textContent : '';
        $('line-to').textContent = t.live ? 'En vivo' : clockText(t.end);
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
    function toggleCaptions() {
        var yes = !store.captions();
        store.setCaptions(yes);
        player.setCaptions(yes);
        if (yes) toast('Subtítulos en español, si el video los trae');
        renderOsd();
    }

    function controlButtons() {
        var t = timesNow(), list = [];
        list.push({ label: S.paused ? 'Reanudar' : 'Pausa', run: player.toggle });
        if (t && t.live && !t.head) list.push({ label: 'Volver al vivo', run: function () { X.i = 0; jumpTo(t.end); } });
        if (t && t.seekable) list.push({ label: 'Desde el inicio', run: function () { jumpTo(t.start); } });
        if (S.rec && S.queue.length) {
            list.push({ label: 'Siguiente', run: function () { playNextChosen(function () { showVideos(S.token); }); } });
        }
        list.push({ label: 'Subtítulos: ' + (store.captions() ? 'sí' : 'no'), run: toggleCaptions });
        if (S.rec) {
            list.push({
                label: 'Velocidad: ' + rateText(S.rate), run: function () {
                    setRate(RATES[(RATES.indexOf(S.rate) + 1) % RATES.length]);
                    renderOsd();
                }
            });
        }
        list.push({ label: 'Videos del canal', run: function () { openShelf(watch); } });
        list.push({ label: store.has(store.FAV, S.cur) ? 'Quitar favorito' : 'Favorito', run: function () { toggleFav(S.cur); renderOsd(); } });
        return list;
    }
    function renderButtons() {
        if (S.mode !== 'controls') {
            $('osd-buttons').innerHTML = '<p><b>&#9664; &#9654;</b> retroceder y avanzar &nbsp; <b>&#9650; &#9660;</b> cambiar de canal &nbsp; <b>OK</b> temas y canales</p>';
            return;
        }
        var list = controlButtons();
        X.i = clamp(X.i, 0, list.length - 1);
        $('osd-buttons').innerHTML = list.map(function (b, k) {
            return '<span class="btn' + (X.on === 'buttons' && k === X.i ? ' sel' : '') + '" data-button="' + k + '">' + esc(b.label) + '</span>';
        }).join('');
    }

    function controlsKey(k) {
        if (k === KEY.BACK) return closeControls();
        if (k === KEY.CH_UP || k === KEY.CH_DOWN) return watchKey(k);
        if (X.on === 'line') {
            if (k === KEY.LEFT || k === KEY.RIGHT) return scrub(k === KEY.LEFT ? -1 : 1);
            if (k === KEY.OK) return player.toggle();
            if (k === KEY.UP) { closeControls(); return showOsd(true); }
            if (k === KEY.DOWN) { X.on = 'buttons'; return showOsd(true); }
        } else {
            var list = controlButtons();
            if (k === KEY.LEFT || k === KEY.RIGHT) { X.i = clamp(X.i + (k === KEY.LEFT ? -1 : 1), 0, list.length - 1); return showOsd(true); }
            if (k === KEY.OK) { list[X.i].run(); if (S.mode === 'controls') showOsd(true); return; }
            if (k === KEY.UP) { X.on = 'line'; return showOsd(true); }
            if (k === KEY.DOWN) return;
        }
        watchKey(k);
    }

    // ------------------------------------------------- videos para elegir

    var opening = '';               // video que se está comprobando antes de ponerlo
    var nearTimer = null, checking = {};

    function lengthText(minutes) {
        if (minutes < 60) return minutes + ' min';
        return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
    }
    function videoLine(v) {
        return v.live ? viewers(v.viewers) : [lengthText(v.minutes), v.when].filter(Boolean).join(' · ');
    }
    function videoMark(v) {
        return blocked[v.id] ? 'Solo en YouTube' : v.id === opening ? 'Abriendo…' : v.id === S.videoId ? 'Viendo' : done[v.id] ? 'Visto'
            : resume[v.id] > 60 ? 'Vas en ' + lengthText(Math.round(resume[v.id] / 60)) : '';
    }
    // Filas de video. Solo se dibujan las cercanas: un programa puede traer cien.
    function videoRows(videos, at, focused, attr) {
        var n = videos.length, from = Math.max(0, at - 9), to = Math.min(n, at + 10);
        return '<div style="height:' + from * 10.4 + 'rem"></div>' + videos.slice(from, to).map(function (v, k) {
            k += from;
            return '<div class="row ch vid' + (blocked[v.id] ? ' blocked' : '') + (focused && k === at ? ' sel' : '') + '" data-' + attr + '="' + k + '">' +
                '<span class="shot" style="background-image:url(' + yt.small(esc(v.id)) + ')"></span>' +
                '<div><strong>' + esc(v.title) + '</strong><span>' + esc(videoLine(v)) + '</span></div><small>' +
                (videoMark(v) || (v.live ? '<b class="tag on-air">En vivo</b>' : '')) + '</small></div>';
        }).join('') + '<div style="height:' + (n - to) * 10.4 + 'rem"></div>';
    }

    // Los videos que se están ofreciendo en la pantalla actual y cuál está señalado.
    function onView() {
        if (S.mode === 'channel') return { videos: channelVideos(), at: C.row, reach: 7, draw: renderChannel };
        if (S.mode === 'shelf') return { videos: offerOf(S.cur), at: H.i, reach: 4, draw: renderShelf };
        if (S.mode === 'guide' && G.col === 'videos') return { videos: G.videos, at: G.vid - G.first, reach: 4, draw: renderGuide };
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
            return v && !v.live && !blocked[v.id] && !allowed[v.id] && !checking[v.id];
        })[0];
        if (!next) return;
        checking[next.id] = true;
        yt.embeddable(next.id, function (ok) {
            delete checking[next.id];
            mark(next.id, ok);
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
        if (blocked[v.id]) return toast('Ese video no permite verse fuera de YouTube');
        if (v.live || allowed[v.id]) return go();
        opening = v.id;
        onView().draw();
        yt.embeddable(v.id, function (ok) {
            var here = opening === v.id && S.mode === mode;
            mark(v.id, ok);
            if (!here) return;
            opening = '';
            if (ok !== false) return go();
            toast('Ese video no permite verse fuera de YouTube');
            onView().draw();
        });
    }

    // --------------------------------- fila de videos del canal sintonizado

    // id: el video señalado, para no perderlo si la fila cambia mientras se elige.
    var H = { i: 0, id: '', back: null };
    var CARD = 43;                  // ancho de cada tarjeta con su separación, en rem

    // back: a dónde vuelve si se abrió encima de lo que se está viendo.
    function openShelf(back) {
        H = { i: 0, id: S.videoId, back: back || null };
        setMode('shelf');
        renderShelf();
        var token = S.token;
        function draw() { if (S.mode === 'shelf' && token === S.token) renderShelf(); }
        loadVideos(S.cur, draw);
        if (age(S.cur.c) > FRESH) refresh(S.cur.c, true, draw);
    }

    function renderShelf() {
        var entry = S.cur, list = currentList();
        var inList = list.channels[S.i] && store.same(list.channels[S.i], entry);
        var videos = offerOf(entry), n = videos ? videos.length : 0;
        for (var k = 0; k < n; k++) if (videos[k].id === H.id) H.i = k;
        H.i = clamp(H.i, 0, Math.max(0, n - 1));
        var chosen = videos && videos[H.i];
        if (chosen) H.id = chosen.id;
        if (S.idle) showPoster(chosen ? yt.still(chosen.id) : '', true);

        $('shelf').classList.toggle('over', !S.idle);
        $('shelf-num').textContent = inList ? S.i + 1 : '';
        $('shelf-meta').innerHTML = [esc(inList ? list.name : 'Búsqueda'), livesOf(entry).length ? 'En vivo y últimos videos' : 'No está en vivo: elige uno de sus últimos videos'].join('<i></i>');
        $('shelf-name').innerHTML = logo(entry) + '<span>' + esc(entry.n) + '</span>';
        $('shelf-near').innerHTML = nearHtml(list);
        var html = '';
        if (!videos) html = '<p class="empty">Consultando…</p>';
        else if (!n) html = '<p class="empty">' + ((uploads[entry.c] || {}).failed ? 'YouTube no respondió. Cambia de canal y vuelve a intentarlo.' : 'Este canal no tiene videos que se puedan ver aquí.') + '</p>';
        else for (k = Math.max(0, H.i - 3); k < Math.min(n, H.i + 6); k++) html += card(videos[k], k);
        var scroll = $('shelf-cards').querySelector('.scroll');
        scroll.innerHTML = html;
        // El señalado queda segundo, para ver también el que se dejó atrás.
        var x = 'translateX(' + -clamp((H.i - 1) * CARD, 0, Math.max(0, n * CARD - 173)) + 'rem)';
        scroll.style.webkitTransform = x;
        scroll.style.transform = x;
        $('shelf-foot').innerHTML = '<b>&#9664; &#9654;</b> elegir &nbsp; <b>OK</b> ver &nbsp; ' + (H.back ? '<b>Volver</b> seguir viendo' : '<b>&#9650; &#9660;</b> cambiar de canal');
        checkSoon();
    }
    function card(v, k) {
        var mark = videoMark(v), part = !done[v.id] && v.minutes ? clamp((resume[v.id] || 0) / v.minutes * 100 / 60, 0, 100) : 0;
        return '<div class="card-video' + (k === H.i ? ' sel' : '') + (blocked[v.id] ? ' blocked' : '') + '" style="left:' + k * CARD + 'rem" data-card="' + k + '">' +
            '<div class="card-shot" style="background-image:url(' + yt.small(esc(v.id)) + ')">' +
            (v.live ? '<b class="tag on-air">En vivo</b>' : '<b class="tag">' + lengthText(v.minutes) + '</b>') +
            (part > 1 ? '<i style="width:' + part + '%"></i>' : '') + '</div>' +
            '<strong>' + esc(v.title) + '</strong><span>' + esc(mark || (v.live ? viewers(v.viewers) : v.when)) + '</span></div>';
    }

    function shelfKey(k) {
        if (k !== KEY.OK && opening) opening = ''; // se arrepintió
        var videos = offerOf(S.cur) || [];
        if (k === KEY.LEFT || k === KEY.RIGHT) {
            H.i = clamp(H.i + (k === KEY.LEFT ? -1 : 1), 0, Math.max(0, videos.length - 1));
            H.id = videos[H.i] ? videos[H.i].id : '';
            return renderShelf();
        }
        if (k === KEY.OK || k === KEY.PLAY || k === KEY.PLAY_PAUSE) {
            if (!videos.length) return k === KEY.OK ? openGuide() : undefined;
            if (videos[H.i].id === S.videoId) return watch();
            return tryVideo(videos, H.i, playFromShelf);
        }
        if (k === KEY.BACK && H.back) return H.back();
        if (k === KEY.INFO || k === KEY.REWIND || k === KEY.FORWARD || k === KEY.PAUSE || k === KEY.CAPTION) return;
        watchKey(k);
    }
    function playFromShelf(v, rest) {
        tune(S.cur, listById(S.listId) ? S.listId : null, S.i, v, rest);
        comeBack = function () { comeBack = null; openShelf(watch); };
    }
    // ------------------------------------------------------------- guía

    // Tres columnas: temas, canales y, del canal señalado, lo que transmite y sus videos.
    // vid: posición en la tercera; si hay ventana de video, la ventana es la 0 y la lista parte en 1 (first).
    // pick: el video señalado, para no perderlo si la lista cambia.
    // home: lo que se veía antes de abrir la guía. aim: canal en vivo que está por mostrarse en la ventana.
    var G = { col: 'channels', list: 0, row: 0, vid: 0, pick: '', first: 0, videos: null, home: null, aim: '' };
    var peekTimer = null, sideTimer = null;
    var ACTIONS = [
        { label: 'Buscar en vivo', run: function () { openSearch(null); } },
        { label: 'Crear temática', run: function () { createTopic('', function () { backToGuide('Crear temática'); }); } },
        { label: 'Administrar temáticas', run: function () { openManager(); } },
        { label: 'Configuración', run: function () { openSettings(); } },
        { label: 'Ayuda', run: function () { openHelp(); } }
    ];

    function guideRows() { return store.lists().concat(ACTIONS); }
    function guideList() { return store.lists()[G.list] || null; }

    // Filas de la columna derecha: canales y, en las listas propias, las opciones de la lista.
    function channelRows(list) {
        if (!list) return [];
        var rows = list.channels.map(function (entry, i) { return { entry: entry, i: i }; });
        if (list.own) {
            rows.push({ label: 'Agregar canales', run: function () { openSearch(list.id); } });
            if (!list.fixed) {
                rows.push({ label: 'Sugerir más canales', run: function () { openProposal(list.topic || list.name, list.id, function () { openGuideAt(list.id, 0); }); } });
                rows.push({ label: 'Cambiar nombre', run: function () { renameList(list); } });
                rows.push({ label: 'Eliminar lista', run: function () { confirmDelete(list); } });
            }
        }
        return rows;
    }

    function openGuideAt(listId, row) {
        var at = -1;
        store.lists().forEach(function (l, k) { if (l.id === listId) at = k; });
        if (at < 0) row = 0; // está oculta o ya no existe
        G.list = at < 0 ? 1 : at;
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
        G.home = G.home || {
            token: S.token, entry: S.cur, listId: S.listId, i: S.i, want: S.want, queue: S.queue, back: comeBack
        };
        G.vid = 0;
        G.pick = '';
        setMode('guide');
        renderGuide();
    }
    // Volver: si mirando la guía se cambió de canal, regresa a lo que se veía antes.
    function leaveGuide() {
        var h = G.home;
        if (!h || !h.entry || h.token === S.token) return watch();
        var list = listById(h.listId), i = h.i;
        if (list) list.channels.forEach(function (e, k) { if (store.same(e, h.entry)) i = k; });
        tune(h.entry, h.listId, i, h.want, h.queue, true);
        comeBack = h.back;
        watch();
    }

    // Canal señalado, y si es el que está puesto en el reproductor.
    function guideRow() { return G.col === 'lists' ? null : channelRows(guideList())[G.row] || null; }
    function isTuned(entry) { return !!S.cur && !S.idle && entry.c === S.cur.c; }

    function renderGuide() {
        var lists = store.lists();
        var html = '', heading = '';
        guideRows().forEach(function (row, k) {
            var group = k < lists.length ? (row.own ? 'Mis listas' : 'Temas') : 'Opciones';
            if (group !== heading) { heading = group; html += '<h3>' + group + '</h3>'; }
            var cls = 'row' + (k === G.list ? (G.col === 'lists' ? ' sel' : ' open') : '');
            html += '<div class="' + cls + '" data-list="' + k + '"><span>' + esc(row.name || row.label) + '</span></div>';
        });
        var left = $('guide-lists');
        left.querySelector('.scroll').innerHTML = html;
        scrollTo(left, left.querySelector('.sel, .open'));

        var list = guideList();
        var middle = $('guide-channels');
        middle.querySelector('.panel-head').textContent = list ? list.name : '';
        var rows = channelRows(list);
        G.row = clamp(G.row, 0, Math.max(0, rows.length - 1));
        html = '';
        if (list && list.own && !list.channels.length) {
            html += '<p class="empty">' + (list.fixed
                ? 'Aún no tienes favoritos. Mientras ves un canal, pulsa ▶, baja y elige Favorito.'
                : 'Esta lista está vacía. Agrega los canales que quieras ver.') + '</p>';
        }
        rows.forEach(function (row, k) {
            var cls = 'row' + (k === G.row ? G.col === 'channels' ? ' sel' : G.col === 'videos' ? ' open' : '' : '');
            if (!row.entry) {
                html += '<div class="' + cls + ' action" data-row="' + k + '"><span>' + esc(row.label) + '</span></div>';
                return;
            }
            var st = status(row.entry), live = liveOf(row.entry);
            var tuned = S.cur && list.id === S.listId && row.i === S.i;
            var videos = st === 'videos' && videosOf(row.entry), last = videos && videos[0];
            var line = live && st === 'live' ? live.title : st === 'unknown' ? 'Consultando…'
                : last ? (last.when ? last.when.charAt(0).toUpperCase() + last.when.slice(1) + ' · ' : '') + last.title
                    : videos ? 'Sin videos por ahora' : 'Últimos videos';
            html += '<div class="' + cls + ' ch ' + st + (tuned ? ' tuned' : '') + '" data-row="' + k + '">' +
                '<b>' + (row.i + 1) + '</b>' + logo(row.entry) +
                '<div><strong>' + esc(row.entry.n) + '</strong><span>' + esc(line) + '</span></div>' +
                (st === 'live' ? '<small><b class="tag on-air">En vivo</b></small>' : '') + '</div>';
        });
        var view = middle.querySelector('.viewport');
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel, .open') || view.querySelector('.tuned'));

        renderSide(list, rows[G.row]);
        clearTimeout(sideTimer);
        sideTimer = setTimeout(function () { guideVideos(rows); }, 250);
    }

    // Tercera columna. Con el canal en vivo, una ventana con la transmisión y sus videos debajo;
    // si no transmite, sus últimos videos. Mientras se recorren los temas, lo que está puesto.
    function renderSide(list, row) {
        var side = $('guide-side'), view = side.querySelector('.viewport');
        var entry = G.col === 'lists' ? null : row && row.entry;
        var tuned = entry ? isTuned(entry) : !S.idle && !!S.videoId;
        var live = entry && !tuned && status(entry) === 'live' ? liveOf(entry) : null;
        var windowed = tuned || !!live;
        var inside = tuned ? S.videoId : live ? live.id : '';
        G.first = windowed ? 1 : 0;
        G.videos = entry ? (offerOf(entry) || []).filter(function (v) { return v.id !== inside; }) : [];
        if (G.pick) G.videos.forEach(function (v, k) { if (v.id === G.pick) G.vid = k + G.first; });
        G.vid = clamp(G.vid, 0, Math.max(0, G.videos.length + G.first - 1));
        G.pick = G.vid >= G.first && G.videos.length ? G.videos[G.vid - G.first].id : '';

        document.body.classList.toggle('lifted', windowed);
        side.classList.toggle('windowed', windowed);
        $('guide-frame').classList.toggle('sel', G.col === 'videos' && windowed && G.vid === 0);
        // La imagen del canal señalado tapa el anterior hasta que parta su transmisión.
        if (live) showPoster(yt.thumb(live.id), true);
        else if (tuned && S.videoId && S.started === S.videoId) hidePoster();

        var on = live || (tuned && (S.rec || S.want || liveOf(S.cur)));
        side.querySelector('.panel-head').textContent = windowed || !entry ? '' : 'Últimos videos';
        $('guide-now').innerHTML = !windowed || !on ? '' :
            '<div class="osd-meta">' + [on.minutes ? '<b class="tag">Video</b>' : '<b class="tag on-air">En vivo</b>', esc(entry ? '' : S.cur.n), esc(videoLine(on.minutes ? on : { live: true, viewers: on.viewers }))].filter(Boolean).join('<i></i>') +
            '</div><strong>' + esc(on.title) + '</strong>';

        var at = G.vid - G.first, html = '';
        if (entry && G.videos.length) html = videoRows(G.videos, Math.max(0, at), G.col === 'videos' && at >= 0, 'vid');
        else if (entry && !windowed) html = '<p class="empty">' + (!videosOf(entry) ? 'Consultando…' : (uploads[entry.c] || {}).failed ? 'YouTube no respondió. Espera un momento y vuelve a intentarlo.' : 'Este canal no tiene videos que se puedan ver aquí.') + '</p>';
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));

        $('guide-foot').innerHTML = G.col === 'lists' ? (list ? '<b>&#9654;</b> canales &nbsp; <b>Volver</b> cerrar' : '<b>OK</b> elegir &nbsp; <b>Volver</b> cerrar')
            : !entry ? '<b>OK</b> elegir &nbsp; <b>&#9664;</b> temas'
                : G.col === 'channels' ? '<b>OK</b> ' + (windowed ? 'ver en pantalla completa' : 'elegir un video') + ' &nbsp; <b>&#9654;</b> videos &nbsp; <b>&#9664;</b> temas'
                    : '<b>OK</b> ver &nbsp; <b>&#9664;</b> canales &nbsp; <b>&#9654;</b> programas y opciones';
        if (G.col === 'videos') checkSoon();

        // Al detenerse en un canal en vivo, la ventana lo muestra.
        var aim = live ? list.id + '|' + row.i : '';
        if (aim === G.aim) return;
        G.aim = aim;
        clearTimeout(peekTimer);
        if (aim) peekTimer = setTimeout(function () { tune(entry, list.id, row.i, null, null, true); renderGuide(); }, PEEK);
    }

    // Consulta de a uno los videos de los canales a la vista, partiendo por el señalado.
    var guideAsking = false;
    function guideVideos(rows) {
        if (S.mode !== 'guide') return;
        var here = G.col !== 'lists' && rows[G.row] && rows[G.row].entry;
        if (here && age(here.c) > FRESH) refresh(here.c, true); // el señalado no hace fila
        if (guideAsking) return;
        var next = null, near = 8;
        rows.forEach(function (row, k) {
            var far = Math.abs(k - G.row);
            if (far < near && row.entry && !uploads[row.entry.c] && (status(row.entry) === 'videos' || (far === 0 && G.col !== 'lists'))) { next = row.entry; near = far; }
        });
        if (!next) return;
        guideAsking = true;
        loadVideos(next, function () {
            guideAsking = false;
            if (S.mode === 'guide') renderGuide();
        });
    }

    // Deja en pantalla completa el canal en vivo señalado. Si ya se ve en la ventana, sin recargarlo.
    function enter(entry, list, i) {
        if (!isTuned(entry) || (!S.videoId && !S.byChannel)) { setMode('watch'); return tune(entry, list.id, i); }
        leaving(entry, list.id);
        S.cur = entry;
        S.listId = list.id;
        S.i = i;
        store.setLast(list.id, i);
        watch();
    }

    function guideKey(k) {
        var rows;
        if (k !== KEY.OK) opening = ''; // se arrepintió
        G.pick = '';
        if (k === KEY.BACK) return leaveGuide();
        if (G.col === 'lists') {
            rows = guideRows();
            if (k === KEY.UP || k === KEY.DOWN) {
                G.list = (G.list + (k === KEY.UP ? -1 : 1) + rows.length) % rows.length;
                G.row = 0;
                if (guideList()) warmList(guideList(), 0);
            } else if (k === KEY.OK || k === KEY.RIGHT) {
                if (rows[G.list].run) { if (k === KEY.OK) rows[G.list].run(); return; }
                G.col = 'channels';
                G.row = rows[G.list].id === S.listId ? S.i : 0;
                G.vid = 0;
            }
            return renderGuide();
        }

        var list = guideList();
        rows = channelRows(list);
        var row = rows[G.row], was = G.row;
        if (G.col === 'videos' && row && row.entry) {
            var n = G.videos.length + G.first;
            if (k === KEY.UP) G.vid = Math.max(0, G.vid - 1);
            else if (k === KEY.DOWN) G.vid = Math.min(n - 1, G.vid + 1);
            else if (k === KEY.CH_UP) G.vid = clamp(G.vid - 4, 0, n - 1);
            else if (k === KEY.CH_DOWN) G.vid = clamp(G.vid + 4, 0, n - 1);
            else if (k === KEY.LEFT) G.col = 'channels';
            else if (k === KEY.RIGHT) return openChannel(row.entry, function () { openGuideAt(list.id, row.i); }, list, row.i);
            else if (k === KEY.OK) {
                if (G.vid < G.first) return enter(row.entry, list, row.i);
                return tryVideo(G.videos, G.vid - G.first, function (v, rest) { playFromGuide(row.entry, list, row.i, v, rest); });
            }
            return renderGuide();
        }

        if (k === KEY.UP) G.row = (G.row - 1 + rows.length) % rows.length;
        else if (k === KEY.DOWN) G.row = (G.row + 1) % rows.length;
        else if (k === KEY.CH_UP) G.row = clamp(G.row - 7, 0, rows.length - 1);
        else if (k === KEY.CH_DOWN) G.row = clamp(G.row + 7, 0, rows.length - 1);
        else if (k === KEY.LEFT) G.col = 'lists';
        else if (k === KEY.OK && row && row.run) return row.run();
        else if (k === KEY.OK && row && (G.first || status(row.entry) === 'unknown')) return enter(row.entry, list, row.i);
        else if ((k === KEY.OK || k === KEY.RIGHT) && row && row.entry && G.videos.length) {
            G.col = 'videos';
            G.vid = Math.min(G.first, G.videos.length + G.first - 1);
        }
        if (G.row !== was) G.vid = 0;
        renderGuide();
    }

    function playFromGuide(entry, list, i, v, rest) {
        setMode('watch');
        tune(entry, list.id, i, v, rest);
        comeBack = function () {
            comeBack = null;
            openGuideAt(list.id, i);
            // Quedar en el que sigue al que se está viendo, que pasó a la ventana.
            G.col = 'videos';
            (offerOf(entry) || []).forEach(function (x, k) { if (x.id === S.videoId) G.vid = k + 1; });
            G.pick = '';
            renderGuide();
        };
    }
    // -------------------------------------------------- menú de opciones

    var M = { items: [], i: 0, back: null };

    function openMenu(title, items, back) {
        M = { items: items, i: 0, back: back };
        $('menu-title').textContent = title;
        setMode('menu');
        renderMenu();
    }
    function renderMenu() {
        $('menu-items').innerHTML = M.items.map(function (it, k) {
            return '<div class="row' + (k === M.i ? ' sel' : '') + '" data-item="' + k + '"><span>' + esc(it.label) + '</span></div>';
        }).join('');
    }
    function menuKey(k) {
        if (k === KEY.UP || k === KEY.DOWN) {
            M.i = (M.i + (k === KEY.UP ? -1 : 1) + M.items.length) % M.items.length;
            renderMenu();
        } else if (k === KEY.OK) M.items[M.i].run();
        else if (k === KEY.BACK || k === KEY.LEFT) M.back();
    }

    function moveChannel(list, i, delta) {
        var to = store.move(list.id, i, delta);
        if (S.listId === list.id) {
            if (S.i === i) S.i = to;
            else if (S.i === to) S.i = i;
        }
        openGuideAt(list.id, to);
    }

    function removeChannel(list, i) {
        store.remove(list.id, list.channels[i]);
        if (S.listId === list.id && S.i >= i && S.i > 0) S.i--;
    }

    function chooseList(entry, back) {
        var items = store.customLists().map(function (l) {
            var has = store.has(l.id, entry);
            return {
                label: l.name + (has ? ' (ya está)' : ''),
                run: function () { store.add(l.id, entry); toast(entry.n + ' está en ' + l.name); back(); }
            };
        });
        items.push({ label: 'Crear lista nueva', run: function () { createList(entry, back); } });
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

    // ------------------------------------------------------ listas propias

    var P = { ok: null, back: null };

    function openPrompt(label, value, ok, back, hint) {
        P = { ok: ok, back: back };
        $('prompt-label').textContent = label;
        $('prompt-hint').textContent = hint || 'Escribe el nombre y pulsa Listo. Volver cancela.';
        $('prompt-input').value = value;
        setMode('prompt');
        $('prompt-input').focus();
    }

    function createList(entry, done, cancel) {
        var back = cancel || function () { if (S.cur) openGuide(); else watch(); };
        openPrompt('Nombre de la lista nueva', '', function (name) {
            var id = store.createList(name);
            if (entry) { store.add(id, entry); toast(entry.n + ' está en ' + name); }
            done(id);
        }, entry ? done : back);
    }
    function renameList(list, after) {
        var back = after || function () { openGuideAt(list.id, 0); };
        openPrompt('Nuevo nombre', list.name, function (name) { store.renameList(list.id, name); back(); }, back);
    }
    function confirmDelete(list, after) {
        var back = after || function () { openGuideAt(list.id, 0); };
        openMenu('¿Eliminar ' + list.name + '?', [
            { label: 'Conservar', run: back },
            {
                label: 'Eliminar lista', run: function () {
                    store.deleteList(list.id);
                    if (S.listId === list.id) { S.listId = TL.PRESETS[0].id; S.i = 0; }
                    toast(list.name + ' eliminada');
                    if (after) after(); else openGuideAt(TL.PRESETS[0].id, 0);
                }
            }
        ], back);
    }

    // ----------------------------------------------------------- búsqueda

    var IDEAS = ['noticias chile en vivo', 'fútbol en vivo', 'radio en vivo', 'música en vivo', 'cámaras en vivo', 'documentales en vivo', 'dibujos animados en vivo', 'videojuegos en vivo'];
    var Q = { target: null, rows: null, i: 0, typing: true, text: '', busy: false, seq: 0 };

    function openSearch(listId) {
        Q.target = listId;
        Q.rows = null;
        Q.i = 0;
        Q.text = '';
        Q.busy = false;
        $('search-input').value = '';
        setMode('search');
        typing(true);
    }

    function typing(yes) {
        Q.typing = yes;
        if (yes) $('search-input').focus(); else releaseInput();
        renderSearch();
    }

    function searchRows() { return Q.rows || IDEAS; }

    function resultEntry(r) {
        var e = { n: r.channel, c: r.channelId };
        if (r.id) { e.v = r.id; e.t = r.title; }
        return e;
    }

    function renderSearch() {
        var box = $('search');
        var list = Q.target && listById(Q.target);
        box.querySelector('.panel-head').textContent = list ? 'Agregar a ' + list.name : 'Buscar en vivo';
        var html = '';
        if (Q.busy) html = '<p class="empty">Buscando…</p>';
        else if (Q.text && Q.rows && !Q.rows.length) html = '<p class="empty">Nadie está transmitiendo eso ahora. Prueba con otras palabras o con el @usuario del canal.</p>';
        else {
            if (!Q.rows) html += '<h3>Ideas</h3>';
            searchRows().forEach(function (r, k) {
                var cls = 'row' + (!Q.typing && k === Q.i ? ' sel' : '');
                if (typeof r === 'string') {
                    html += '<div class="' + cls + '" data-hit="' + k + '"><span>' + esc(r) + '</span></div>';
                    return;
                }
                var added = Q.target && store.has(Q.target, resultEntry(r));
                html += '<div class="' + cls + ' ch" data-hit="' + k + '">' +
                    '<span class="shot"' + (r.id ? ' style="background-image:url(https://i.ytimg.com/vi/' + esc(r.id) + '/mqdefault.jpg)"' : '') + '></span>' +
                    '<div><strong>' + esc(r.channel) + '</strong><span>' + esc(r.title) + '</span></div>' +
                    '<small>' + (added ? 'Agregado' : viewers(r.viewers)) + '</small></div>';
            });
        }
        var view = box.querySelector('.viewport');
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));
        box.querySelector('.panel-foot').innerHTML = Q.typing ? '<b>&#9660;</b> ir a la lista'
            : Q.rows ? (Q.target ? '<b>OK</b> agregar o quitar' : '<b>OK</b> opciones') + ' &nbsp; <b>&#9650;</b> escribir de nuevo'
                : '<b>OK</b> buscar esto';
    }

    function runSearch(text) {
        text = text.trim();
        if (!text) return;
        var seq = ++Q.seq;
        Q.text = text;
        Q.busy = true;
        Q.rows = [];
        Q.i = 0;
        $('search-input').value = text;
        typing(false);
        yt.search(text, function (err, rows) {
            if (seq !== Q.seq) return;
            Q.busy = false;
            Q.rows = rows || [];
            if (err) {
                Q.rows = null;
                Q.text = '';
                toast('La búsqueda no respondió. Revisa la conexión de la TV e intenta otra vez.');
            }
            if (S.mode !== 'search') return;
            if (!searchRows().length) typing(true); else renderSearch();
        });
    }

    function pickResult(r) {
        var entry = resultEntry(r);
        if (Q.target) {
            if (store.has(Q.target, entry)) {
                var list = listById(Q.target);
                list.channels.some(function (e, i) {
                    if (store.same(e, entry)) { removeChannel(list, i); return true; }
                    return false;
                });
            } else store.add(Q.target, entry);
            return renderSearch();
        }
        var back = function () { setMode('search'); typing(false); };
        openMenu(entry.n, [
            { label: 'Ver ahora', run: function () { setMode('watch'); tune(entry); } },
            {
                label: store.has(store.FAV, entry) ? 'Quitar de favoritos' : 'Agregar a favoritos',
                run: function () { toggleFav(entry); back(); }
            },
            { label: 'Agregar a otra lista', run: function () { chooseList(entry, back); } },
            { label: 'Videos del canal', run: function () { openChannel(entry, back); } }
        ], back);
    }

    function leaveSearch() {
        Q.seq++;
        if (Q.target) openGuideAt(Q.target, 0); else openGuide();
    }

    function searchKey(k) {
        var rows = searchRows();
        if (k === KEY.BACK) return leaveSearch();
        if (Q.busy) return;
        if (k === KEY.UP) { if (Q.i === 0) return typing(true); Q.i--; }
        else if (k === KEY.DOWN) Q.i = Math.min(Q.i + 1, rows.length - 1);
        else if (k === KEY.OK && rows[Q.i]) {
            if (typeof rows[Q.i] === 'string') return runSearch(rows[Q.i]);
            return pickResult(rows[Q.i]);
        }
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
        if (list && list.own) {
            if (i > 0) option('Subir un lugar', function () { moveChannel(list, i, -1); });
            if (i < list.channels.length - 1) option('Bajar un lugar', function () { moveChannel(list, i, 1); });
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
        var at = 0, html = '', heading = '';
        tabs.forEach(function (t, k) { if (t.key === C.key) at = k; });
        C.key = tabs[at].key;
        tabs.forEach(function (t, k) {
            if (t.group !== heading) { heading = t.group; html += '<h3>' + esc(heading) + '</h3>'; }
            html += '<div class="row' + (k === at ? (C.col === 'tabs' ? ' sel' : ' open') : '') + '" data-tab="' + k + '"><span>' + esc(t.name) + '</span>' +
                (t.count ? '<small>' + t.count + '</small>' : '') + '</div>';
        });
        var left = $('channel-tabs');
        left.querySelector('.scroll').innerHTML = html;
        scrollTo(left, left.querySelector('.sel, .open'));

        var right = $('channel-videos'), view = right.querySelector('.viewport');
        var tab = tabs[at], videos = tab.run ? [] : channelVideos();
        var n = videos ? videos.length : 0;
        C.row = clamp(C.row, 0, Math.max(0, n - 1));
        right.querySelector('.panel-head').textContent = tab.run ? C.entry.n : tab.name;
        var failed = (C.key === 'recent' ? uploads[C.entry.c] : programVideos[C.key] || {}) || {};
        if (tab.run) html = '';
        else if (!videos) html = '<p class="empty">Consultando…</p>';
        else if (!n) html = '<p class="empty">' + (failed.failed ? 'YouTube no respondió. Espera un momento y vuelve a entrar.' : 'No hay videos que se puedan ver aquí.') + '</p>';
        else html = videoRows(videos, C.row, C.col === 'videos', 'video');
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));
        right.querySelector('.panel-foot').innerHTML = tab.run ? '<b>OK</b> elegir'
            : C.col === 'tabs' ? '<b>&#9654;</b> elegir un video &nbsp; <b>Volver</b> salir'
                : '<b>OK</b> ver &nbsp; <b>&#9664;</b> programas y opciones &nbsp; <b>Volver</b> salir';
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

    // Con listId, propone canales que esa temática todavía no tiene.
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
        return [{ label: N.listId ? 'Agregar ' + many : 'Guardar temática con ' + many, run: saveProposal }];
    }

    function saveProposal() {
        var chosen = chosenOnes();
        if (!chosen.length) return toast('Elige al menos un canal');
        var id = N.listId;
        // Lo ya consultado queda listo: así el primer cambio de canal es inmediato.
        chosen.forEach(function (r) {
            remember(r.entry.c, r.info);
            uploads[r.entry.c] = { until: Date.now() + 60 * MINUTE, failed: false, list: r.uploads };
        });
        if (id) chosen.forEach(function (r) { store.add(id, r.entry); });
        else id = store.createList(N.topic, N.topic, chosen.map(function (r) { return r.entry; }));
        toast(N.listId ? 'Canales agregados' : N.topic + ' está en tus listas');
        openGuideAt(id, N.listId ? listById(id).channels.length - chosen.length : 0);
    }

    function renderProposal() {
        var box = $('proposal'), view = box.querySelector('.viewport');
        var text = '', html = '', p = N.progress;
        box.querySelector('.panel-head').textContent = N.listId ? 'Más canales para ' + listById(N.listId).name : N.topic;
        if (!N.rows) {
            text = !p || p.step === 'search' ? 'Buscando canales que hablen de esto…'
                : 'Revisando ' + p.done + ' de ' + p.total + ' canales: que hablen del tema, sigan activos y se puedan ver aquí';
            var part = !p ? 0 : p.step === 'search' ? 25 * p.done / p.total : 25 + 75 * p.done / (p.total || 1);
            html = '<div class="bar"><i style="width:' + Math.round(part) + '%"></i></div>' +
                (p && p.found && p.step === 'check' ? '<p class="empty">' + p.found + (p.found === 1 ? ' canal encontrado' : ' canales encontrados') + '</p>' : '');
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
                html += '<div class="row action' + (k === N.row ? ' sel' : '') + '" data-pick="' + k + '"><span>' + esc(a.label) + '</span></div>';
            });
            var heading = '';
            N.rows.forEach(function (r, k) {
                var group = r.live ? 'En vivo ahora' : 'Con videos para ver cuando quieras';
                if (group !== heading) { heading = group; html += '<h3>' + group + '</h3>'; }
                k += acts.length;
                var v = r.live || r.latest;
                html += '<div class="row ch' + (r.on ? '' : ' off') + (k === N.row ? ' sel' : '') + '" data-pick="' + k + '">' +
                    '<b>' + (r.on ? '<i class="check"></i>' : '') + '</b>' + logo(r.entry, r.info.avatar) +
                    '<div><strong>' + esc(r.entry.n) + '</strong><span>' + esc(v ? v.title : '') + '</span></div>' +
                    '<small>' + (r.live ? '<b class="tag on-air">En vivo</b>' : esc(v ? v.when : '')) + '</small></div>';
            });
        }
        $('proposal-text').textContent = text;
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));
        box.querySelector('.panel-foot').innerHTML = !N.rows || !N.rows.length ? '<b>Volver</b> cancelar'
            : N.row ? '<b>OK</b> incluir o quitar &nbsp; <b>&#9654;</b> ver sus videos &nbsp; <b>Volver</b> cancelar'
                : '<b>OK</b> guardar &nbsp; <b>&#9660;</b> revisar los canales &nbsp; <b>Volver</b> cancelar';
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

    // --------------------------------------- administrador de temáticas

    var A = { row: 0, moving: false };

    function managerRows() {
        var back = function () { openManager(); };
        return [
            { label: 'Crear temática', run: function () { createTopic('', back); } },
            { label: 'Crear lista vacía', run: function () { createList(null, openManager, back); } }
        ].concat(store.allLists());
    }
    function openManager(listId) {
        A.moving = false;
        if (listId) managerRows().forEach(function (r, k) { if (r.id === listId) A.row = k; });
        setMode('manager');
        renderManager();
    }

    function renderManager() {
        var box = $('manager'), view = box.querySelector('.viewport');
        var rows = managerRows(), html = '', heading = '';
        A.row = clamp(A.row, 0, rows.length - 1);
        rows.forEach(function (r, k) {
            var group = r.run ? '' : r.own ? 'Mis listas' : 'Temáticas incluidas';
            if (group !== heading) { heading = group; html += '<h3>' + group + '</h3>'; }
            var hidden = !r.run && store.hidden(r.id);
            html += '<div class="row' + (r.run ? ' action' : '') + (hidden ? ' off' : '') + (k === A.row ? ' sel' : '') + '" data-manage="' + k + '">' +
                '<span>' + esc(r.label || r.name) + '</span>' +
                (r.run ? '' : '<small>' + r.channels.length + (r.channels.length === 1 ? ' canal' : ' canales') + '</small><small>' +
                    (A.moving && k === A.row ? '&#9650; &#9660; mover' : hidden ? 'Oculta' : '') + '</small>') + '</div>';
        });
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));
        box.querySelector('.panel-foot').innerHTML = A.moving ? '<b>&#9650; &#9660;</b> mover &nbsp; <b>OK</b> dejar aquí'
            : '<b>OK</b> ' + (rows[A.row].run ? 'elegir' : 'opciones') + ' &nbsp; <b>Volver</b> a la guía';
    }

    function managerKey(k) {
        var rows = managerRows(), row = rows[A.row];
        if (A.moving) {
            if (k === KEY.UP || k === KEY.DOWN) {
                store.moveList(row.id, k === KEY.UP ? -1 : 1);
                return openManagerMoving(row.id);
            }
            A.moving = false;
        } else if (k === KEY.UP) A.row = (A.row - 1 + rows.length) % rows.length;
        else if (k === KEY.DOWN) A.row = (A.row + 1) % rows.length;
        else if (k === KEY.CH_UP) A.row = clamp(A.row - 8, 0, rows.length - 1);
        else if (k === KEY.CH_DOWN) A.row = clamp(A.row + 8, 0, rows.length - 1);
        else if (k === KEY.BACK || k === KEY.LEFT) return backToGuide('Administrar temáticas');
        else if (k === KEY.OK && row.run) return row.run();
        else if ((k === KEY.OK || k === KEY.RIGHT) && !row.run) return manageMenu(row);
        renderManager();
    }
    function openManagerMoving(listId) {
        openManager(listId);
        A.moving = true;
        renderManager();
    }

    function manageMenu(list) {
        var back = function () { openManager(list.id); };
        var hidden = store.hidden(list.id);
        var items = [];
        if (!hidden) items.push({ label: 'Ver sus canales', run: function () { openGuideAt(list.id, 0); } });
        if (list.own && !list.fixed) {
            items.push({ label: 'Sugerir más canales', run: function () { openProposal(list.topic || list.name, list.id, back); } });
            items.push({ label: 'Cambiar nombre', run: function () { renameList(list, back); } });
        }
        if (!list.own) {
            items.push({
                label: 'Hacer una copia editable', run: function () {
                    var id = store.createList(list.name, '', list.channels);
                    store.setHidden(list.id, true);
                    toast('Copia lista en Mis listas. La original quedó oculta.');
                    openManager(id);
                }
            });
        }
        if (!list.fixed) {
            items.push({ label: 'Cambiar de lugar', run: function () { openManagerMoving(list.id); } });
            items.push({
                label: hidden ? 'Mostrar' : 'Ocultar', run: function () {
                    var others = store.lists().filter(function (l) { return l.id !== list.id && l.channels.length; });
                    if (!hidden && !others.length) toast('Deja al menos una temática a la vista');
                    else store.setHidden(list.id, !hidden);
                    back();
                }
            });
        }
        if (list.own && !list.fixed) items.push({ label: 'Eliminar', run: function () { confirmDelete(list, openManager); } });
        openMenu(list.name, items, back);
    }

    // ----------------------------------------------------- configuración

    var themeAt = 0;

    function openSettings() {
        var using = TL.themeIndex(store.theme());
        var image = S.cur && preview(S.cur);
        // Cada miniatura es una copia de la barra del canal que se está viendo.
        renderOsd();
        var bar = $('osd').innerHTML.replace(/ id="[^"]*"/g, '');
        $('themes').innerHTML = TL.THEMES.map(function (t, k) {
            return '<div class="row theme" data-theme="' + k + '">' +
                '<div class="theme-shot"' + (image ? ' style="background-image:url(' + esc(image) + ')"' : '') + '>' +
                '<div class="theme-screen"><div class="osd t-' + t.id + '">' + bar + '</div></div></div>' +
                '<div class="theme-text">' + (k === using ? '<i>En uso</i>' : '') +
                '<strong>' + esc(t.name) + '</strong><em>' + esc(t.about) + '</em></div></div>';
        }).join('');
        setMode('settings');
        pointTheme(using);
    }

    // Al pasar por un tema, la pantalla ya se ve con él. Se guarda solo con OK.
    function pointTheme(k) {
        themeAt = k;
        var cards = $('themes').children;
        for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('sel', i === k);
        TL.applyTheme(TL.THEMES[k].id);
    }

    function settingsKey(k) {
        var n = TL.THEMES.length, to = themeAt;
        if (k === KEY.LEFT) to--;
        else if (k === KEY.RIGHT) to++;
        else if (k === KEY.OK) {
            store.setTheme(TL.THEMES[themeAt].id);
            toast('Tema ' + TL.THEMES[themeAt].name);
            return watch();
        } else if (k === KEY.BACK) {
            TL.applyTheme(store.theme());
            setMode('guide');
            return renderGuide();
        }
        if (to !== themeAt && to >= 0 && to < n) pointTheme(to);
    }

    // ------------------------------------------------------------- ayuda

    function openHelp() {
        var rows = [
            ['&#9650; &#9660; o CH', 'Cambiar de canal. Si no está en vivo, eliges uno de sus últimos videos'],
            ['&#9664; &#9654;', 'Retroceder y avanzar, también en vivo'],
            ['&#9664; &#9654; y &#9660;', 'Pausa, subtítulos, velocidad y videos del canal'],
            ['OK', 'Abrir los temas, sus canales y los videos de cada uno'],
            ['0 – 9', 'Ir directo a un número de canal'],
            ['<i class="k red"></i>', 'Guardar o quitar de favoritos'],
            ['<i class="k green"></i>', 'Buscar canales en vivo'],
            ['<i class="k yellow"></i>', 'Agregar este canal a una lista'],
            ['<i class="k blue"></i>', 'Volver al canal anterior']
        ];        $('help').innerHTML = '<div class="card"><h2>Tu control remoto</h2>' + rows.map(function (r) {
            return '<div class="help-row"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>';
        }).join('') + '<div class="panel-foot"><b>OK</b> empezar a ver</div></div>';
        setMode('help');
    }

    // ------------------------------------------------------------ teclado

    function exitApp() {
        try { window.tizen.application.getCurrentApplication().exit(); return; } catch (e) { }
        if (history.length > 1) history.go(1 - history.length);
        else toast('Usa el botón Home del control para salir');
    }

    function watchKey(k) {
        switch (k) {
            case KEY.CH_UP: case KEY.UP: return zap(1);
            case KEY.CH_DOWN: case KEY.DOWN: return zap(-1);
            case KEY.LEFT: openControls(); return scrub(-1);
            case KEY.RIGHT: openControls(); return scrub(1);
            case KEY.REWIND: openControls(); return scrub(-1, 30);
            case KEY.FORWARD: openControls(); return scrub(1, 30);
            case KEY.OK: case KEY.CH_LIST: case KEY.GUIDE: return openGuide();
            case KEY.INFO: return openControls();
            case KEY.CAPTION: openControls(); return toggleCaptions();
            case KEY.BLUE: case KEY.PREV_CH: return backToPrevious();
            case KEY.RED: toggleFav(S.cur); return showOsd(true);
            case KEY.GREEN: return openSearch(null);
            case KEY.YELLOW: return chooseList(S.cur, watch);
            case KEY.PLAY_PAUSE: openControls(); return player.toggle();
            case KEY.PLAY: return player.play();
            case KEY.PAUSE: case KEY.STOP: openControls(); return player.pause();
            case KEY.BACK:
                if (comeBack) return comeBack();
                return openMenu('¿Salir de TubeLive?', [
                    { label: 'Seguir viendo', run: watch },
                    { label: 'Salir', run: exitApp }
                ], watch);
        }
        if (k >= 48 && k <= 57) dial(k - 48);
    }
    function onKey(ev) {
        var k = ev.keyCode;
        var input = document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement : null;
        if (k === KEY.ESC) k = KEY.BACK;
        if (k === KEY.PAGE_UP) k = KEY.CH_UP;
        if (k === KEY.PAGE_DOWN) k = KEY.CH_DOWN;
        if (k === KEY.SPACE && !input) k = KEY.PLAY_PAUSE;

        player.restoreSound();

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
                else if (down) typing(false);
                else if (k === KEY.IME_CANCEL) typing(false);
                else leaveSearch();
            }
            return;
        }

        if (k === KEY.OK && ev.repeat) return;
        ev.preventDefault();
        switch (S.mode) {
            case 'watch': return watchKey(k);
            case 'controls': return controlsKey(k);
            case 'shelf': return shelfKey(k);
            case 'guide': return guideKey(k);
            case 'channel': return channelKey(k);
            case 'manager': return managerKey(k);
            case 'proposal': return proposalKey(k);
            case 'menu': return menuKey(k);
            case 'search': return searchKey(k);
            case 'prompt': return P.back();
            case 'settings': return settingsKey(k);
            case 'help':
                if (k === KEY.OK || k === KEY.BACK) { store.setHelpSeen(); watch(); }
        }
    }

    // Clics: sirven para probar en el computador y para controles con puntero.
    function onClick(ev) {
        player.restoreSound();
        var el = ev.target;
        while (el && el !== document.body && !(el.dataset && Object.keys(el.dataset).length)) el = el.parentNode;
        if (!el || el === document.body) {
            if (S.mode === 'watch') openGuide();
            return;
        }
        var d = el.dataset;
        if (d.list !== undefined) { G.col = 'lists'; G.list = +d.list; guideKey(KEY.OK); }
        else if (d.row !== undefined) { G.col = 'channels'; G.row = +d.row; guideKey(KEY.OK); }
        else if (d.vid !== undefined) { G.col = 'videos'; G.vid = +d.vid + G.first; guideKey(KEY.OK); }
        else if (d.card !== undefined) { H.i = +d.card; H.id = ''; shelfKey(KEY.OK); }
        else if (d.button !== undefined) { X.on = 'buttons'; X.i = +d.button; controlsKey(KEY.OK); }
        else if (d.tab !== undefined) { C.col = 'tabs'; pickTab(channelTabs()[+d.tab]); channelKey(KEY.OK); }
        else if (d.video !== undefined) { C.col = 'videos'; C.row = +d.video; channelKey(KEY.OK); }
        else if (d.manage !== undefined) { A.row = +d.manage; managerKey(KEY.OK); }
        else if (d.pick !== undefined) { N.row = +d.pick; proposalKey(KEY.OK); }
        else if (d.item !== undefined) { M.i = +d.item; menuKey(KEY.OK); }
        else if (d.theme !== undefined) { pointTheme(+d.theme); settingsKey(KEY.OK); }
        else if (d.hit !== undefined) { Q.typing = false; Q.i = +d.hit; searchKey(KEY.OK); }
    }

    // ----------------------------------------------------------- arranque

    // Evento atrasado del canal anterior: llega cuando el usuario ya cambió.
    function stale(videoId) {
        return !S.byChannel && (!S.videoId || (!!videoId && videoId !== S.videoId));
    }

    player.init({
        playing: function (videoId) {
            if (stale(videoId)) return;
            S.started = S.videoId;
            S.paused = false;
            S.tries = 0;
            if (TL.zapStart) { TL.lastZapMs = Date.now() - TL.zapStart; TL.zapStart = 0; }
            hidePoster();
            hideNotice();
            showOsd(true);
            if (S.mode === 'guide') renderGuide();
            preloadNear();
        },
        paused: function () { S.paused = true; showOsd(false); },
        ended: function () {
            if (!S.cur || !S.videoId) return;
            var token = S.token, finished = S.videoId, video = !!S.rec;
            if (video) { done[finished] = true; delete resume[finished]; }
            playNextChosen(function () {
                if (video) return showVideos(token);
                refresh(S.cur.c, true, function () {
                    if (token !== S.token) return;
                    var next = liveOf(S.cur);
                    if (next && next.id !== finished) playLive(next); else showVideos(token);
                });
            });
        },
        error: function (code, videoId) {
            if (stale(videoId)) return;
            if (code === 153) {
                hidePoster();
                return showNotice('YouTube rechazó el reproductor', 'No recibió el origen de la app (error 153). Cierra y vuelve a abrir TubeLive desde TizenBrew.');
            }
            if (!S.videoId) return noSignal();
            // 100: ya no existe. 101 y 150: el dueño no permite verlo en otras apps. Probar otra señal del canal.
            blocked[S.videoId] = true;
            if (S.want) toast('Ese video no permite verse fuera de YouTube');
            if (S.tries++ >= 3) return showVideos(S.token);
            playNextChosen(function () {
                var next = liveOf(S.cur);
                if (next) playLive(next); else showVideos(S.token);
            });
        },
        muted: function (yes) {
            if (yes) toast('Sin sonido. Pulsa cualquier tecla para activarlo.', true);
            else show('toast', false);
        }
    });

    // Estas teclas no existen en todos los controles: si la TV no las conoce, se ignoran.
    ['ChannelList', 'PreviousChannel', 'Guide', 'Info', 'Caption', 'MediaStop', 'MediaRewind', 'MediaFastForward'].forEach(function (name) {
        try { window.tizen.tvinputdevice.registerKey(name); } catch (e) { }
    });

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick);
    // Si el iframe de YouTube se queda con el foco, el control deja de llegar a la app.
    setInterval(function () {
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') releaseInput();
    }, 400);

    player.setCaptions(store.captions());
    tick();
    setInterval(tick, 5000);
    setInterval(function () { if (!$('osd').classList.contains('hidden')) renderLine(); }, 500);
    setInterval(followChannel, 3 * MINUTE);
    setInterval(function () { warmList(currentList(), S.i); }, 5 * MINUTE);

    var last = store.last();
    var list = last && listById(last.list);
    if (!list || !list.channels.length) { list = TL.PRESETS[0]; last = { i: 0 }; }
    var first = clamp(last.i || 0, 0, list.channels.length - 1);
    tune(list.channels[first], list.id, first);
    if (!store.helpSeen()) openHelp();

    TL.state = S;
})();
