/*
 * Favoritos, listas propias, cambios a las incluidas, su orden, las últimas búsquedas, el aspecto y el último canal visto. Se guardan en la TV (localStorage).
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var KEY = 'tubelive.v1';
    var CACHE_KEY = 'tubelive.cache.v1';
    var BLOCKED_KEY = 'tubelive.blocked.v1';
    var EDGES_KEY = 'tubelive.edges.v1';
    var MOVED_KEY = 'tubelive.moved';
    // Lo que recuerda cada sección de Descubrir (ver surprise.js).
    var SURPRISES_KEYS = { canales: 'tubelive.discover.v1', musica: 'tubelive.music.v1' };
    var FAV = 'favoritos';

    function read(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
    }
    function write(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    }

    /*
     * La 1.13.0 cambió la dirección de la app, de 127.0.0.1 a localhost, y lo guardado no se comparte entre una
     * y otra. La primera vez va a buscarlo: app/move.html, abierta en la antigua, lo lee y vuelve con ello.
     */
    function bringOld() {
        var found = location.hash.slice(1);
        if (location.hostname !== 'localhost' || read(MOVED_KEY, 0)) return;
        if (!found) {
            TL.moving = true;
            return location.replace('http://127.0.0.1:' + location.port + '/app/move.html');
        }
        try { found = JSON.parse(decodeURIComponent(found)); } catch (e) { found = {}; }
        Object.keys(found).forEach(function (key) { if (found[key]) write(key, found[key]); });
        write(MOVED_KEY, 1);
        history.replaceState(null, '', location.pathname + location.search);
    }
    bringOld();

    var data = read(KEY, {});
    data.fav = data.fav || [];
    data.lists = data.lists || [];
    data.last = data.last || null;
    data.hidden = data.hidden || {};    // listas que el usuario no quiere ver
    data.order = data.order || [];      // orden de las listas, si lo cambió
    data.edits = data.edits || {};      // listas incluidas que cambió: id -> {name, channels}

    var together = null;                // todas las listas ya ordenadas, hasta el próximo cambio
    function save() { together = null; return write(KEY, data); }

    function same(a, b) {
        return a.c === b.c && (a.m || '') === (b.m || '') && (a.v || '') === (b.v || '');
    }
    function indexOf(channels, entry) {
        for (var i = 0; i < channels.length; i++) if (same(channels[i], entry)) return i;
        return -1;
    }
    function find(lists, id) { return lists.filter(function (l) { return l.id === id; })[0]; }

    /*
     * La 1.8.0 juntó listas. Cada una de estas reúne las que nombra adentro, con los canales que traían:
     * las 4 letras que siguen a "UC". Con eso se conserva lo que el usuario había cambiado en ellas
     * (agregados, quitados y orden) y el canal que estaba viendo.
     */
    var JOINED = {
        chile: {
            'chile': 'aVaC EpId 8EdT sRnh TXNz RsUo kccy uvM3 Qcmb 13uZ Mlbr JwtK rX6e',
            'chile-regiones': '4GJ4 Yd5k ZR0f PPF9 5fAK n7_t UyXw aPrA rzab OLiw'
        },
        'chile-podcasts': {
            'chile-podcasts': 'hGSX ZkQa hWYr mBtY Vpss JyL1 Gc0m rZcJ mBIk wJKd v_vF 2FVj HWsJ fLXn 2UsN XzyR PIRM HNGe',
            'chile-streaming': 'tAgH cu_K aQh8 oMBI -nTF COy8 Muir w8OG _ikc pOAc EQ_I AOZv LJP7 lsjS L1W3 dxum 1mxP Znbo'
        },
        musica: {
            'musica': 'SJ4g Oxqg x3H_ di-s JhjE w-be Fd5q J80_',
            'musica-latina': '_-fq tloZ AFrs tc_W 1Oa7 ubnM muMl imq6'
        }
    };
    function code(entry) { return (entry.c || '').substr(2, 4); }

    function join(target, parts) {
        var ids = Object.keys(parts), now = find(TL.PRESETS, target), all = [], name = (data.edits[target] || {}).name;
        var last = data.last && parts[data.last.list] ? data.last : null, seen;
        function changed(id) { return (data.edits[id] || {}).channels; }
        function put(entry) { if (indexOf(all, entry) < 0) all.push(entry); }

        if (last) seen = (changed(last.list) ? changed(last.list).map(code) : parts[last.list].split(' '))[last.i];
        ids.forEach(function (id) {
            if (changed(id)) return changed(id).forEach(put);
            parts[id].split(' ').forEach(function (k) {
                now.channels.forEach(function (e) { if (code(e) === k) put(copyOf(e)); });
            });
        });
        var before = ids.map(function (id) { return parts[id]; }).join(' ');
        now.channels.forEach(function (e) { if (before.indexOf(code(e)) < 0) put(copyOf(e)); });

        var touched = ids.some(changed);
        if (name === now.name) name = '';
        // Oculto solo si lo estaban todos.
        if (!ids.every(function (id) { return data.hidden[id]; })) delete data.hidden[target];
        ids.forEach(function (id) {
            delete data.edits[id];
            if (id !== target) delete data.hidden[id];
        });
        if (name || touched) data.edits[target] = {};
        if (name) data.edits[target].name = name;
        if (touched) data.edits[target].channels = all;
        if (last) data.last = { list: target, i: Math.max(0, (touched ? all : now.channels).map(code).indexOf(seen)) };
    }

    /*
     * Canales que la 1.14.0 sumó a listas que ya venían, por esas mismas 4 letras. De una lista que el usuario
     * cambió se guarda una copia, así que ahí se agregan aparte, una sola vez y junto a su vecino de siempre.
     * El canal que estaba viendo sigue siendo el mismo, aunque cambie de número.
     */
    var ADDED = {
        'chile': 'd4D3 LgzQ -3PC QLo3',
        'chile-radios': '49Mw rdbO',
        'chile-podcasts': 'i9sB',
        'peliculas': 'D4Cu L8Ni',
        'documentales': 'frd3',
        'dibujos': 'Neq3 rreH K1i2 8wrb',
        'humor': 'kAGr',
        'deportes': 'xNDM',
        'musica': 'VPpw X_j6 6CuL oxg3 G7Aa StBf 3I2G 6Tfc eLPm PKT_ GBpx nOxa FZ75 J6td',
        'animales': 'PIvT'
    };
    function include(target) {
        var now = find(TL.PRESETS, target).channels, mine = (data.edits[target] || {}).channels;
        var last = data.last && data.last.list === target ? data.last : null, seen;
        function known(e) { return ADDED[target].split(' ').indexOf(code(e)) < 0; }

        if (last) seen = (mine || now.filter(known))[last.i];
        if (mine) now.forEach(function (e, i) {
            if (known(e) || indexOf(mine, e) >= 0) return;
            var before = i ? indexOf(mine, now[i - 1]) : -1;
            mine.splice(i && before < 0 ? mine.length : before + 1, 0, copyOf(e));
        });
        if (seen) last.i = Math.max(0, indexOf(mine || now, seen));
    }
    if (!data.added) {
        // Los que se juntan recién ahora ya reciben lo nuevo en join.
        Object.keys(ADDED).forEach(function (target) { if (data.joined || !JOINED[target]) include(target); });
        data.added = 1;
    }
    if (!data.joined) {
        Object.keys(JOINED).forEach(function (target) { join(target, JOINED[target]); });
        data.joined = 1;
    }

    // Todas las listas en un solo orden, sin distinguir quién las hizo. Las que agregue una versión
    // nueva quedan junto a su vecino de siempre.
    function allLists() { return together || (together = gather()); }
    function gather() {
        var ids = TL.PRESETS.map(function (l) { return l.id; });
        var sorted = data.order.filter(function (id) { return ids.indexOf(id) >= 0 || find(data.lists, id); });
        ids.forEach(function (id, i) {
            if (sorted.indexOf(id) < 0) sorted.splice(i ? sorted.indexOf(ids[i - 1]) + 1 : 0, 0, id);
        });
        sorted = data.lists.map(function (l) { return l.id; }).filter(function (id) { return sorted.indexOf(id) < 0; }).concat(sorted);
        return [{ id: FAV, name: 'Favoritos', channels: data.fav, fixed: true }].concat(sorted.map(function (id) {
            var mine = find(data.lists, id);
            if (mine) return { id: id, name: mine.name, topic: mine.topic || '', channels: mine.channels, own: true };
            var original = find(TL.PRESETS, id), edit = data.edits[id] || {};
            return { id: id, name: edit.name || original.name, channels: edit.channels || original.channels, edited: !!data.edits[id] };
        }));
    }
    function order() {
        return allLists().map(function (l) { return l.id; }).filter(function (id) { return id !== FAV; });
    }
    function copyOf(entry) {
        var copy = { n: entry.n, c: entry.c };
        ['m', 'v', 't', 'only'].forEach(function (k) { if (entry[k]) copy[k] = entry[k]; });
        return copy;
    }
    // Canales de una lista para cambiarlos. De una incluida se cambia una copia: así se puede volver al original.
    function channelsOf(listId) {
        if (listId === FAV) return data.fav;
        var mine = find(data.lists, listId), original = find(TL.PRESETS, listId);
        if (mine) return mine.channels;
        if (!original) return null;
        var edit = data.edits[listId] = data.edits[listId] || {};
        return (edit.channels = edit.channels || original.channels.map(copyOf));
    }

    TL.store = {
        FAV: FAV,
        same: same,

        allLists: allLists,
        lists: function () { return allLists().filter(function (l) { return !data.hidden[l.id]; }); },


        hidden: function (listId) { return !!data.hidden[listId]; },
        setHidden: function (listId, yes) {
            if (yes) data.hidden[listId] = 1; else delete data.hidden[listId];
            save();
        },
        // Todos se mueven entre todos, menos Favoritos, que va siempre primero.
        moveList: function (listId, delta) {
            var ids = order(), from = ids.indexOf(listId), to = Math.max(0, Math.min(ids.length - 1, from + delta));
            if (from < 0) return;
            ids.splice(to, 0, ids.splice(from, 1)[0]);
            data.order = ids;
            save();
        },

        has: function (listId, entry) {
            var list = find(allLists(), listId);
            return !!list && indexOf(list.channels, entry) >= 0;
        },
        add: function (listId, entry) {
            if (TL.store.has(listId, entry)) return false;
            var ch = channelsOf(listId);
            if (!ch) return false;
            ch.push(copyOf(entry));
            return save();
        },
        remove: function (listId, entry) {
            var ch = channelsOf(listId);
            var i = ch ? indexOf(ch, entry) : -1;
            if (i < 0) return false;
            ch.splice(i, 1);
            return save();
        },
        move: function (listId, index, delta) {
            var ch = channelsOf(listId);
            var to = index + delta;
            if (!ch || to < 0 || to >= ch.length) return index;
            ch.splice(to, 0, ch.splice(index, 1)[0]);
            save();
            return to;
        },

        // topic es lo que escribió el usuario: sirve para buscarle más canales después. El nuevo va primero.
        createList: function (name, topic, channels) {
            var id = 'mi-' + Date.now().toString(36);
            data.order = [id].concat(order());
            data.lists.push({ id: id, name: name, topic: topic || '', channels: (channels || []).map(copyOf) });
            save();
            return id;
        },
        renameList: function (listId, name) {
            var mine = find(data.lists, listId);
            if (mine) mine.name = name; else (data.edits[listId] = data.edits[listId] || {}).name = name;
            save();
        },
        deleteList: function (listId) {
            data.lists = data.lists.filter(function (l) { return l.id !== listId; });
            data.order = data.order.filter(function (id) { return id !== listId; });
            delete data.hidden[listId];
            save();
        },
        // Deja una lista incluida como venía.
        restoreList: function (listId) { delete data.edits[listId]; save(); },

        // Lo último que se buscó, de lo más nuevo a lo más antiguo.
        searches: function () { return data.searches || []; },
        addSearch: function (text) {
            data.searches = [text].concat(TL.store.searches().filter(function (t) { return t !== text; })).slice(0, 6);
            save();
        },

        last: function () { return data.last; },
        setLast: function (listId, index) { data.last = { list: listId, i: index }; save(); },

        // El número sube cuando cambian las teclas, para mostrar la ayuda una vez más.
        helpSeen: function () { return data.help >= 4; },
        setHelpSeen: function () { data.help = 4; save(); },

        // Idioma de los subtítulos, o vacío si no se muestran. Hasta la 1.5.0 se guardaba solo sí o no.
        captions: function () { return data.captions === 1 ? 'es' : data.captions || ''; },
        captionsName: function () { return data.captionsName || 'Español'; },
        setCaptions: function (language, name) {
            data.captions = language;
            if (language) data.captionsName = name;
            save();
        },

        // Calidad máxima del video, o vacío si la elige YouTube.
        quality: function () { return data.quality || ''; },
        setQuality: function (level) { data.quality = level; save(); },

        theme: function () { return data.theme || ''; },
        setTheme: function (id) { data.theme = id; save(); },
        // Cambio de aspecto según la hora: on, a qué hora parte cada uno (day, night) y cuáles son (light, dark).
        auto: function () {
            var a = data.auto || {};
            return { on: !!a.on, day: a.day || 7, night: a.night || 20, light: a.light || 'dia', dark: a.dark || 'original' };
        },
        setAuto: function (change) {
            var a = TL.store.auto();
            Object.keys(change).forEach(function (k) { a[k] = change[k]; });
            data.auto = a;
            save();
        },

        loadCache: function () { return read(CACHE_KEY, {}); },
        saveCache: function (cache) { return write(CACHE_KEY, cache); },
        // Videos que solo se ven en YouTube: así no se vuelven a intentar cada vez que se abre la app.
        loadBlocked: function () {
            var map = {};
            read(BLOCKED_KEY, []).forEach(function (id) { map[id] = true; });
            return map;
        },
        saveBlocked: function (videoId) {
            var ids = read(BLOCKED_KEY, []);
            if (ids.indexOf(videoId) < 0) write(BLOCKED_KEY, ids.concat(videoId).slice(-400));
        },
        loadSurprises: function (id) { return read(SURPRISES_KEYS[id], {}); },
        saveSurprises: function (id, memory) { return write(SURPRISES_KEYS[id], memory); },
        // Si Descubrir se salta lo hecho con IA. Viene encendido.
        noAI: function () { return !data.ai; },
        setNoAI: function (yes) { data.ai = yes ? 0 : 1; save(); },
        // Por dónde iba cada vivo (ver player.js), solo de los últimos que se vieron.
        loadEdges: function () { return read(EDGES_KEY, {}); },
        saveEdge: function (videoId, edge) {
            var edges = read(EDGES_KEY, {}), ids;
            edges[videoId] = edge;
            ids = Object.keys(edges).sort(function (a, b) { return edges[b].at - edges[a].at; });
            ids.slice(80).forEach(function (id) { delete edges[id]; });
            write(EDGES_KEY, edges);
        }
    };
})();
