/*
 * Reproductor: un solo iframe de YouTube que se reutiliza. Cambiar de video dentro
 * del mismo reproductor es mucho más rápido que cargar uno nuevo en cada canal.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    /*
     * Los vivos se ven un poco detrás del presente. Pegado a él, YouTube alcanza a guardar pocos
     * segundos y cualquier baja de la red detiene la imagen; más atrás guarda hasta 30. Si igual se
     * detienen, el margen crece. Para el resto de la app, ese punto es "el vivo".
     */
    var MARGIN = 25, MARGIN_MAX = 60;
    var LIVE_EDGE = 8;      // segundos de atraso con que un vivo se sigue considerando al día
    var STUCK = 20000;      // ms sin avanzar para dar por perdido el reproductor y armarlo de nuevo

    var margin = MARGIN;    // cuánto detrás del presente parten los vivos
    var lag = MARGIN;       // y cuánto quedó el que se está viendo: ese punto es "el vivo"
    var edges = {};         // videoId -> {end, at}: por dónde iba cada vivo, y cuándo se supo. Avanza con el reloj
    var placing = null;
    var sought = 0;         // último salto, para no confundirlo con un corte
    var stalled = 0;
    var last = {};          // última orden, para repetirla si el reproductor se pierde
    var pulse = { at: 0, pos: -1, tries: 0, started: false };

    var player = null;
    var ready = false;      // el reproductor acepta órdenes
    var apiReady = false;   // terminó de cargar la IFrame API
    var mode = '';          // 'video' o 'channel'
    var pending = null;     // última orden recibida antes de estar listo
    var asked = '';         // video de la última orden
    var recorded = false;   // lo que se ve es un video grabado, no una transmisión
    var autoMuted = false;
    var wantPause = false;  // la pausa la pidió el usuario
    var pausedAt = 0;
    var kick = null;
    var on = { playing: noop, ended: noop, error: noop, muted: noop, paused: noop, captions: noop, quality: noop, edge: noop };

    function noop() { }

    function handlers() {
        return {
            onReady: function () {
                ready = true;
                if (pending) { var p = pending; pending = null; run(p); }
            },
            onStateChange: function (e) {
                if (e.data !== 2) pausedAt = 0;
                noteStall(e.data);
                if (e.data === 1) { clearTimeout(kick); pulse.started = true; on.playing(currentId()); applyCaptions(false); }
                else if (e.data === 0) on.ended();
                else if (e.data === 2) {
                    pausedAt = pausedAt || Date.now();
                    if (wantPause) return on.paused();
                    // Pausa que nadie pidió: pasa un instante al cambiar de video, y también cuando
                    // YouTube se detiene tras horas sin usar el control. En ese caso, seguir.
                    clearTimeout(kick);
                    kick = setTimeout(function () {
                        if (ready && !wantPause && player.getPlayerState() === 2) player.playVideo();
                    }, 1500);
                }
            },
            onError: function (e) { clearTimeout(kick); on.error(e.data, currentId()); },
            onApiChange: function () { applyCaptions(true); on.captions(); },
            onPlaybackQualityChange: function () { on.quality(); },
            // El navegador no dejó partir con sonido: se parte en silencio y se activa con la próxima tecla.
            onAutoplayBlocked: function () {
                autoMuted = true;
                player.mute();
                player.playVideo();
                on.muted(true);
            }
        };
    }

    function currentId() {
        try { return player.getVideoData().video_id || ''; } catch (e) { return ''; }
    }

    function seek(seconds) {
        sought = Date.now();
        player.seekTo(seconds, true);
    }

    // ------------------------------------------------- margen de los vivos

    // Lo más adelante que se puede ir, contando lo que avanzó la transmisión durante una pausa.
    function edge(s) { return s.seekableEnd + (pausedAt ? (Date.now() - pausedAt) / 1000 : 0); }
    // progressState no está documentado: sin él no hay margen y todo lo demás funciona igual.
    function progress() { return (player && (player.playerInfo || {}).progressState) || {}; }
    // Hay transmisiones que no dejan retroceder, o que recién empiezan.
    function movable(s) {
        return (player.getVideoData() || {}).allowLiveDvr !== false && s.seekableEnd - s.seekableStart > margin + 60;
    }
    // Si no se sabía por dónde iba, el vivo parte en el presente: apenas se sabe, y antes de que se vea,
    // se retrocede. Eso demora un poco más; la próxima vez parte directo en su lugar.
    function stepBack() {
        var id = asked, tries = 0, reset = false;
        clearInterval(placing);
        placing = setInterval(function () {
            if (++tries > 240 || recorded || id !== asked) return clearInterval(placing);
            if (!ready || currentId() !== id) return;
            var s = progress();
            // Al comienzo todavía están los datos del video anterior.
            if (!s.seekableEnd) { reset = true; return; }
            if (!(s.current > 0) || (!reset && tries < 20)) return;
            clearInterval(placing);
            if (!movable(s)) return;
            edges[id] = { end: Math.round(s.seekableEnd), at: Date.now() };
            on.edge(id, edges[id]);
            var late = s.seekableEnd - s.current;
            lag = late;
            if (late < margin - 12 || late > margin + 30) { lag = margin; seek(s.seekableEnd - lag); }
        }, 50);
    }
    // Un vivo que se detuvo sin que nadie lo moviera: los siguientes parten con más margen.
    function noteStall(state) {
        if (state === 3) { if (pulse.started && !recorded && Date.now() - sought > 4000) stalled = Date.now(); return; }
        if (state === 1 && stalled && Date.now() - stalled > 700) {
            var s = progress();
            margin = Math.min(MARGIN_MAX, margin + 10);
            // Lo que se atrasó por el corte es ahora su margen.
            if (s.seekableEnd && movable(s)) lag = Math.max(lag, Math.min(lag + 40, s.seekableEnd - s.current));
        }
        stalled = 0;
    }

    // -------------------------------------------------------- vigilancia

    // Si el video deja de avanzar y nadie lo detuvo (la red se cortó, la TV le quitó el decodificador),
    // se arma el reproductor de nuevo en el mismo punto. Un aviso publicitario también lo detiene: por
    // eso solo se apura cuando está cargando.
    function watchdog() {
        var now = Date.now();
        if (!apiReady || !asked || wantPause || document.hidden) { pulse.at = now; return; }
        var pos = -1, state = 3;
        if (ready) { try { pos = player.getCurrentTime(); state = player.getPlayerState(); } catch (e) { } }
        if (state === 0 || (pos !== pulse.pos && ready)) {
            // Un minuto entero andando bien: borrón y cuenta nueva.
            if (state === 1 && pulse.tries && now - pulse.rebuilt > 60000) pulse.tries = 0;
            pulse.pos = pos;
            pulse.at = now;
            return;
        }
        if (now - pulse.at < (state === 3 ? STUCK : STUCK * 2.5) * (pulse.tries + 1) || pulse.tries >= 4) return;
        pulse.tries++;
        pulse.rebuilt = pulse.at = now;
        var cmd = { video: last.video, channel: last.channel, start: recorded ? Math.floor(pulse.pos > 0 ? pulse.pos : last.start || 0) : 0 };
        if (!recorded) margin = Math.min(MARGIN_MAX, margin + 10);
        rebuild(cmd);
        if (!recorded) stepBack();
    }

    function rebuild(cmd) {
        ready = false;
        cc.done = '';
        cc.waiting = '';
        mode = cmd.channel ? 'channel' : 'video';
        if (player) { try { player.destroy(); } catch (e) { } player = null; }

        var stage = document.getElementById('stage');
        stage.innerHTML = '<div id="yt"></div>';
        var vars = {
            autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1,
            iv_load_policy: 3, hl: 'es', cc_lang_pref: 'es', origin: location.origin
        };
        if (cmd.start) vars.start = cmd.start;
        if (cmd.channel) {
            // Plan B cuando el servicio local no responde: YouTube elige la señal del canal.
            var query = Object.keys(vars).map(function (k) { return k + '=' + encodeURIComponent(vars[k]); }).join('&');
            stage.innerHTML = '<iframe id="yt" allow="autoplay; encrypted-media" src="https://www.youtube.com/embed/live_stream?channel=' +
                encodeURIComponent(cmd.channel) + '&enablejsapi=1&' + query + '"></iframe>';
            player = new YT.Player('yt', { events: handlers() });
        } else {
            var options = { width: '100%', height: '100%', playerVars: vars, events: handlers() };
            if (cmd.video) options.videoId = cmd.video; // vacío, YouTube lo rechaza
            player = new YT.Player('yt', options);
        }
    }

    function run(cmd) {
        wantPause = false;
        pausedAt = 0;
        asked = cmd.video || '';
        last = cmd;
        stalled = 0;
        lag = margin;
        pulse = { at: Date.now(), pos: -1, tries: 0, started: false };
        clearInterval(placing);
        clearTimeout(reloading);
        if (!apiReady) { pending = cmd; return; }
        if (cmd.stop) {
            if (!player) return rebuild({}); // queda listo para el primer video que se elija
            if (ready) player.stopVideo(); else pending = cmd;
            return;
        }
        if (!cmd.channel && !recorded) stepBack();
        if (cmd.channel || mode !== 'video' || !player) return rebuild(cmd);
        if (!ready) { pending = cmd; return; }

        var known = !recorded && edges[cmd.video];
        sought = Date.now();
        player.loadVideoById({
            videoId: cmd.video,
            startSeconds: known ? known.end + (Date.now() - known.at) / 1000 - margin : cmd.start
        });
        // Algunas TVs dejan el video cargado sin partir.
        clearTimeout(kick);
        kick = setTimeout(function () {
            var s = ready ? player.getPlayerState() : 1;
            if (s === -1 || s === 5) player.playVideo();
        }, 5000);
    }

    /*
     * Dónde va el video, en segundos, o null si todavía no se sabe:
     *   { cur, start, end, live, head, seekable }
     * En un vivo, start es lo más atrás que YouTube deja ir; end, el presente menos su margen, y
     * head dice si se está ahí.
     */
    function times() {
        if (!ready || (asked && currentId() !== asked)) return null;
        try {
            var data = player.getVideoData() || {};
            var s = progress(), known = s.seekableEnd > s.seekableStart;
            var start = 0, end = player.getDuration() || 0, cur = player.getCurrentTime() || 0;
            if (known) { start = s.seekableStart; end = recorded ? s.seekableEnd : edge(s) - (movable(s) ? lag : 0); }
            if (!end) return null;
            if (!recorded && cur > end) end = cur;
            return {
                cur: Math.max(start, Math.min(cur, end)), start: start, end: end, live: !recorded,
                head: !recorded && end - cur < LIVE_EDGE,
                seekable: recorded || (data.allowLiveDvr !== false && end - start > 60)
            };
        } catch (e) { return null; }
    }

    // ------------------------------------------------------------- calidad

    /*
     * YouTube ya no obedece a setPlaybackQuality: decide según el tamaño del reproductor y la conexión. Para
     * poner un máximo se arma del tamaño que lleva a esa calidad, y se estira hasta llenar la pantalla. Son
     * alturas en píxeles de la página, medidas en pantallas de densidad 1 (Samsung) y 2 (Android TV). Más
     * chico que 270 no baja de 480p.
     */
    var HEIGHTS = { large: 270, hd720: 600, hd1080: 1080, hd1440: 1440, hd2160: 2160 };
    var cap = '';           // máximo elegido, o vacío si decide YouTube

    // Cuánto se estira lo que dibuja YouTube, o 0 si está de su tamaño.
    function zoomed() { return cap ? window.innerHeight / HEIGHTS[cap] : 0; }
    function fit() {
        var style = document.getElementById('stage').style, zoom = zoomed();
        style.width = zoom ? window.innerWidth / zoom + 'px' : '';
        style.height = zoom ? HEIGHTS[cap] + 'px' : '';
        style.transform = zoom ? 'scale(' + zoom + ')' : '';
    }
    window.addEventListener('resize', fit);

    // Lo que ya se descargó, hasta un minuto, seguiría igual: se carga de nuevo en el mismo punto. El
    // reproductor demora un instante en saber su tamaño nuevo; si igual partió con el de antes, otra vez.
    var reloading = null;
    function reload(again) {
        clearTimeout(reloading);
        if (!ready || !asked || mode !== 'video') return;
        var t = times(), id = asked;
        if (!again) reloading = setTimeout(function () {
            if (id === asked && ready && cap && HEIGHTS[player.getPlaybackQuality()] > HEIGHTS[cap]) reload(true);
        }, 2500);
        clearInterval(placing);
        wantPause = false;
        pausedAt = 0;
        stalled = 0;
        cc.done = '';
        sought = Date.now();
        pulse = { at: Date.now(), pos: -1, tries: 0, started: false };
        player.loadVideoById({ videoId: asked, startSeconds: !t || !t.seekable ? undefined : t.head ? t.end : t.cur });
    }

    // ---------------------------------------------------------- subtítulos

    // El módulo de subtítulos de YouTube a veces se carga aparte. Avisa con onApiChange cuando está,
    // y también con cada video nuevo.
    // want: idioma elegido, o vacío. done: para qué video e idioma ya se pidieron. waiting: en qué video
    // se pidió el módulo; los que no traen subtítulos no responden, y con el siguiente se pide de nuevo.
    // ask: se quiere saber qué hay, aunque no se muestren.
    var cc = { want: '', done: '', waiting: '', ask: false };
    // Idiomas en que YouTube transcribe lo que se habla, de menos a más probable.
    var SPOKEN = ['th', 'he', 'iw', 'pl', 'uk', 'vi', 'id', 'tr', 'nl', 'ar', 'hi', 'ru', 'ko', 'ja', 'it', 'de', 'fr', 'pt', 'es', 'en'];

    function option(name) { return player.getOption('captions', name); }
    function track(wanted) { player.setOption('captions', 'track', wanted); }
    function sameLanguage(a, b) { return a.split('-')[0] === b.split('-')[0]; }
    /*
     * YouTube limita cuántas traducciones entrega: se pide lo justo, una vez por video.
     *
     * El reproductor dice qué subtítulos escribió alguien, pero de los automáticos solo se sabe si
     * ya estaban puestos. Ignora el idioma que no tiene: por eso, sin saberlo, se piden todos los
     * posibles traducidos y queda el que exista. Al final, el elegido sin traducir, por si está.
     *
     * fresh: el reproductor ya informó los subtítulos de este video. chosen: se acaba de elegir el
     * idioma; lo informado puede ser lo que había antes, aunque ya no se muestre.
     */
    function applyCaptions(fresh, chosen) {
        if (!ready || mode !== 'video') return;
        try {
            if ((player.getOptions() || []).indexOf('captions') < 0) {
                if ((cc.want || cc.ask) && (chosen || cc.waiting !== asked)) { cc.waiting = asked; player.loadModule('captions'); }
                return;
            }
            cc.waiting = '';
            var written = (option('tracklist') || []).map(function (t) { return t.languageCode; });
            var key = [currentId(), cc.want].concat(written).join();
            if (key === cc.done) return;
            cc.done = key;

            var now = (fresh && option('track')) || {}, shown = now.languageCode || '';
            if (!cc.want) { if (shown || !fresh || chosen) track({}); return; }
            // En vivo no se traducen: solo están en el idioma del canal.
            if (!recorded) {
                if (shown && !chosen) return;
                (shown ? [shown] : SPOKEN.concat(cc.want, written)).forEach(function (code) { track({ languageCode: code }); });
                return;
            }
            var near = written.filter(function (code) { return sameLanguage(code, cc.want); })[0];
            var into = option('translationLanguages') || [];
            // Una variante que YouTube no traduce, como pt-BR, se pide en su idioma.
            var to = into.filter(function (t) { return t.languageCode === cc.want; })[0] ||
                into.filter(function (t) { return sameLanguage(t.languageCode, cc.want); })[0] || { languageCode: cc.want };

            // De un video a otro YouTube conserva la elección: puede que ya esté puesta.
            var already = now.translationLanguage;
            if (!chosen && shown === cc.want && !already && (now.kind !== 'asr' || !near)) return;
            if (!chosen && !near && already && already.languageCode === to.languageCode) return;

            if (near) track({ languageCode: near });
            else {
                (written.length ? [written.indexOf('en') >= 0 ? 'en' : written[0]] : now.kind === 'asr' ? [shown] : SPOKEN).forEach(function (code) {
                    if (!sameLanguage(code, cc.want)) track({ languageCode: code, translationLanguage: to });
                });
            }
            if (near !== cc.want) track({ languageCode: cc.want });
        } catch (e) { }
    }
    // Lo que se sabe del video puesto: subtítulos escritos, el automático y a cuáles se traducen.
    function captionsInfo() {
        function plain(t) { return { code: t.languageCode, name: t.languageName || t.displayName || t.languageCode }; }
        try {
            var now = option('track') || {};
            return {
                written: (option('tracklist') || []).map(plain),
                auto: now.kind === 'asr' ? now.languageCode : '',
                others: (option('translationLanguages') || []).map(plain)
            };
        } catch (e) { return { written: [], auto: '', others: [] }; }
    }

    window.onYouTubeIframeAPIReady = function () {
        apiReady = true;
        if (pending) { var p = pending; pending = null; run(p); }
    };

    function loadApi() {
        var s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.onerror = function () { s.parentNode.removeChild(s); setTimeout(loadApi, 4000); };
        document.head.appendChild(s);
    }

    TL.player = {
        // known: por dónde iban los vivos que ya se vieron, como los entregó el evento edge.
        init: function (callbacks, known) {
            for (var k in callbacks) on[k] = callbacks[k];
            edges = known || {};
            loadApi();
            setInterval(watchdog, 2000);
        },
        // Se sabe a qué hora empezó (en segundos) un vivo que todavía no se ve: su video va unos 12
        // segundos detrás del reloj. Si la transmisión tuvo cortes va más atrás, y YouTube lo corrige.
        hint: function (videoId, began) { edges[videoId] = { end: Date.now() / 1000 - began - 12, at: Date.now() }; },
        knows: function (videoId) { return !!edges[videoId]; },
        load: function (videoId) { recorded = false; run({ video: videoId }); },
        // Un video grabado parte desde el segundo indicado.
        loadRecorded: function (videoId, start) { recorded = true; run({ video: videoId, start: start || 0 }); },
        loadChannel: function (channelId) { recorded = false; run({ channel: channelId }); },
        position: function () {
            try { return Math.floor(player.getCurrentTime()) || 0; } catch (e) { return 0; }
        },
        times: times,
        seek: function (seconds) {
            if (!ready) return;
            pausedAt = pausedAt && Date.now();
            seek(seconds);
        },
        // Si la transmisión no deja elegir el punto, más allá del final: YouTube lo ajusta al presente.
        toLive: function () {
            if (!ready) return;
            var s = progress();
            wantPause = false;
            seek(s.seekableEnd ? edge(s) + (movable(s) ? -lag : 60) : player.getDuration() + 60);
            player.playVideo();
        },
        // Al salir de la app la TV se queda con el decodificador: se suelta todo y al volver se arma de nuevo.
        release: function () {
            clearTimeout(kick);
            clearInterval(placing);
            asked = '';
            mode = '';
            ready = false;
            pending = null;
            if (player) { try { player.destroy(); } catch (e) { } player = null; }
            document.getElementById('stage').innerHTML = '';
        },
        setRate: function (rate) {
            try { if (player.getPlaybackRate() !== rate) player.setPlaybackRate(rate); } catch (e) { }
        },
        // Idioma en que se quieren los subtítulos, o vacío para no mostrarlos.
        setCaptions: function (code) {
            cc.want = code;
            cc.done = '';
            applyCaptions(true, true);
        },
        // Si el módulo no estaba, avisa con el evento captions cuando ya se puede preguntar.
        captionsInfo: function () {
            cc.ask = true;
            if (ready && mode === 'video' && (player.getOptions() || []).indexOf('captions') < 0) applyCaptions(false);
            return captionsInfo();
        },
        // level: 'large', 'hd720', 'hd1080'… o vacío para que decida YouTube.
        // Cuántos píxeles de la página ocupa uno del reproductor.
        zoom: function () { return zoomed() || 1; },
        setQuality: function (level) {
            level = HEIGHTS[level] ? level : '';
            if (level === cap) return;
            cap = level;
            fit();
            clearTimeout(reloading);
            reloading = setTimeout(reload, 150);
        },
        // now: la que se está viendo. levels: las que trae el video y se pueden pedir, de mayor a menor.
        quality: function () {
            var now = '', levels = [];
            try {
                now = player.getPlaybackQuality();
                levels = player.getAvailableQualityLevels();
            } catch (e) { }
            return { now: now === 'unknown' ? '' : now || '', levels: (levels || []).filter(function (q) { return HEIGHTS[q]; }) };
        },
        stop: function () { clearTimeout(kick); run({ stop: true }); },
        toggle: function () {
            if (!ready) return;
            if (player.getPlayerState() === 1) return TL.player.pause();
            wantPause = false;
            player.playVideo();
        },
        play: function () { if (ready && player.getPlayerState() !== 1) TL.player.toggle(); },
        pause: function () { if (ready) { wantPause = true; player.pauseVideo(); } },
        // Hay que llamarlo dentro de una pulsación de tecla.
        restoreSound: function () {
            if (!autoMuted || !ready) return;
            autoMuted = false;
            player.unMute();
            on.muted(false);
        }
    };
})();
