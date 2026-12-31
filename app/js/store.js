/*
 * Favoritos, temáticas propias, orden de las temáticas, tema gráfico y último canal visto. Se guardan en la TV (localStorage).
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var KEY = 'tubelive.v1';
    var CACHE_KEY = 'tubelive.cache.v1';
    var FAV = 'favoritos';

    function read(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
    }
    function write(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    }

    var data = read(KEY, {});
    data.fav = data.fav || [];
    data.lists = data.lists || [];
    data.last = data.last || null;
    data.hidden = data.hidden || {};    // temáticas que el usuario no quiere ver
    data.order = data.order || [];      // orden de las temáticas incluidas, si lo cambió

    function save() { return write(KEY, data); }

    function same(a, b) {
        return a.c === b.c && (a.m || '') === (b.m || '') && (a.v || '') === (b.v || '');
    }
    function indexOf(channels, entry) {
        for (var i = 0; i < channels.length; i++) if (same(channels[i], entry)) return i;
        return -1;
    }
    function own(listId) {
        if (listId === FAV) return data.fav;
        for (var i = 0; i < data.lists.length; i++) if (data.lists[i].id === listId) return data.lists[i].channels;
        return null;
    }

    // Las temáticas que agregue una versión nueva quedan junto a su vecina de siempre.
    function presets() {
        var sorted = data.order.map(function (id) {
            return TL.PRESETS.filter(function (l) { return l.id === id; })[0];
        }).filter(Boolean);
        TL.PRESETS.forEach(function (l, i) {
            if (sorted.indexOf(l) < 0) sorted.splice(i ? sorted.indexOf(TL.PRESETS[i - 1]) + 1 : 0, 0, l);
        });
        return sorted;
    }
    function allLists() {
        var mine = [{ id: FAV, name: 'Favoritos', channels: data.fav, own: true, fixed: true }];
        data.lists.forEach(function (l) {
            mine.push({ id: l.id, name: l.name, topic: l.topic || '', channels: l.channels, own: true });
        });
        return mine.concat(presets());
    }
    function copyOf(entry) {
        var copy = { n: entry.n, c: entry.c };
        ['m', 'v', 't', 'only'].forEach(function (k) { if (entry[k]) copy[k] = entry[k]; });
        return copy;
    }

    TL.store = {
        FAV: FAV,
        same: same,

        allLists: allLists,
        lists: function () { return allLists().filter(function (l) { return !data.hidden[l.id]; }); },
        customLists: function () { return data.lists.slice(); },

        hidden: function (listId) { return !!data.hidden[listId]; },
        setHidden: function (listId, yes) {
            if (yes) data.hidden[listId] = 1; else delete data.hidden[listId];
            save();
        },
        // Mueve una temática dentro de su grupo: las propias entre ellas y las incluidas entre ellas.
        moveList: function (listId, delta) {
            var ids = data.lists.map(function (l) { return l.id; });
            var mine = ids.indexOf(listId) >= 0;
            if (!mine) ids = presets().map(function (l) { return l.id; });
            var from = ids.indexOf(listId), to = from + delta;
            if (from < 0 || to < 0 || to >= ids.length) return;
            if (mine) data.lists.splice(to, 0, data.lists.splice(from, 1)[0]);
            else { ids.splice(to, 0, ids.splice(from, 1)[0]); data.order = ids; }
            save();
        },

        has: function (listId, entry) {
            var ch = own(listId);
            return !!ch && indexOf(ch, entry) >= 0;
        },
        add: function (listId, entry) {
            var ch = own(listId);
            if (!ch || indexOf(ch, entry) >= 0) return false;
            ch.push(copyOf(entry));
            return save();
        },
        remove: function (listId, entry) {
            var ch = own(listId);
            var i = ch ? indexOf(ch, entry) : -1;
            if (i < 0) return false;
            ch.splice(i, 1);
            return save();
        },
        move: function (listId, index, delta) {
            var ch = own(listId);
            var to = index + delta;
            if (!ch || to < 0 || to >= ch.length) return index;
            ch.splice(to, 0, ch.splice(index, 1)[0]);
            save();
            return to;
        },

        // topic es lo que escribió el usuario: sirve para buscarle más canales después.
        createList: function (name, topic, channels) {
            var id = 'mi-' + Date.now().toString(36);
            data.lists.push({ id: id, name: name, topic: topic || '', channels: (channels || []).map(copyOf) });
            save();
            return id;
        },
        renameList: function (listId, name) {
            data.lists.forEach(function (l) { if (l.id === listId) l.name = name; });
            save();
        },
        deleteList: function (listId) {
            data.lists = data.lists.filter(function (l) { return l.id !== listId; });
            delete data.hidden[listId];
            save();
        },

        last: function () { return data.last; },
        setLast: function (listId, index) { data.last = { list: listId, i: index }; save(); },

        // El número sube cuando cambian las teclas, para mostrar la ayuda una vez más.
        helpSeen: function () { return data.help >= 3; },
        setHelpSeen: function () { data.help = 3; save(); },

        // Idioma de los subtítulos, o vacío si no se muestran. Hasta la 1.5.0 se guardaba solo sí o no.
        captions: function () { return data.captions === 1 ? 'es' : data.captions || ''; },
        captionsName: function () { return data.captionsName || 'Español'; },
        setCaptions: function (language, name) {
            data.captions = language;
            if (language) data.captionsName = name;
            save();
        },

        theme: function () { return data.theme || ''; },
        setTheme: function (id) { data.theme = id; save(); },

        loadCache: function () { return read(CACHE_KEY, {}); },
        saveCache: function (cache) { write(CACHE_KEY, cache); }
    };
})();
