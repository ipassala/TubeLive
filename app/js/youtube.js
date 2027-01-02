/*
 * Consultas a YouTube a través del servicio local: qué está transmitiendo un canal
 * y búsqueda de videos, transmisiones y canales.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var API = 'http://127.0.0.1:8099';
    var STREAMS_TAB = 'EgdzdHJlYW1z8gYECgJ6AA=='; // pestaña "En directo" de un canal
    var VIDEOS_TAB = 'EgZ2aWRlb3PyBgQKAjoA';      // pestaña "Vídeos" de un canal
    var LISTS_TAB = 'EglwbGF5bGlzdHPyBgQKAkIA';   // pestaña "Listas" de un canal
    var ONLY_LIVE = 'EgJAAQ==';                   // filtros de la búsqueda: en directo,
    var ONLY_CHANNELS = 'EgIQAg==';               // canales,
    var ONLY_VIDEOS = 'EgYIBBABGAI=';             // y videos de más de 20 minutos de este mes
    // Los de explore() y, para Descubrir, videos de 4 a 20 minutos: de este año (year) o de cualquiera (brief),
    // y de más de 20 de este año (yearLong).
    var KINDS = {
        videos: 'EgIQAQ==', channels: ONLY_CHANNELS, live: ONLY_LIVE,
        year: 'EgYIBRABGAM=', yearLong: 'EgYIBRABGAI=', brief: 'EgQQARgD'
    };

    /*
     * Lo que se usa de una pestaña de canal. Sin esto YouTube manda cerca de 800 KB, y en la TV
     * recibirlos y leerlos se nota. sectionListRenderer va completo: es la portada, que YouTube
     * entrega cuando el canal no tiene esa pestaña y puede venir armada de varias formas.
     */
    var FIELDS = 'contents.twoColumnBrowseResultsRenderer.tabs.tabRenderer.content(sectionListRenderer,' +
        'richGridRenderer.contents.richItemRenderer.content(' +
        'lockupViewModel(contentId,contentImage,metadata.lockupMetadataViewModel(title,metadata)),' +
        'videoRenderer(videoId,title,thumbnailOverlays,badges,ownerText,longBylineText,viewCountText))),' +
        'metadata.channelMetadataRenderer(title,avatar)';
    // Y de una búsqueda, que así pesa ocho veces menos. Lo segundo es para las páginas que siguen.
    var HITS = 'itemSectionRenderer.contents(' +
        'videoRenderer(videoId,title,lengthText,publishedTimeText,viewCountText,ownerText,longBylineText,thumbnailOverlays,badges,' +
        'channelThumbnailSupportedRenderers.channelThumbnailWithLinkRenderer.thumbnail),' +
        'channelRenderer(channelId,title,thumbnail,subscriberCountText,videoCountText)),' +
        'continuationItemRenderer.continuationEndpoint.continuationCommand.token';
    var RESULTS = 'contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer.contents(' + HITS + '),' +
        'onResponseReceivedCommands.appendContinuationItemsAction.continuationItems(' + HITS + ')';
    // De una lista de reproducción, que completa pesa más de un megabyte.
    var ITEMS = 'contents.twoColumnBrowseResultsRenderer.tabs.tabRenderer.content.sectionListRenderer.contents.itemSectionRenderer.contents.' +
        'lockupViewModel(contentId,contentImage.thumbnailViewModel.overlays.thumbnailBottomOverlayViewModel.badges.thumbnailBadgeViewModel.text,' +
        'metadata.lockupMetadataViewModel(title.content,metadata.contentMetadataViewModel.metadataRows.metadataParts))';

    // TizenBrew arranca el servicio mientras carga la página: al abrir la app puede no estar listo aún.
    var STARTUP = 10000;
    var opened = Date.now();
    var serviceUp = false;

    function call(endpoint, payload, cb) {
        send(endpoint, payload, function (err, data) {
            if (err === 'red' && !serviceUp && Date.now() - opened < STARTUP) {
                return setTimeout(function () { call(endpoint, payload, cb); }, 400);
            }
            cb(err, data);
        });
    }

    // Una pestaña de un canal, solo con lo necesario. Si así no llega nada, la pide completa: puede que
    // YouTube haya cambiado cómo la arma.
    function tab(channelId, params, cb) {
        function whole() { call('browse', { browseId: channelId, params: params }, cb); }
        if (!FIELDS) return whole();
        // Dentro de context: un servicio de una versión anterior lo ignora.
        call('browse', { browseId: channelId, params: params, context: { fields: FIELDS } }, function (err, data) {
            if (err === 'http 400') { FIELDS = ''; return whole(); }
            if (err) return cb(err);
            var some = find(data, 'lockupViewModel', []).length || find(data, 'videoRenderer', []).length;
            if (some) cb(null, data); else whole();
        });
    }

    // Al volver a la app, la TV pudo haber detenido el servicio. cb(true) apenas responde y cb(false) si
    // en unos segundos no lo hace.
    function wake(cb) {
        opened = Date.now();
        serviceUp = false;
        (function ping() {
            var xhr = new XMLHttpRequest(), answered = false;
            function again() {
                if (answered) return;
                answered = true;
                if (Date.now() - opened > 5000) cb(false); else setTimeout(ping, 500);
            }
            xhr.open('GET', API + '/ping', true);
            xhr.timeout = 2000;
            xhr.onload = function () { answered = true; serviceUp = true; cb(true); };
            xhr.onerror = again;
            xhr.ontimeout = again;
            xhr.send();
        })();
    }

    function send(endpoint, payload, cb) {
        var xhr = new XMLHttpRequest();
        var done = false;
        function finish(err, data) {
            if (done) return;
            done = true;
            cb(err, data);
        }
        xhr.open('POST', API + '/yt/' + endpoint, true);
        // text/plain evita la consulta previa (preflight) de CORS.
        xhr.setRequestHeader('Content-Type', 'text/plain');
        xhr.timeout = 10000;
        xhr.onload = function () {
            serviceUp = true;
            if (xhr.status !== 200) return finish('http ' + xhr.status);
            var data;
            try { data = JSON.parse(xhr.responseText); } catch (e) { return finish('json'); }
            finish(null, data);
        };
        xhr.onerror = function () { finish('red'); };
        xhr.ontimeout = function () { finish('timeout'); };
        xhr.send(JSON.stringify(payload));
    }

    function find(node, name, out) {
        if (!node || typeof node !== 'object') return out;
        if (Array.isArray(node)) {
            for (var i = 0; i < node.length; i++) find(node[i], name, out);
            return out;
        }
        for (var key in node) {
            if (key === name) out.push(node[key]);
            else find(node[key], name, out);
        }
        return out;
    }

    function textOf(t) {
        if (!t) return '';
        if (typeof t === 'string') return t;
        if (t.simpleText) return t.simpleText;
        if (t.content) return t.content;
        return (t.runs || []).map(function (r) { return r.text; }).join('');
    }

    // "13.605 usuarios" -> 13605, "2,8 K usuarios" -> 2800, "1,2 M" -> 1200000
    function parseViewers(text) {
        var m = /(\d[\d.,]*)\s*(mil(?:lones)?|k|m)?(?![a-z])/i.exec(text || '');
        if (!m) return 0;
        if (!m[2]) return parseInt(m[1].replace(/[.,]/g, ''), 10) || 0;
        var unit = m[2].toLowerCase();
        var n = parseFloat(m[1].replace(',', '.')) || 0;
        return Math.round(n * (unit === 'k' || unit === 'mil' ? 1e3 : 1e6));
    }

    function fromLockup(v) {
        if (!v.contentId || JSON.stringify(v.contentImage || '').indexOf('BADGE_STYLE_LIVE') < 0) return null;
        var meta = (v.metadata || {}).lockupMetadataViewModel || {};
        var parts = find(meta.metadata, 'metadataParts', []);
        var viewers = 0;
        parts.forEach(function (row) {
            row.forEach(function (p) {
                var t = textOf(p.text);
                if (!viewers && /^\d/.test(t)) viewers = parseViewers(t);
            });
        });
        return { id: v.contentId, title: textOf(meta.title), viewers: viewers };
    }

    function fromVideoRenderer(v) {
        if (!v.videoId) return null;
        var live = JSON.stringify([v.thumbnailOverlays, v.badges]);
        if (live.indexOf('"LIVE"') < 0 && live.indexOf('LIVE_NOW') < 0) return null;
        var owner = ((v.ownerText || v.longBylineText || {}).runs || [])[0] || {};
        var browse = (owner.navigationEndpoint || {}).browseEndpoint || {};
        return {
            id: v.videoId,
            title: textOf(v.title),
            viewers: parseViewers(textOf(v.viewCountText)),
            channel: owner.text || '',
            channelId: browse.browseId || ''
        };
    }

    function parseLives(data) {
        var seen = {};
        return find(data, 'lockupViewModel', []).map(fromLockup)
            .concat(find(data, 'videoRenderer', []).map(fromVideoRenderer))
            .filter(function (l) {
                if (!l || seen[l.id]) return false;
                seen[l.id] = true;
                return true;
            })
            .sort(function (a, b) { return b.viewers - a.viewers; });
    }

    // "1:16:59" -> 77 minutos. Lo que está en vivo o por estrenarse no trae duración.
    function parseMinutes(text) {
        if (!/^\d+(:\d\d){1,2}$/.test(text || '')) return 0;
        var seconds = text.split(':').reduce(function (sum, p) { return sum * 60 + parseInt(p, 10); }, 0);
        return Math.round(seconds / 60);
    }

    // "Emitido hace 19 horas" -> 19, "hace 2 días" -> 48
    var HOURS = { segundo: 0, minuto: 1 / 60, hora: 1, 'día': 24, semana: 168, mes: 730, 'año': 8760 };
    function parseAge(text) {
        var m = /hace (\d+|una?) (segundo|minuto|hora|día|semana|mes|año)/i.exec(text || '');
        return m ? (parseInt(m[1], 10) || 1) * HOURS[m[2].toLowerCase()] : Infinity;
    }

    // Videos grabados de una pestaña del canal, incluidas las transmisiones que ya terminaron.
    function parseEpisodes(data) {
        return find(data, 'lockupViewModel', []).map(function (v) {
            var minutes = 0, when = '';
            find(v.contentImage, 'thumbnailBadgeViewModel', []).forEach(function (b) {
                minutes = minutes || parseMinutes(textOf(b.text));
            });
            var meta = (v.metadata || {}).lockupMetadataViewModel || {};
            find(meta.metadata, 'metadataParts', []).forEach(function (row) {
                row.forEach(function (p) {
                    var m = /hace .+/i.exec(textOf(p.text));
                    if (m) when = m[0];
                });
            });
            return { id: v.contentId, title: textOf(meta.title), minutes: minutes, when: when, age: parseAge(when) };
        }).filter(function (e) { return e.id && e.minutes; });
    }

    // cb(err, [{id, title, minutes, when, age}]) con los últimos videos subidos por el canal. Los que YouTube
    // arma para cada artista ("Nombre - Topic") no tienen videos sino discos: de esos, las canciones.
    function videos(channelId, cb) {
        tab(channelId, VIDEOS_TAB, function (err, data) {
            if (err) return cb(err);
            var list = parseEpisodes(data), albums = list.length ? [] : find(data, 'lockupViewModel', []).filter(function (v) {
                return /^OLAK/.test(v.contentId || '');
            }).slice(0, 2), left = albums.length, songs = [];
            if (!left) return cb(null, list);
            albums.forEach(function (album, k) {
                listing(album.contentId, function (err, data) {
                    songs[k] = err ? [] : parseEpisodes(data);
                    if (!--left) cb(null, songs[0].concat(songs[1] || []));
                });
            });
        });
    }

    // cb(err, [{id, name, count}]) con los programas del canal: sus listas de reproducción.
    function programs(channelId, cb) {
        call('browse', { browseId: channelId, params: LISTS_TAB }, function (err, data) {
            if (err) return cb(err);
            cb(null, find(data, 'lockupViewModel', []).map(function (v) {
                var count = 0;
                find(v.contentImage, 'thumbnailBadgeViewModel', []).forEach(function (b) {
                    count = count || parseInt(textOf(b.text).replace(/\./g, ''), 10) || 0;
                });
                return { id: v.contentId, name: textOf(((v.metadata || {}).lockupMetadataViewModel || {}).title), count: count };
            }).filter(function (p) {
                return /^PL/.test(p.id || '') && p.count > 1 && !/\bshorts?\b/i.test(p.name);
            }));
        });
    }

    // Lo que trae una lista de reproducción: hasta 100. Si con ITEMS no llega nada, la pide completa.
    function listing(listId, cb) {
        function whole() { call('browse', { browseId: 'VL' + listId }, cb); }
        if (!ITEMS) return whole();
        call('browse', { browseId: 'VL' + listId, context: { fields: ITEMS } }, function (err, data) {
            if (err === 'http 400') { ITEMS = ''; return whole(); }
            if (err || find(data, 'lockupViewModel', []).length) return cb(err, data);
            whole();
        });
    }
    // cb(err, episodios) de un programa, en el orden que les dio el canal.
    function programVideos(programId, cb) {
        listing(programId, function (err, data) {
            if (err) return cb(err);
            cb(null, parseEpisodes(data));
        });
    }
    // cb(err, filas) de una lista de música, como las de hits() pero sin la imagen del canal.
    function tracks(listId, cb) {
        listing(listId, function (err, data) {
            if (err) return cb(err);
            cb(null, find(data, 'lockupViewModel', []).map(function (v) {
                var row = parseEpisodes([{ lockupViewModel: v }])[0];
                if (!row) return null;
                find(v.metadata, 'metadataParts', []).forEach(function (parts) {
                    parts.forEach(function (p) {
                        var id = find(p, 'browseId', [])[0], text = textOf(p.text);
                        if (id && !row.channelId) { row.channelId = id; row.channel = artist(text); }
                        else if (/visualizaci|vistas/i.test(text)) row.views = parseViewers(text);
                    });
                });
                delete row.age;
                row.views = row.views || 0;
                return row;
            }).filter(function (row) { return row && row.channelId; }));
        });
    }
    function artist(channel) { return channel.replace(/ - (Topic|Tema)$/, ''); }

    // Búsquedas para proponer canales de un tema. Cada una entrega de qué canal salió el resultado.
    function searchChannels(query, cb) {
        call('search', { query: query, params: ONLY_CHANNELS }, function (err, data) {
            if (err) return cb(err);
            cb(null, find(data, 'channelRenderer', []).map(function (c) {
                var subs = [textOf(c.videoCountText), textOf(c.subscriberCountText)].filter(function (t) { return /suscriptor/i.test(t); })[0];
                return { channelId: c.channelId, channel: textOf(c.title), subs: parseViewers(subs), about: textOf(c.descriptionSnippet) };
            }));
        });
    }
    function searchVideos(query, cb) {
        call('search', { query: query, params: ONLY_VIDEOS }, function (err, data) {
            if (err) return cb(err);
            cb(null, find(data, 'videoRenderer', []).map(function (v) {
                var owner = ((v.ownerText || v.longBylineText || {}).runs || [])[0] || {};
                return {
                    id: v.videoId, title: textOf(v.title), channel: owner.text || '',
                    channelId: ((owner.navigationEndpoint || {}).browseEndpoint || {}).browseId || ''
                };
            }).filter(function (v) { return v.channelId; }));
        });
    }

    // cb(true) si el video se puede ver en TubeLive, cb(false, motivo) si su dueño lo bloquea fuera de
    // YouTube o no se está transmitiendo, y cb(null) si no se pudo averiguar.
    function embeddable(videoId, cb) {
        call('embed', { videoId: videoId }, function (err, data) {
            cb(err || !data.status ? null : data.status === 'OK', err ? '' : data.status);
        });
    }

    /*
     * Contenido hecho con IA. YouTube lo marca ("Creado con IA") cuando quien lo subió lo declara o él mismo se
     * da cuenta. Muchos no lo declaran: por eso también se mira si lo cuentan en el título, el nombre del canal,
     * la descripción o las etiquetas. Lo que nadie dice no hay cómo saberlo.
     */
    var MADE = 'engagementPanels.engagementPanelSectionListRenderer.content.structuredDescriptionContentRenderer.items.' +
        'howThisWasMadeSectionViewModel(bodyHeader.content,bodyText.content)';
    var BEFORE_AI = Date.UTC(2023, 5, 1);    // hasta aquí casi no había: no hace falta preguntar
    var MAKERS = 'sunoai|udio|riffusion|mureka|musicgen|midjourney|eleven ?labs|heygen|kling ?ai|hailuo|runwayml|stable diffusion|synthesia|invideo';
    var THINGS = 'generated|generad[oa]s?|generativ[oa]s?|generative|assisted|music|songs?|covers?|art|artists?|bands?|vocals?|voices?|visuals?|videos?|animations?|tools?|musica|cancion(?:es)?';
    var TELLING = [
        new RegExp('\\b(' + MAKERS + ')\\b'),
        /\b(with|con|by|en|in|using|usando|feat\.?|via) ?suno\b|\bsuno ?\.?(ai|com|v\d|studio)|#suno\b/, // a secas es "escucha", en hindi
        /\b(inteligencia artificial|artificial intelligence|inteligencia artificiale|intelligenza artificiale|intelligence artificielle)\b/,
        /\b(cread|generad|hech|realizad|producid|elaborad|compuest|narrad|desarrollad|asistid|apoy|ayuda)\w*\b[^.\n]{0,50}\bia\b/,
        /\b(made|created|generated|produced|composed|powered|assisted|using|use of|with)\b[^.\n]{0,30}\bai\b/,
        new RegExp('\\b(ai|ia)[- ]?(' + THINGS + ')\\b'),
        /#(ai|ia)\b/
    ];
    function flat(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    // "Sin IA", "no AI was used": es justo lo contrario.
    function claims(text) { return flat(text).replace(/\b(no|not|sin|without|zero|cero|non)( use of| uso de)? (ai|ia|inteligencia artificial|artificial intelligence)\b/gi, ''); }
    function tellsAI(text) {
        text = claims(text).toLowerCase();
        return TELLING.some(function (r) { return r.test(text); });
    }
    // Un título corto casi nunca lo explica: basta con que diga IA o AI en mayúsculas. "J'AI" no cuenta.
    function namedAI(v) {
        var text = v.title + ' · ' + v.channel;
        return /(^|[^\w'’])(IA|AI|A\.I\.)(?![\w'’])/.test(claims(text)) || tellsAI(text);
    }
    function olderThanAI(v) { return !!v.when && Date.now() - parseAge(v.when) * 3600000 < BEFORE_AI; }
    // cb(true) si está hecho con IA, cb(false) si nada lo indica y cb(null) si no se pudo averiguar.
    function madeByAI(v, cb) {
        var left = 2, sure = null;
        function heard(yes) {
            if (!left) return;
            if (yes !== null) sure = yes;
            left = yes ? 0 : left - 1;
            if (!left) cb(sure);
        }
        if (olderThanAI(v)) return cb(false);
        if (namedAI(v)) return cb(true);
        call('next', { videoId: v.id, context: { fields: MADE } }, function (err, data) {
            if (err) return heard(null);
            heard(find(data, 'howThisWasMadeSectionViewModel', []).some(function (how) {
                // También se usa para "Doblado automáticamente", que no dice nada del video.
                return /\bia\b|alterad|sintetic/.test(plain(textOf(how.bodyHeader)));
            }));
        });
        call('player', { videoId: v.id, context: { fields: 'videoDetails(shortDescription,keywords)' } }, function (err, data) {
            var about = (data && data.videoDetails) || {};
            heard(err ? null : tellsAI(about.shortDescription + '\n' + (about.keywords || []).join('\n')));
        });
    }

    // cb(segundos) con la hora en que empezó una transmisión, o cb(0) si no se pudo saber.
    function began(videoId, cb) {
        var fields = 'microformat.playerMicroformatRenderer.liveBroadcastDetails.startTimestamp';
        call('player', { videoId: videoId, context: { fields: fields } }, function (err, data) {
            cb(err ? 0 : Date.parse(find(data, 'startTimestamp', [])[0] || '') / 1000 || 0);
        });
    }

    // cb(err, { name, avatar, lives: [{id, title, viewers}], past }) con los lives de mayor a menor
    // audiencia. past son las transmisiones terminadas, en el formato de videos().
    function channel(channelId, cb) {
        tab(channelId, STREAMS_TAB, function (err, data) {
            if (err) return cb(err);
            var meta = (data.metadata || {}).channelMetadataRenderer || {};
            var thumbs = (meta.avatar || {}).thumbnails || [];
            cb(null, {
                name: meta.title || '',
                avatar: thumbs.length ? thumbs[0].url.replace(/=s\d+/, '=s176') : '',
                lives: parseLives(data),
                past: parseEpisodes(data)
            });
        });
    }

    // Si el texto es un @usuario, un enlace o un ID de canal, averigua cuál: cb(err, channelId), vacío si
    // no existe. Si no lo es, devuelve false.
    function named(text, cb) {
        var id = /(UC[\w-]{22})/.exec(text);
        var handle = /(?:^|youtube\.com\/)(@[\w.\-]+)/i.exec(text);
        if (id) cb(null, id[1]);
        else if (handle) call('navigation/resolve_url', { url: 'https://www.youtube.com/' + handle[1] }, function (err, data) {
            if (err && err !== 'http 404') return cb(err);
            cb(null, (find(data, 'browseEndpoint', [])[0] || {}).browseId || '');
        });
        return !!(id || handle);
    }

    // Lo que se está transmitiendo sobre algo. Acepta también un canal, como lo entiende named().
    function search(query, cb) {
        var q = query.trim();
        if (named(q, function (err, id) {
            if (err) return cb(err);
            if (id) searchChannel(id, cb); else cb(null, []);
        })) return;
        call('search', { query: q, params: ONLY_LIVE }, function (err, data) {
            if (err) return cb(err);
            cb(null, find(data, 'videoRenderer', []).map(fromVideoRenderer).filter(function (l) {
                return l && l.channelId;
            }));
        });
    }

    /*
     * Una búsqueda como la de YouTube, en el orden que él da. kind: all | videos | channels | live.
     * cb(err, rows, more). En rows hay canales { channelId, channel, avatar, about } y videos, que se
     * distinguen por su id. Con more, nextPage() trae los que siguen.
     */
    function explore(query, kind, cb) {
        var q = query.trim();
        if (named(q, function (err, id) {
            if (err) return cb(err);
            if (!id) return results({ query: q.replace(/^.*@/, ''), params: KINDS[kind] }, cb); // no era de nadie
            channel(id, function (err, info) {
                if (err && err !== 'http 404' && err !== 'http 400') return cb(err);
                if (err || !info.name) return cb(null, [], '');
                var lives = info.lives.map(function (l) {
                    return { id: l.id, title: l.title, viewers: l.viewers, live: true, channel: info.name, channelId: id };
                });
                cb(null, [{ channelId: id, channel: info.name, avatar: info.avatar, about: lives.length ? 'En vivo ahora' : '' }]
                    .concat(kind === 'channels' ? [] : lives), '');
            });
        })) return;
        results({ query: q, params: KINDS[kind] }, cb);
    }
    function nextPage(more, cb) { results({ continuation: more }, cb); }
    // Lo mismo, sin averiguar si el texto es un @usuario.
    function hits(query, kind, cb) { results({ query: query, params: KINDS[kind] }, cb); }
    function results(payload, cb) {
        if (RESULTS) payload.context = { fields: RESULTS };
        call('search', payload, function (err, data) {
            if (err === 'http 400' && RESULTS) { // YouTube cambió algún nombre: pedirla completa
                RESULTS = '';
                delete payload.context;
                return results(payload, cb);
            }
            if (err) return cb(err);
            var rows = [], seen = {};
            find(data, 'itemSectionRenderer', []).forEach(function (section) {
                (section.contents || []).forEach(function (item) {
                    var row = item.channelRenderer ? fromChannelRenderer(item.channelRenderer) : item.videoRenderer && fromHit(item.videoRenderer);
                    if (!row || !row.channelId || seen[row.id || row.channelId]) return;
                    seen[row.id || row.channelId] = true;
                    rows.push(row);
                });
            });
            cb(null, rows, (find(data, 'continuationCommand', [])[0] || {}).token || '');
        });
    }
    function avatarOf(node) {
        var image = (find(node, 'thumbnails', [])[0] || [])[0];
        return image ? image.url.replace(/^\/\//, 'https://') : '';
    }
    function fromChannelRenderer(c) {
        return {
            channelId: c.channelId, channel: textOf(c.title), avatar: avatarOf(c.thumbnail),
            about: [textOf(c.subscriberCountText), textOf(c.videoCountText)].filter(Boolean).join(' · ')
        };
    }
    function fromHit(v) {
        var live = fromVideoRenderer(v), time = textOf(v.lengthText), avatar = avatarOf(v.channelThumbnailSupportedRenderers), owner;
        if (live) { live.live = true; live.avatar = avatar; return live; }
        if (!v.videoId || !time) return null; // todavía no se estrena
        owner = ((v.ownerText || v.longBylineText || {}).runs || [])[0] || {};
        return {
            id: v.videoId, title: textOf(v.title), minutes: Math.max(1, parseMinutes(time)),
            when: (/hace .+/i.exec(textOf(v.publishedTimeText)) || [''])[0], views: parseViewers(textOf(v.viewCountText)),
            channel: owner.text || '', channelId: ((owner.navigationEndpoint || {}).browseEndpoint || {}).browseId || '', avatar: avatar
        };
    }

    // Listas de reproducción sobre algo, de las que arma la gente: cb(err, ids).
    var LISTS = 'contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer.contents.itemSectionRenderer.contents.' +
        'lockupViewModel(contentId,contentType)';
    function playlists(query, cb) {
        var payload = { query: query, params: 'EgIQAw==' };
        if (LISTS) payload.context = { fields: LISTS };
        call('search', payload, function (err, data) {
            if (err === 'http 400' && LISTS) { LISTS = ''; return playlists(query, cb); }
            if (err) return cb(err);
            cb(null, find(data, 'lockupViewModel', []).map(function (l) { return l.contentId; }).filter(function (id) { return /^PL/.test(id); }));
        });
    }

    // Cómo podría seguir lo que se está escribiendo: cb([textos]). YouTube lo entrega como un script, así
    // que no pasa por el servicio local. Solo responde a lo último que se preguntó.
    var hinting = null;
    TL.hints = function (data) {
        if (hinting && data && plain(data[0]) === plain(hinting.text)) hinting.cb((data[1] || []).map(function (r) { return r[0]; }));
    };
    function suggest(text, cb) {
        var tag = document.createElement('script');
        hinting = { text: text, cb: cb };
        tag.onload = tag.onerror = function () { document.head.removeChild(tag); };
        tag.src = 'https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&hl=es&gl=cl&ie=utf-8&oe=utf-8&jsonp=TL.hints&q=' +
            encodeURIComponent(text);
        document.head.appendChild(tag);
    }

    function searchChannel(channelId, cb) {
        channel(channelId, function (err, info) {
            if (err === 'http 404' || err === 'http 400') return cb(null, []);
            if (err) return cb(err);
            if (!info.name) return cb(null, []);
            var rows = info.lives.map(function (l) {
                return { id: l.id, title: l.title, viewers: l.viewers, channel: info.name, channelId: channelId };
            });
            // Un canal que hoy no transmite también se puede guardar.
            if (!rows.length) rows.push({ id: '', title: 'Sin transmisión en este momento', viewers: 0, channel: info.name, channelId: channelId });
            cb(null, rows);
        });
    }

    function words(s) {
        return (s || '').toLowerCase().replace(/[^\wáéíóúüñ]+/g, ' ').split(' ').filter(function (w) {
            return w.length > 2 && !/^\d+$/.test(w);
        });
    }

    function similarity(a, b) {
        var wa = words(a), wb = words(b), hits = 0;
        if (!wa.length || !wb.length) return 0;
        wa.forEach(function (w) { if (wb.indexOf(w) >= 0) hits++; });
        return hits / Math.max(wa.length, wb.length);
    }

    // Sin tildes ni mayúsculas, para comparar.
    function plain(s) { return flat(s).toLowerCase(); }
    // Una entrada con "only" pide solo lo que hable de esas palabras: sirve para poner en
    // un tema un canal que también trata otras cosas.
    function about(title, entry) {
        return !entry.only || new RegExp('\\b(' + entry.only + ')', 'i').test(plain(title));
    }

    /*
     * Elige qué transmisión corresponde a una entrada de la lista:
     *   1. la misma que se guardó (v), si sigue en vivo
     *   2. la que calza con el patrón (m), o la de título más parecido al guardado (t)
     *   3. la que tiene más espectadores
     */
    function pick(lives, entry, blocked) {
        var ok = lives.filter(function (l) { return !(blocked && blocked[l.id]) && about(l.title, entry); });
        var i, re, best = null, top = 0.5;
        if (entry.v) for (i = 0; i < ok.length; i++) if (ok[i].id === entry.v) return ok[i];
        if (entry.m) {
            re = new RegExp(entry.m, 'i');
            for (i = 0; i < ok.length; i++) if (re.test(ok[i].title)) return ok[i];
        }
        if (entry.t) {
            ok.forEach(function (l) {
                var s = similarity(entry.t, l.title);
                if (s >= top) { top = s + 0.001; best = l; }
            });
            if (best) return best;
        }
        return ok[0] || null;
    }

    TL.yt = {
        wake: wake,
        channel: channel,
        videos: videos,
        programs: programs,
        programVideos: programVideos,
        tracks: tracks,
        search: search,
        explore: explore,
        nextPage: nextPage,
        hits: hits,
        playlists: playlists,
        suggest: suggest,
        searchChannels: searchChannels,
        searchVideos: searchVideos,
        embeddable: embeddable,
        madeByAI: madeByAI,
        namedAI: namedAI,
        began: began,
        pick: pick,
        about: about,
        plain: plain,
        parseViewers: parseViewers,
        thumb: function (videoId) { return 'https://i.ytimg.com/vi/' + videoId + '/hq720_live.jpg'; },
        still: function (videoId) { return 'https://i.ytimg.com/vi/' + videoId + '/hq720.jpg'; },
        small: function (videoId) { return 'https://i.ytimg.com/vi/' + videoId + '/mqdefault.jpg'; }
    };
})();
