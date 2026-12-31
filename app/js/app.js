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
        PLAY_PAUSE: 10252, PLAY: 415, PAUSE: 19,
        IME_DONE: 65376, IME_CANCEL: 65385
    };

    var MINUTE = 60 * 1000;
    var FRESH = 10 * MINUTE;        // hasta aquí se confía en el video guardado sin volver a preguntar
    var BURST = 260;                // ms de espera cuando se pulsan varios cambios seguidos
    var OSD_TIME = 4500;
    var RETRY_OFFLINE = 45 * 1000;

    var S = {
        mode: 'watch',              // watch | guide | search | menu | prompt | help
        listId: 'chile', i: 0,      // posición en la lista
        cur: null,                  // canal sintonizado
        prev: null,                 // canal anterior {listId, i, entry}
        token: 0,                   // identifica el último cambio de canal
        videoId: '',                // video pedido al reproductor; vacío mientras se cambia de canal
        rec: null,                  // episodio grabado que se está viendo, si no es una transmisión
        want: null,                 // episodio que el usuario eligió a mano
        started: '',                // último video que efectivamente empezó a verse
        byChannel: false,           // la señal la eligió YouTube, sin pasar por el servicio local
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
        var all = store.lists();
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
    }
    function currentList() { return listById(S.listId) || TL.PRESETS[0]; }

    // ------------------------------------------- qué transmite cada canal

    var cache = store.loadCache();  // channelId -> {ts, name, avatar, lives, past}
    var blocked = {};               // videos que su dueño no deja ver fuera de YouTube
    var waiting = {};               // channelId -> callbacks de la consulta en curso
    var queue = [];
    var running = 0;
    var saveTimer = null;

    function age(channelId) { return cache[channelId] ? Date.now() - cache[channelId].ts : Infinity; }
    function liveOf(entry) {
        var c = cache[entry.c];
        return c ? yt.pick(c.lives, entry, blocked) : null;
    }
    // unknown | live | recorded | offline | blocked
    function status(entry) {
        var c = cache[entry.c];
        if (!c || age(entry.c) > 3 * FRESH) return 'unknown';
        if (liveOf(entry)) return 'live';
        if (entry.r && (!uploadsKnown(entry) || nextEpisode(entry))) return 'recorded';
        return c.lives.length ? 'blocked' : 'offline';
    }

    // Episodios grabados, para los canales con "r" cuando no están en vivo.
    var uploads = {};               // channelId -> {until, failed, list}
    var asking = {};                // channelId -> callbacks de la consulta en curso
    var done = {};                  // episodios vistos hasta el final
    var resume = {};                // videoId -> segundo donde quedó

    function episodesOf(entry) {
        var past = (cache[entry.c] || {}).past || [];
        return past.concat((uploads[entry.c] || { list: [] }).list).filter(function (e) {
            return e.minutes >= entry.r && !blocked[e.id];
        }).map(function (e, i) { return { e: e, i: i }; }).sort(function (a, b) {
            return a.e.age - b.e.age || a.i - b.i;
        }).map(function (x) { return x.e; });
    }
    // El más nuevo que no se ha terminado de ver.
    function nextEpisode(entry) {
        var all = episodesOf(entry);
        return all.filter(function (e) { return !done[e.id]; })[0] || all[0] || null;
    }
    function uploadsKnown(entry) { return !!uploads[entry.c] && !uploads[entry.c].failed; }
    function loadEpisodes(entry, cb) {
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
            if (!err) {
                cache[channelId] = {
                    ts: Date.now(), name: info.name, avatar: info.avatar,
                    lives: info.lives.slice(0, 30), past: info.past.slice(0, 12)
                };
                clearTimeout(saveTimer);
                saveTimer = setTimeout(function () { store.saveCache(cache); }, 1500);
            }
            var cbs = waiting[channelId] || [];
            delete waiting[channelId];
            cbs.forEach(function (f) { f(err); });
            pump();
            if (S.mode === 'guide') renderGuide();
        });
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
        var ep = status(entry) === 'recorded' && uploadsKnown(entry) && nextEpisode(entry);
        return ep ? yt.still(ep.id) : '';
    }
    function preload(entry) {
        function image() {
            var url = preview(entry);
            if (url) new Image().src = url;
        }
        if (status(entry) === 'recorded') loadEpisodes(entry, image); else image();
    }

    // ---------------------------------------------------------- sintonizar

    var loadTimer = null, retryTimer = null, posterTimer = null, lastZap = 0;

    function tune(entry, listId, i, episode) {
        // Solo si alcanzó a partir: antes, la posición sigue siendo la del canal anterior.
        if (S.rec && S.started === S.rec.id && !done[S.rec.id]) resume[S.rec.id] = player.position();
        if (S.cur && !(store.same(S.cur, entry) && S.listId === listId)) {
            S.prev = { entry: S.cur, listId: S.listId, i: S.i };
        }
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
        S.want = episode || null;
        S.byChannel = false;
        TL.zapStart = Date.now();

        clearTimeout(retryTimer);
        hideNotice();
        showPoster(entry);
        showOsd(false); // queda visible hasta saber qué transmite el canal

        // Un cambio suelto parte altiro; una ráfaga espera a que el usuario se detenga.
        var now = Date.now();
        var delay = now - lastZap < 600 ? BURST : 0;
        lastZap = now;
        clearTimeout(loadTimer);
        var token = S.token;
        loadTimer = setTimeout(function () { start(token); }, delay);
    }

    function start(token) {
        if (token !== S.token) return;
        var entry = S.cur;
        var live = liveOf(entry);
        if (S.want) {
            playEpisode(S.want);
        } else if (live && age(entry.c) < FRESH) {
            playLive(live);
        } else if (status(entry) === 'recorded' && age(entry.c) < FRESH) {
            playRecorded(token);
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
                playRecorded(token);
            });
        }
        warmList(currentList(), S.i);
    }

    function playLive(live) {
        S.rec = null;
        S.videoId = live.id;
        player.load(live.id);
        showOsd(true);
    }

    // El canal no está en vivo: poner su último episodio, si la lista lo permite.
    function playRecorded(token) {
        var entry = S.cur;
        if (!entry.r) return noSignal();
        loadEpisodes(entry, function () {
            if (token !== S.token) return;
            var ep = nextEpisode(entry);
            if (ep) playEpisode(ep); else noSignal();
        });
    }

    function playEpisode(ep) {
        S.rec = ep;
        S.videoId = ep.id;
        delete done[ep.id];
        if (!S.want) $('poster').style.backgroundImage = 'url(' + yt.still(ep.id) + ')';
        player.loadRecorded(ep.id, resume[ep.id]);
        showOsd(true);
    }

    function noSignal() {
        var entry = S.cur;
        S.videoId = '';
        S.rec = null;
        player.stop();
        hidePoster();
        if (S.byChannel) {
            showNotice('No pude encontrar la señal de ' + entry.n, 'TubeLive no logró consultar YouTube. Si sigue así, cierra la app por completo y vuelve a abrirla.');
            retryLater(RETRY_OFFLINE / 3);
        } else if (status(entry) === 'blocked') {
            showNotice(entry.n + ' no permite verse fuera de YouTube', 'El dueño del canal bloqueó la reproducción en otras apps. Cambia de canal para seguir.');
        } else {
            showNotice(entry.n + ' no está transmitiendo', 'Apenas vuelva la señal aparecerá aquí.');
            retryLater(RETRY_OFFLINE);
        }
        showOsd(true);
    }

    function retryLater(ms) {
        var token = S.token;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(function () {
            if (token !== S.token) return;
            refresh(S.cur.c, true, function () {
                if (token !== S.token) return;
                var live = liveOf(S.cur);
                if (live) { S.byChannel = false; hideNotice(); playLive(live); } else retryLater(ms);
            });
        }, ms);
    }

    // Los canales chilenos abren una transmisión nueva por programa: si la actual terminó, pasar a la siguiente.
    function followChannel() {
        if (!S.cur || !S.videoId || S.paused || S.rec) return;
        var token = S.token, watching = S.videoId;
        refresh(S.cur.c, false, function (err) {
            if (err || token !== S.token || S.videoId !== watching) return;
            var still = cache[S.cur.c].lives.some(function (l) { return l.id === watching; });
            var next = liveOf(S.cur);
            if (!still && next) playLive(next);
        });
    }

    function zap(delta) {
        var list = currentList();
        var n = list.channels.length;
        if (!n) return toast('Esta lista está vacía. Pulsa OK para agregar canales.');
        var i = S.i;
        for (var step = 0; step < n; step++) {
            i = (((i + delta) % n) + n) % n;
            var st = status(list.channels[i]);
            if (st !== 'offline' && st !== 'blocked') break;
        }
        tune(list.channels[i], list.id, i);
    }

    function zapList(delta) {
        var all = store.lists().filter(function (l) { return l.channels.length; });
        var at = 0;
        all.forEach(function (l, k) { if (l.id === S.listId) at = k; });
        var list = all[(at + delta + all.length) % all.length];
        var i = list.id === S.listId ? S.i : firstAlive(list);
        toast(list.name);
        tune(list.channels[i], list.id, i);
    }

    function firstAlive(list) {
        for (var i = 0; i < list.channels.length; i++) {
            var st = status(list.channels[i]);
            if (st !== 'offline' && st !== 'blocked') return i;
        }
        return 0;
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

    function logo(entry) {
        var c = cache[entry.c];
        if (c && c.avatar) return '<span class="logo" style="background-image:url(\'' + esc(c.avatar) + '\')"></span>';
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
        var live = S.rec || S.want ? null : liveOf(entry);
        var meta = [];
        if (S.paused) meta.push('<b class="tag">Pausa</b>');
        else if (live) meta.push('<b class="tag on-air">En vivo</b>');
        else if (S.rec) meta.push('<b class="tag">Grabado</b>');
        meta.push(esc(inList ? list.name : 'Búsqueda'));
        if (live && live.viewers) meta.push(viewers(live.viewers));
        if (S.rec && S.rec.when) meta.push(esc(S.rec.when));
        if (store.has(store.FAV, entry)) meta.push('En favoritos');

        $('osd-num').textContent = inList ? S.i + 1 : '';
        $('osd-meta').innerHTML = meta.join('<i></i>');
        $('osd-name').innerHTML = logo(entry) + '<span>' + esc(entry.n) + '</span>';
        var tuning = !S.videoId && !S.byChannel && $('notice').classList.contains('hidden');
        $('osd-title').textContent = live ? live.title : S.rec ? S.rec.title : tuning ? 'Sintonizando…' : '';

        var n = list.channels.length;
        var near = '';
        if (n > 1) {
            (n > 2 ? [1, -1] : [1]).forEach(function (d) {
                var k = (((S.i + d) % n) + n) % n;
                near += '<div><em>' + (d > 0 ? '&#9650;' : '&#9660;') + '</em><b>' + (k + 1) + '</b><span>' + esc(list.channels[k].n) + '</span></div>';
            });
        }
        $('osd-near').innerHTML = near;
    }

    function showOsd(autoHide) {
        renderOsd();
        if (S.mode !== 'watch') return;
        show('osd', true);
        clearTimeout(osdTimer);
        if (autoHide) osdTimer = setTimeout(hideOsd, OSD_TIME);
    }
    function hideOsd() {
        clearTimeout(osdTimer);
        show('osd', false);
    }

    function showPoster(entry) {
        var url = S.want ? yt.still(S.want.id) : preview(entry);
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

    function setMode(mode) {
        S.mode = mode;
        show('guide', mode === 'guide');
        show('search', mode === 'search');
        show('menu', mode === 'menu');
        show('prompt', mode === 'prompt');
        show('help', mode === 'help');
        if (mode !== 'watch') hideOsd();
        if (mode !== 'search' && mode !== 'prompt') releaseInput();
    }
    function releaseInput() {
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        document.body.focus();
    }
    function watch() { setMode('watch'); showOsd(true); }

    // ------------------------------------------------------------- guía

    var G = { col: 'channels', list: 0, row: 0 };

    var ACTIONS = [
        { label: 'Buscar en vivo', run: function () { openSearch(null); } },
        { label: 'Crear lista', run: function () { createList(null, openGuideAt); } },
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
                rows.push({ label: 'Cambiar nombre', run: function () { renameList(list); } });
                rows.push({ label: 'Eliminar lista', run: function () { confirmDelete(list); } });
            }
        }
        return rows;
    }

    function openGuideAt(listId, row) {
        store.lists().forEach(function (l, k) { if (l.id === listId) G.list = k; });
        G.col = 'channels';
        G.row = row || 0;
        setMode('guide');
        renderGuide();
        var list = guideList();
        if (list) warmList(list, 0);
    }
    function openGuide() { openGuideAt(currentList().id, S.i); }

    function renderGuide() {
        var lists = store.lists();
        var html = '', heading = '';
        guideRows().forEach(function (row, k) {
            var group = k < lists.length ? (row.own ? 'Mis listas' : 'Temáticas') : 'Opciones';
            if (group !== heading) { heading = group; html += '<h3>' + group + '</h3>'; }
            var cls = 'row' + (k === G.list ? (G.col === 'lists' ? ' sel' : ' open') : '');
            html += '<div class="' + cls + '" data-list="' + k + '"><span>' + esc(row.name || row.label) + '</span>' +
                (row.channels ? '<small>' + row.channels.length + '</small>' : '') + '</div>';
        });
        var left = $('guide-lists');
        left.querySelector('.scroll').innerHTML = html;
        scrollTo(left, left.querySelector('.sel, .open'));

        var list = guideList();
        var right = $('guide-channels');
        right.querySelector('.panel-head').textContent = list ? list.name : '';
        var rows = channelRows(list);
        G.row = clamp(G.row, 0, Math.max(0, rows.length - 1));
        html = '';
        if (list && list.own && !list.channels.length) {
            html += '<p class="empty">' + (list.fixed
                ? 'Aún no tienes favoritos. Mientras ves un canal, pulsa el botón rojo para guardarlo aquí.'
                : 'Esta lista está vacía. Agrega los canales que quieras ver.') + '</p>';
        }
        rows.forEach(function (row, k) {
            var cls = 'row' + (G.col === 'channels' && k === G.row ? ' sel' : '');
            if (!row.entry) {
                html += '<div class="' + cls + ' action" data-row="' + k + '"><span>' + esc(row.label) + '</span></div>';
                return;
            }
            var st = status(row.entry), live = liveOf(row.entry);
            var tuned = S.cur && list.id === S.listId && row.i === S.i;
            var ep = st === 'recorded' && uploadsKnown(row.entry) && nextEpisode(row.entry);
            var line = st === 'offline' ? 'No está transmitiendo'
                : st === 'blocked' ? 'No permite verse fuera de YouTube'
                    : live ? live.title
                        : st === 'recorded' ? (ep ? ep.title : 'Su último episodio') : 'Consultando…';
            html += '<div class="' + cls + ' ch ' + st + (tuned ? ' tuned' : '') + '" data-row="' + k + '">' +
                '<b>' + (row.i + 1) + '</b>' + logo(row.entry) +
                '<div><strong>' + esc(row.entry.n) + '</strong><span>' + esc(line) + '</span></div>' +
                '<small>' + (st === 'live' && live ? viewers(live.viewers).replace(/ espectador.*/, '') : st === 'recorded' ? 'Grabado' : '') + '</small></div>';
        });
        var view = right.querySelector('.viewport');
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel') || view.querySelector('.tuned'));
        guideEpisodes(rows);

        right.querySelector('.panel-foot').innerHTML = !list ? ''
            : G.col === 'lists' ? '<b>OK</b> ver canales'
                : rows[G.row] && rows[G.row].entry ? '<b>OK</b> ver &nbsp; <b>&#9654;</b> opciones del canal &nbsp; <b>&#9664;</b> listas'
                    : '<b>OK</b> elegir &nbsp; <b>&#9664;</b> listas';
    }

    // Averigua de a uno los episodios de los canales a la vista, partiendo por el seleccionado.
    var guideAsking = false;
    function guideEpisodes(rows) {
        if (guideAsking) return;
        var next = null, near = 8;
        rows.forEach(function (row, k) {
            var far = Math.abs(k - G.row);
            if (far < near && row.entry && !uploads[row.entry.c] && status(row.entry) === 'recorded') { next = row.entry; near = far; }
        });
        if (!next) return;
        guideAsking = true;
        loadEpisodes(next, function () {
            guideAsking = false;
            if (S.mode === 'guide') renderGuide();
        });
    }

    function guideKey(k) {
        var rows;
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
            } else if (k === KEY.BACK) return watch();
            return renderGuide();
        }

        var list = guideList();
        rows = channelRows(list);
        var row = rows[G.row];
        if (k === KEY.UP) G.row = (G.row - 1 + rows.length) % rows.length;
        else if (k === KEY.DOWN) G.row = (G.row + 1) % rows.length;
        else if (k === KEY.CH_UP) G.row = clamp(G.row - 7, 0, rows.length - 1);
        else if (k === KEY.CH_DOWN) G.row = clamp(G.row + 7, 0, rows.length - 1);
        else if (k === KEY.LEFT) G.col = 'lists';
        else if (k === KEY.BACK) return watch();
        else if (k === KEY.OK && row) {
            if (row.run) return row.run();
            setMode('watch');
            return tune(row.entry, list.id, row.i);
        }
        else if (k === KEY.RIGHT && row && row.entry) return channelMenu(row.entry, list, row.i);
        renderGuide();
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

    function channelMenu(entry, list, i) {
        var back = function () { openGuideAt(list.id, i); };
        var fav = store.has(store.FAV, entry);
        var items = [
            { label: 'Ver ahora', run: function () { setMode('watch'); tune(entry, list.id, i); } }
        ];
        if (entry.r) items.push({ label: 'Elegir episodio', run: function () { chooseEpisode(entry, list, i); } });
        if (list.id !== store.FAV) {
            items.push({ label: fav ? 'Quitar de favoritos' : 'Agregar a favoritos', run: function () { toggleFav(entry); back(); } });
        }
        items.push({ label: 'Agregar a otra lista', run: function () { chooseList(entry, back); } });
        if (list.own) {
            if (i > 0) items.push({ label: 'Subir un lugar', run: function () { moveChannel(list, i, -1); } });
            if (i < list.channels.length - 1) items.push({ label: 'Bajar un lugar', run: function () { moveChannel(list, i, 1); } });
            items.push({ label: 'Quitar de esta lista', run: function () { removeChannel(list, i); back(); } });
        }
        openMenu(entry.n, items, back);
    }

    function chooseEpisode(entry, list, i) {
        var back = function () { channelMenu(entry, list, i); };
        loadEpisodes(entry, function () {
            if (S.mode !== 'menu') return;
            var items = episodesOf(entry).slice(0, 11).map(function (ep) {
                return { label: ep.title, run: function () { setMode('watch'); tune(entry, list.id, i, ep); } };
            });
            if (items.length) openMenu(entry.n, items, back);
            else toast('No encontré episodios de ' + entry.n);
        });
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

    function openPrompt(label, value, ok, back) {
        P = { ok: ok, back: back };
        $('prompt-label').textContent = label;
        $('prompt-input').value = value;
        setMode('prompt');
        $('prompt-input').focus();
    }

    function createList(entry, done) {
        var back = function () { if (S.cur) openGuide(); else watch(); };
        openPrompt('Nombre de la lista nueva', '', function (name) {
            var id = store.createList(name);
            if (entry) { store.add(id, entry); toast(entry.n + ' está en ' + name); }
            done(id);
        }, entry ? done : back);
    }
    function renameList(list) {
        var back = function () { openGuideAt(list.id, 0); };
        openPrompt('Nuevo nombre', list.name, function (name) { store.renameList(list.id, name); back(); }, back);
    }
    function confirmDelete(list) {
        var back = function () { openGuideAt(list.id, 0); };
        openMenu('¿Eliminar ' + list.name + '?', [
            { label: 'Conservar', run: back },
            {
                label: 'Eliminar lista', run: function () {
                    store.deleteList(list.id);
                    if (S.listId === list.id) { S.listId = TL.PRESETS[0].id; S.i = 0; }
                    toast(list.name + ' eliminada');
                    openGuideAt(TL.PRESETS[0].id, 0);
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
            { label: 'Agregar a otra lista', run: function () { chooseList(entry, back); } }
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

    // ------------------------------------------------------------- ayuda

    function openHelp() {
        var rows = [
            ['CH &#9650; &#9660;', 'Cambiar de canal. Las flechas arriba y abajo hacen lo mismo'],
            ['&#9664; &#9654;', 'Cambiar de lista'],
            ['OK', 'Abrir la guía con todas las listas y canales'],
            ['0 – 9', 'Ir directo a un número de canal'],
            ['<i class="k red"></i>', 'Guardar o quitar de favoritos'],
            ['<i class="k green"></i>', 'Buscar canales en vivo'],
            ['<i class="k yellow"></i>', 'Agregar este canal a una lista'],
            ['<i class="k blue"></i>', 'Volver al canal anterior']
        ];
        $('help').innerHTML = '<div class="card"><h2>Tu control remoto</h2>' + rows.map(function (r) {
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
            case KEY.RIGHT: return zapList(1);
            case KEY.LEFT: return zapList(-1);
            case KEY.OK: case KEY.CH_LIST: case KEY.GUIDE: return openGuide();
            case KEY.INFO: return showOsd(true);
            case KEY.BLUE: case KEY.PREV_CH: return backToPrevious();
            case KEY.RED: toggleFav(S.cur); return showOsd(true);
            case KEY.GREEN: return openSearch(null);
            case KEY.YELLOW: return chooseList(S.cur, watch);
            case KEY.PLAY_PAUSE: return player.toggle();
            case KEY.PLAY: return player.play();
            case KEY.PAUSE: return player.pause();
            case KEY.BACK:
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
            case 'guide': return guideKey(k);
            case 'menu': return menuKey(k);
            case 'search': return searchKey(k);
            case 'prompt': return P.back();
            case 'help':
                if (k === KEY.OK || k === KEY.BACK) { store.setHelpSeen(); watch(); }
        }
    }

    // Clics: sirven para probar en el computador y para controles con puntero.
    function onClick(ev) {
        player.restoreSound();
        var el = ev.target;
        while (el && el !== document.body && !(el.classList && el.classList.contains('row'))) el = el.parentNode;
        if (!el || el === document.body) {
            if (S.mode === 'watch') openGuide();
            return;
        }
        var d = el.dataset;
        if (d.list !== undefined) { G.col = 'lists'; G.list = +d.list; guideKey(KEY.OK); }
        else if (d.row !== undefined) { G.col = 'channels'; G.row = +d.row; guideKey(KEY.OK); }
        else if (d.item !== undefined) { M.i = +d.item; menuKey(KEY.OK); }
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
            if (TL.zapStart) { TL.lastZapMs = Date.now() - TL.zapStart; TL.zapStart = 0; }
            hidePoster();
            hideNotice();
            showOsd(true);
            var list = currentList(), n = list.channels.length;
            if (n > 1) { preload(list.channels[(S.i + 1) % n]); preload(list.channels[(S.i - 1 + n) % n]); }
        },
        paused: function () { S.paused = true; showOsd(false); },
        ended: function () {
            if (!S.cur || !S.videoId) return;
            var token = S.token, finished = S.videoId;
            if (S.rec) { done[finished] = true; delete resume[finished]; }
            S.want = null;
            refresh(S.cur.c, true, function () {
                if (token !== S.token) return;
                var next = liveOf(S.cur);
                if (next && next.id !== finished) playLive(next); else playRecorded(token);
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
            if (S.want) toast('Ese episodio no permite verse fuera de YouTube');
            S.want = null;
            if (S.tries++ >= 3) return noSignal();
            var next = liveOf(S.cur);
            if (next) playLive(next); else playRecorded(S.token);
        },
        muted: function (yes) {
            if (yes) toast('Sin sonido. Pulsa cualquier tecla para activarlo.', true);
            else show('toast', false);
        }
    });

    // Estas teclas no existen en todos los controles: si la TV no las conoce, se ignoran.
    ['ChannelList', 'PreviousChannel', 'Guide', 'Info'].forEach(function (name) {
        try { window.tizen.tvinputdevice.registerKey(name); } catch (e) { }
    });

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick);
    // Si el iframe de YouTube se queda con el foco, el control deja de llegar a la app.
    setInterval(function () {
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') releaseInput();
    }, 400);

    tick();
    setInterval(tick, 5000);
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
