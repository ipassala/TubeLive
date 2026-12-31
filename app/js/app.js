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
        mode: 'watch',              // watch | guide | channel | search | proposal | manager | menu | prompt | settings | help
        listId: 'chile', i: 0,      // posición en la lista
        cur: null,                  // canal sintonizado
        prev: null,                 // canal anterior {listId, i, entry}
        token: 0,                   // identifica el último cambio de canal
        videoId: '',                // video pedido al reproductor; vacío mientras se cambia de canal
        rec: null,                  // episodio grabado que se está viendo, si no es una transmisión
        want: null,                 // video que el usuario eligió a mano
        queue: [],                  // los que siguen a ese en la lista de donde salió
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
    // unknown | live | recorded | offline | blocked
    function status(entry) {
        var c = cache[entry.c];
        if (!c || age(entry.c) > 3 * FRESH) return 'unknown';
        if (liveOf(entry)) return 'live';
        if (entry.r && (!uploadsKnown(entry) || nextEpisode(entry))) return 'recorded';
        return c.lives.some(function (l) { return yt.about(l.title, entry); }) ? 'blocked' : 'offline';
    }

    // Episodios grabados, para los canales con "r" cuando no están en vivo.
    var uploads = {};               // channelId -> {until, failed, list}
    var asking = {};                // channelId -> callbacks de la consulta en curso
    var done = {};                  // episodios vistos hasta el final
    var resume = {};                // videoId -> segundo donde quedó

    function episodesOf(entry) {
        var past = (cache[entry.c] || {}).past || [];
        return past.concat((uploads[entry.c] || { list: [] }).list).filter(function (e) {
            return e.minutes >= entry.r && !blocked[e.id] && yt.about(e.title, entry);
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
    var comeBack = null;            // pantalla a la que vuelve "Volver" si el video se eligió desde ella

    // chosen: video elegido a mano, en vivo o grabado. queue: los que siguen después.
    function tune(entry, listId, i, chosen, queue) {
        comeBack = null;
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
        S.want = chosen || null;
        S.queue = queue || [];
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
            if (S.want.live) playLive(S.want); else playEpisode(S.want);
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
    // careful: comprueba antes que se pueda ver, porque el anterior estaba bloqueado.
    function playRecorded(token, careful) {
        var entry = S.cur;
        if (!entry.r) return noSignal();
        loadEpisodes(entry, function () {
            if (token !== S.token) return;
            function play(ep) {
                if (token !== S.token) return;
                if (ep) playEpisode(ep); else noSignal();
            }
            if (!careful) return play(nextEpisode(entry));
            firstPlayable(episodesOf(entry).filter(function (e) { return !done[e.id]; }), play);
        });
    }

    // cb(video): el primero de la lista que se pueda ver fuera de YouTube, o null.
    function firstPlayable(list, cb, left) {
        var v = list.filter(function (e) { return !blocked[e.id]; })[0];
        if (left === undefined) left = 15;
        if (!v || !left) return cb(null);
        if (allowed[v.id]) return cb(v);
        yt.embeddable(v.id, function (ok) {
            if (ok !== false) { allowed[v.id] = true; return cb(v); }
            blocked[v.id] = true;
            firstPlayable(list, cb, left - 1);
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

    // Sigue con el próximo video de la lista donde el usuario eligió este.
    function playNextChosen(otherwise) {
        var token = S.token;
        firstPlayable(S.queue, function (next) {
            if (token !== S.token) return;
            if (!next) { S.want = null; return otherwise(); }
            S.queue = S.queue.slice(S.queue.indexOf(next) + 1);
            S.want = next;
            playEpisode(next);
        });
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
        ['guide', 'channel', 'search', 'proposal', 'manager'].forEach(function (id) { show(id, mode === id); });
        show('menu', mode === 'menu');
        show('prompt', mode === 'prompt');
        show('settings', mode === 'settings');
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
        setMode('guide');
        renderGuide();
        var list = guideList();
        if (list) warmList(list, 0);
    }
    function openGuide() { openGuideAt(currentList().id, S.i); }
    // A la columna izquierda, en la opción de donde salió.
    function backToGuide(label) {
        G.col = 'lists';
        guideRows().forEach(function (r, k) { if (r.label === label) G.list = k; });
        setMode('guide');
        renderGuide();
    }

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
                : rows[G.row] && rows[G.row].entry ? '<b>OK</b> ver &nbsp; <b>&#9654;</b> videos y opciones &nbsp; <b>&#9664;</b> listas'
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
        else if (k === KEY.RIGHT && row && row.entry) return openChannel(row.entry, function () { openGuideAt(list.id, row.i); }, list, row.i);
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
    function livesOf(entry) {
        return ((cache[entry.c] || {}).lives || []).filter(function (l) { return !blocked[l.id]; });
    }

    // Videos de la pestaña elegida, o null si todavía se están consultando.
    function channelVideos() {
        var id = C.entry.c, seen = {};
        if (C.key === 'live') {
            return livesOf(C.entry).map(function (l) { return { id: l.id, title: l.title, viewers: l.viewers, live: true }; });
        }
        var list;
        if (C.key === 'recent') {
            if (!uploads[id] || (!cache[id] && waiting[id])) return null;
            list = ((cache[id] || {}).past || []).concat(uploads[id].list).map(function (e, i) { return { e: e, i: i }; })
                .sort(function (a, b) { return a.e.age - b.e.age || a.i - b.i; }).map(function (x) { return x.e; });
        } else {
            if (!programVideos[C.key]) return null;
            list = programVideos[C.key].list;
        }
        return list.filter(function (v) {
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
                if (key === 'recent') loadEpisodes(C.entry, done);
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

    function lengthText(minutes) {
        if (minutes < 60) return minutes + ' min';
        return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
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
        else {
            // Solo se dibujan las filas cercanas: un programa puede traer cien videos.
            var from = Math.max(0, C.row - 9), to = Math.min(n, C.row + 10);
            html = '<div style="height:' + from * 10.4 + 'rem"></div>' + videos.slice(from, to).map(function (v, k) {
                k += from;
                var line = v.live ? viewers(v.viewers) || 'En vivo' : [lengthText(v.minutes), v.when].filter(Boolean).join(' · ');
                var mark = blocked[v.id] ? 'Solo en YouTube' : v.id === C.opening ? 'Abriendo…' : v.id === S.videoId ? 'Viendo' : v.live ? 'En vivo' : done[v.id] ? 'Visto'
                    : resume[v.id] > 60 ? 'Vas en ' + lengthText(Math.round(resume[v.id] / 60)) : '';
                return '<div class="row ch vid' + (blocked[v.id] ? ' blocked' : '') + (C.col === 'videos' && k === C.row ? ' sel' : '') + '" data-video="' + k + '">' +
                    '<span class="shot" style="background-image:url(' + yt.small(esc(v.id)) + ')"></span>' +
                    '<div><strong>' + esc(v.title) + '</strong><span>' + esc(line) + '</span></div><small>' + mark + '</small></div>';
            }).join('') + '<div style="height:' + (n - to) * 10.4 + 'rem"></div>';
        }
        view.querySelector('.scroll').innerHTML = html;
        scrollTo(view, view.querySelector('.sel'));
        right.querySelector('.panel-foot').innerHTML = tab.run ? '<b>OK</b> elegir'
            : C.col === 'tabs' ? '<b>&#9654;</b> elegir un video &nbsp; <b>Volver</b> salir'
                : '<b>OK</b> ver &nbsp; <b>&#9664;</b> programas y opciones &nbsp; <b>Volver</b> salir';
        clearTimeout(nearTimer);
        nearTimer = setTimeout(checkNear, 400);
    }

    function channelKey(k) {
        if (k !== KEY.OK) C.opening = ''; // se arrepintió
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
        else if (k === KEY.OK && videos[C.row]) return tryVideo(videos, C.row);
        renderChannel();
    }

    // Comprueba de fondo los videos a la vista, para marcar los que solo se ven en YouTube.
    var nearTimer = null, checking = {};
    function checkNear() {
        var videos = S.mode === 'channel' && channelVideos();
        if (!videos || Object.keys(checking).length >= 2) return;
        var next = [0, 1, -1, 2, -2, 3, 4, 5, 6, 7].map(function (d) { return videos[C.row + d]; }).filter(function (v) {
            return v && !v.live && !blocked[v.id] && !allowed[v.id] && !checking[v.id];
        })[0];
        if (!next) return;
        checking[next.id] = true;
        yt.embeddable(next.id, function (ok) {
            delete checking[next.id];
            if (ok === false) blocked[next.id] = true; else allowed[next.id] = true;
            if (ok === false && S.mode === 'channel') renderChannel();
            checkNear();
        });
        checkNear();
    }

    // Antes de cortar lo que se está viendo, confirma que el video se pueda ver aquí.
    function tryVideo(videos, k) {
        var state = C, v = videos[k];
        if (C.opening) return;
        if (blocked[v.id]) return toast('Ese video no permite verse fuera de YouTube');
        if (v.live || allowed[v.id]) return playFromChannel(videos, k);
        C.opening = v.id;
        renderChannel();
        yt.embeddable(v.id, function (ok) {
            var here = S.mode === 'channel' && C === state && state.opening === v.id;
            state.opening = '';
            if (ok === false) blocked[v.id] = true; else allowed[v.id] = true;
            if (!here) return;
            if (ok !== false) return playFromChannel(videos, k);
            toast('Ese video no permite verse fuera de YouTube');
            renderChannel();
        });
    }

    function playFromChannel(videos, k) {
        var state = C, v = videos[k];
        setMode('watch');
        tune(C.entry, C.list && C.list.id, C.i, v, v.live ? [] : videos.slice(k + 1));
        comeBack = function () {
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

    var THEME_COLS = 3;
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
        else if (k === KEY.UP) to -= THEME_COLS;
        else if (k === KEY.DOWN) to += THEME_COLS;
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
            ['CH &#9650; &#9660;', 'Cambiar de canal. Las flechas arriba y abajo hacen lo mismo'],
            ['&#9664; &#9654;', 'Cambiar de lista'],
            ['OK', 'Abrir la guía con todas las listas y canales'],
            ['OK &#9654;', 'Ver los videos y programas del canal'],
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
        while (el && el !== document.body && !(el.classList && el.classList.contains('row'))) el = el.parentNode;
        if (!el || el === document.body) {
            if (S.mode === 'watch') openGuide();
            return;
        }
        var d = el.dataset;
        if (d.list !== undefined) { G.col = 'lists'; G.list = +d.list; guideKey(KEY.OK); }
        else if (d.row !== undefined) { G.col = 'channels'; G.row = +d.row; guideKey(KEY.OK); }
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
            var list = currentList(), n = list.channels.length;
            if (n > 1) { preload(list.channels[(S.i + 1) % n]); preload(list.channels[(S.i - 1 + n) % n]); }
        },
        paused: function () { S.paused = true; showOsd(false); },
        ended: function () {
            if (!S.cur || !S.videoId) return;
            var token = S.token, finished = S.videoId;
            if (S.rec) { done[finished] = true; delete resume[finished]; }
            playNextChosen(function () {
                refresh(S.cur.c, true, function () {
                    if (token !== S.token) return;
                    var next = liveOf(S.cur);
                    if (next && next.id !== finished) playLive(next); else playRecorded(token);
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
            if (S.tries++ >= 3) return noSignal();
            playNextChosen(function () {
                var next = liveOf(S.cur);
                if (next) playLive(next); else playRecorded(S.token, true);
            });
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
