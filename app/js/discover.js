/*
 * Propone canales para un tema escrito por el usuario ("Deportes - Tenis"), sin IA:
 *   1. Busca el tema en YouTube de varias formas: canales, videos largos recientes y en vivo.
 *   2. Aprende qué palabras usan esos resultados ("tennis" también es "tenis", "atp", "wta").
 *   3. Revisa los canales que más se repiten: cuánto hablan del tema, si siguen activos,
 *      si están en vivo y si dejan verse fuera de YouTube.
 */
(function () {
    'use strict';
    var TL = window.TL;
    var yt = TL.yt;

    var MAX_CHECK = 28;     // canales que se revisan a fondo
    var SECOND_TRY = 16;    // y los que se agregan si salieron menos de ENOUGH
    var ENOUGH = 8;
    var AT_ONCE = 3;        // consultas simultáneas: con más, YouTube frena
    var STALE = 5000;       // horas sin publicar (unos siete meses) para darlo por abandonado

    // Palabras que salen en videos de cualquier tema.
    var COMMON = {};
    ('para como este esta esto estos estas todo todos toda todas desde hasta entre sobre cuando donde quien porque pero solo mejor mejores ' +
        'peor nuevo nueva nuevos nuevas gran grandes mundo hola hoy ayer ahora vida dia dias noche ano anos mes semana hora horas minutos ' +
        'video videos youtube canal canales vivo directo live stream streaming completo completa completos capitulo capitulos episodio temporada ' +
        'programa programas parte final especial oficial official channel full episode season part best top new with from this that your ' +
        'what when they will have more most free the and for you are our all how why one out watch welcome bienvenido bienvenidos ' +
        'suscribete subscribe contenido noticias news show podcast entrevista mas muy sus los las del con por una que tus nos ser son sin ' +
        'hay fue han ver vez dos tres cada otro otra otros nuestro nuestra nuestros gratis primer primera historia historias secretos ' +
        'aqui asi tan bien tiene hace hacer puede sera facil faciles soy eres encontrar encontraras aprende aprender mira gracias amigos gente personas mejora shorts clip clips resumen partido partidos game games compilation music musica ' +
        'espanol chile latino latinoamerica enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre ' +
        'lunes martes miercoles jueves viernes sabado domingo january february march april june july august september october november december')
        .split(' ').forEach(function (w) { COMMON[w] = true; });

    function words(text) {
        return yt.plain(text).split(/[^a-z0-9ñ]+/).filter(function (w) { return w.length > 2 && !/^\d+$/.test(w); });
    }
    function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

    // "Deportes - Tenis": lo específico es lo último; lo demás solo afina la búsqueda.
    function parse(topic) {
        var parts = topic.split(/\s+[-–—]\s+|\s*[:>\/|,]\s*/).filter(function (p) { return p.trim(); });
        return { core: (parts[parts.length - 1] || topic).trim(), all: parts.join(' ').trim() };
    }

    function spanish(text) {
        return (yt.plain(text).match(/\b(el|la|los|las|y|en|del|una|para|con|es)\b/g) || []).length > 2;
    }

    // Raíz de una palabra: "cocinar", "cocinando" y "cocina" cuentan como lo mismo.
    function stem(w) {
        return w.length > 5 ? w.replace(/(ciones|cion|mente|ando|iendo|ar|er|ir|os|as|es|s|a|o|e)$/, '') : w.replace(/s$/, '');
    }

    /*
     * onProgress({ step, done, total, found }), cb(err, { channels, blocked, words }).
     * known(channelId) dice si ese canal ya está en la lista. Devuelve una función para cancelar.
     */
    function discover(topic, known, onProgress, cb) {
        var t = parse(topic);
        var stopped = false;
        var pool = {};      // channelId -> candidato
        var failures = 0, blockedNames = [];

        function candidate(r) {
            return pool[r.channelId] || (pool[r.channelId] = {
                id: r.channelId, name: r.channel, subs: 0, about: '', titles: [], lives: [], rank: 0, videos: 0
            });
        }

        // De a pocas a la vez; next() recibe la siguiente tarea cuando una termina.
        function each(items, run, end) {
            var at = 0, busy = 0;
            function next() {
                if (stopped) return;
                if (at >= items.length && !busy) return end();
                while (busy < AT_ONCE && at < items.length) {
                    busy++;
                    run(items[at++], once(function () { busy--; next(); }));
                }
            }
            next();
        }
        function once(f) {
            var called = false;
            return function () { if (!called) { called = true; f(); } };
        }

        // El tema a secas trae sobre todo aficionados; "en vivo" y "canal de" traen los oficiales.
        var searches = [
            [yt.searchChannels, t.core, addChannels],
            [yt.searchChannels, t.core + ' en vivo', addChannels],
            [yt.searchChannels, 'canal de ' + t.core, addChannels],
            [yt.searchVideos, t.core, addVideos],
            [yt.search, t.core + ' en vivo', addLives],
            [yt.searchVideos, t.all === t.core ? t.core + ' programa' : t.all, addVideos],
            [yt.search, t.core + ' live', addLives]
        ];
        if (t.all !== t.core) searches.push([yt.searchChannels, t.all, addChannels]);
        function addChannels(rows) {
            rows.forEach(function (r, i) {
                var c = candidate(r);
                c.subs = c.subs || r.subs;
                c.about = c.about || r.about;
                c.rank += 3 * (1 - i / 20);
            });
        }
        function addVideos(rows) {
            rows.forEach(function (r) { var c = candidate(r); c.titles.push(r.title); c.videos++; });
        }
        function addLives(rows) {
            rows.forEach(function (r) { candidate(r).lives.push(r); });
        }

        var asked = 0;
        onProgress({ step: 'search', done: 0, total: searches.length, found: 0 });
        each(searches, function (s, next) {
            s[0](s[1], function (err, rows) {
                if (stopped) return;
                if (err) failures++; else s[2](rows);
                onProgress({ step: 'search', done: ++asked, total: searches.length, found: Object.keys(pool).length });
                next();
            });
        }, function () {
            if (failures === searches.length) return cb('red');
            check(learn());
        });

        // Palabras del tema: las que escribió el usuario y las que comparten muchos de los canales hallados.
        function learn() {
            var core = words(t.core).filter(function (w) { return !COMMON[w]; });
            if (!core.length) core = words(t.core);
            var count = {}, total = 0;
            Object.keys(pool).forEach(function (id) {
                var c = pool[id], seen = {};
                if (!c.rank && !c.videos) return; // lo en vivo trae mucho ruido para aprender de ahí
                total++;
                words([c.name, c.about].concat(c.titles).join(' ')).forEach(function (w) {
                    var s = stem(w);
                    if (!seen[s] && !COMMON[w] && s.length > 2) { seen[s] = true; count[s] = (count[s] || 0) + 1; }
                });
            });
            var all = core.map(stem), size = all.length;
            Object.keys(count).filter(function (s) {
                return count[s] >= Math.max(4, total * 0.11);
            }).sort(function (a, b) { return count[b] - count[a]; }).forEach(function (s) {
                // "chilen" sobra si ya está "chile": se comparan comienzos de palabra.
                var extra = !all.some(function (x) { return s.indexOf(x) === 0 || x.indexOf(s) === 0; });
                if (extra && all.length < size + 7) all.push(s);
            });
            return { core: all.slice(0, size), all: all };
        }

        // Cuánto habla un texto del tema, de 0 a 1. Si el tema tiene varias palabras ("Historia de
        // Chile"), una sola de ellas dice poco.
        function matcher(list, needed, inside) {
            var tests = list.map(function (s) { return new RegExp((inside ? '' : '\\b') + escapeRe(s)); });
            return function (text) {
                var p = yt.plain(text);
                var hits = tests.filter(function (re) { return re.test(p); }).length;
                return hits >= needed ? 1 : hits ? 0.35 : 0;
            };
        }

        function check(vocab) {
            var needed = Math.min(vocab.core.length, 2);
            var about = matcher(vocab.all, needed);
            // En los nombres vale también pegado a otra palabra: "BATennis".
            var named = matcher(vocab.core, needed, vocab.core.join('').length / vocab.core.length >= 4);
            function onTopic(text) { return about(text) === 1; }
            function inName(text) { return named(text) === 1; }
            var list = Object.keys(pool).map(function (id) { return pool[id]; }).filter(function (c) {
                c.lives = c.lives.filter(function (l) { return onTopic(l.title) || inName(c.name); });
                return !known(c.id) && (c.rank || c.videos || c.lives.length);
            });
            list.forEach(function (c) {
                c.pre = c.rank + (c.videos ? 1.5 + Math.min(c.videos, 4) : 0) + (c.lives.length ? 2.5 : 0) +
                    (inName(c.name) ? needed > 1 ? 3.5 : 1.5 : inName(c.about) ? 1.5 : 0) + (c.subs ? Math.log(c.subs) / Math.LN10 * 1.1 - 4 : c.rank ? -1.5 : 0) +
                    (spanish(c.about) ? 1.5 : 0);
            });
            list.sort(function (a, b) { return b.pre - a.pre; });
            var done = 0, good = [];
            batch(list.slice(0, MAX_CHECK), function () {
                if (good.length >= ENOUGH) finish();
                else batch(list.slice(MAX_CHECK, MAX_CHECK + SECOND_TRY), finish);
            });
            function batch(part, end) {
                var total = done + part.length;
                onProgress({ step: 'check', done: done, total: total, found: good.length });
                each(part, function (c, next) {
                    review(c, { about: about, onTopic: onTopic, inName: inName, words: vocab.all }, function (result) {
                        if (stopped) return;
                        if (result) good.push(result);
                        onProgress({ step: 'check', done: ++done, total: total, found: good.length });
                        next();
                    });
                }, end);
            }
            function finish() {
                good.sort(function (a, b) { return b.score - a.score; });
                good.forEach(function (g, i) { g.on = i < 14 && g.focus >= 0.4 && !g.foreign; });
                cb(null, { channels: good, blocked: blockedNames, words: vocab.all });
            }
        }

        // Mira qué publica el canal. cb(null) si no sirve para el tema.
        function review(c, topic, cb) {
            yt.channel(c.id, function (err, info) {
                if (stopped) return;
                if (err) { failures++; return cb(null); }
                yt.videos(c.id, function (err2, uploads) {
                    if (stopped) return;
                    var past = info.past.concat(uploads || []);
                    var titles = past.concat(info.lives).map(function (v) { return v.title; });
                    var focus = titles.reduce(function (sum, t) { return sum + topic.about(t); }, 0) / (titles.length || 1);
                    var lives = info.lives.filter(function (l) { return topic.onTopic(l.title); });
                    // Un canal dedicado no repite el tema en cada título: ahí vale también el nombre.
                    // También si se presenta con el tema al comienzo de su descripción.
                    // El nombre solo no basta: "Jazzghost" es un canal de videojuegos.
                    var dedicated = topic.inName(c.about.slice(0, 110)) || (topic.onTopic(c.about) && focus >= 0.25) ||
                        (topic.inName(info.name) && (focus >= 0.1 || titles.length < 10 || topic.inName(c.about)));
                    if (dedicated) { focus = Math.max(focus, 0.75); lives = info.lives; }
                    if (focus < 0.2) return cb(null);

                    // "Todo Dulces | Recetas y clases de cocina" -> "Todo Dulces"
                    var name = info.name || c.name, short = name.split(/\s+[|‖•]\s*/)[0].trim();
                    var entry = { n: short.length > 3 ? short : name, c: c.id };
                    if (focus < 0.6) entry.only = topic.words.map(escapeRe).join('|');
                    var usable = past.filter(function (v) { return v.minutes >= 3 && yt.about(v.title, entry); })
                        .sort(function (a, b) { return a.age - b.age; });
                    var newest = usable.length ? usable[0].age : Infinity;
                    if (!lives.length && newest > STALE) return cb(null);
                    // Para mostrar y comprobar, un video de verdad y no un avance corto: el largo depende del canal.
                    var least = [20, 8, 3].filter(function (min) {
                        return usable.slice(0, 10).filter(function (v) { return v.minutes >= min; }).length >= 3;
                    })[0] || 3;

                    // Títulos en otro alfabeto: se ofrece, pero sin marcar.
                    var foreign = titles.filter(function (s) { return /[\u0370-\u1fff\u3040-\ud7af]/.test(s); }).length > titles.length / 2;
                    var long = usable.filter(function (v) { return v.minutes >= least; });
                    playable(lives.concat(long).slice(0, 2), function (ok) {
                        if (stopped) return;
                        if (!ok) { blockedNames.push(entry.n); return cb(null); }
                        cb({
                            entry: entry, info: info, uploads: uploads || [], focus: focus, foreign: foreign,
                            live: lives[0] || null, latest: long[0] || usable[0] || null,
                            score: c.pre + focus * 5 + (lives.length ? 2.5 : 0) + (newest <= 168 ? 2 : newest <= 730 ? 1 : 0) - (foreign ? 5 : 0)
                        });
                    });
                });
            });
        }

        // Basta con que uno de los dos primeros se pueda ver. Si no se puede averiguar, se da por bueno.
        function playable(videos, cb) {
            if (!videos.length) return cb(false);
            yt.embeddable(videos[0].id, function (ok) {
                if (ok !== false) return cb(true);
                if (videos.length < 2) return cb(false);
                playable(videos.slice(1), cb);
            });
        }

        return function () { stopped = true; };
    }

    TL.discover = discover;
})();
