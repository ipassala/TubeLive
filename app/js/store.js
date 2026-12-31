/*
 * Favoritos, listas propias y último canal visto. Se guardan en la TV (localStorage).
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

    TL.store = {
        FAV: FAV,
        same: same,

        lists: function () {
            var mine = [{ id: FAV, name: 'Favoritos', channels: data.fav, own: true, fixed: true }];
            data.lists.forEach(function (l) {
                mine.push({ id: l.id, name: l.name, channels: l.channels, own: true });
            });
            return mine.concat(TL.PRESETS);
        },
        customLists: function () { return data.lists.slice(); },

        has: function (listId, entry) {
            var ch = own(listId);
            return !!ch && indexOf(ch, entry) >= 0;
        },
        add: function (listId, entry) {
            var ch = own(listId);
            if (!ch || indexOf(ch, entry) >= 0) return false;
            var copy = { n: entry.n, c: entry.c };
            if (entry.m) copy.m = entry.m;
            if (entry.r) copy.r = entry.r;
            if (entry.v) copy.v = entry.v;
            if (entry.t) copy.t = entry.t;
            ch.push(copy);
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

        createList: function (name) {
            var id = 'mi-' + Date.now().toString(36);
            data.lists.push({ id: id, name: name, channels: [] });
            save();
            return id;
        },
        renameList: function (listId, name) {
            data.lists.forEach(function (l) { if (l.id === listId) l.name = name; });
            save();
        },
        deleteList: function (listId) {
            data.lists = data.lists.filter(function (l) { return l.id !== listId; });
            save();
        },

        last: function () { return data.last; },
        setLast: function (listId, index) { data.last = { list: listId, i: index }; save(); },

        helpSeen: function () { return !!data.help; },
        setHelpSeen: function () { data.help = 1; save(); },

        loadCache: function () { return read(CACHE_KEY, {}); },
        saveCache: function (cache) { write(CACHE_KEY, cache); }
    };
})();
