/*
 * Reproductor: un solo iframe de YouTube que se reutiliza. Cambiar de video dentro
 * del mismo reproductor es mucho más rápido que cargar uno nuevo en cada canal.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var LIVE_EDGE = 8;      // segundos de atraso con que un vivo se sigue considerando al día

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
    var on = { playing: noop, ended: noop, error: noop, muted: noop, paused: noop, captions: noop };

    function noop() { }

    function handlers() {
        return {
            onReady: function () {
                ready = true;
                if (pending) { var p = pending; pending = null; run(p); }
            },
            onStateChange: function (e) {
                if (e.data !== 2) pausedAt = 0;
                if (e.data === 1) { clearTimeout(kick); on.playing(currentId()); applyCaptions(false); }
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

    function rebuild(cmd) {
        ready = false;
        cc.done = '';
        cc.waiting = false;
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
        if (!apiReady) { pending = cmd; return; }
        if (cmd.stop) {
            if (!player) return rebuild({}); // queda listo para el primer video que se elija
            if (ready) player.stopVideo(); else pending = cmd;
            return;
        }
        if (cmd.channel || mode !== 'video' || !player) return rebuild(cmd);
        if (!ready) { pending = cmd; return; }

        player.loadVideoById({ videoId: cmd.video, startSeconds: cmd.start });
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
     * En un vivo, start y end son lo más atrás y lo más adelante que YouTube deja ir, y head
     * dice si se está viendo el presente.
     */
    function times() {
        if (!ready || (asked && currentId() !== asked)) return null;
        try {
            var data = player.getVideoData() || {};
            // progressState no está documentado; sin él queda la duración normal.
            var s = (player.playerInfo || {}).progressState;
            var start = 0, end = player.getDuration() || 0, cur = player.getCurrentTime() || 0;
            if (s && s.seekableEnd > s.seekableStart) { start = s.seekableStart; end = s.seekableEnd; }
            if (!end) return null;
            if (!recorded) {
                // En pausa YouTube deja de avisar que la transmisión avanza.
                if (pausedAt) end += (Date.now() - pausedAt) / 1000;
                if (cur > end) end = cur;
            }
            return {
                cur: Math.max(start, Math.min(cur, end)), start: start, end: end, live: !recorded,
                head: !recorded && end - cur < LIVE_EDGE,
                seekable: recorded || (data.allowLiveDvr !== false && end - start > 60)
            };
        } catch (e) { return null; }
    }

    // ---------------------------------------------------------- subtítulos

    // El módulo de subtítulos de YouTube a veces se carga aparte. Avisa con onApiChange cuando está,
    // y también con cada video nuevo.
    // want: idioma elegido, o vacío. done: para qué video e idioma ya se pidieron.
    // ask: se quiere saber qué hay, aunque no se muestren.
    var cc = { want: '', done: '', waiting: false, ask: false };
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
                if ((cc.want || cc.ask) && !cc.waiting) { cc.waiting = true; player.loadModule('captions'); }
                return;
            }
            cc.waiting = false;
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
        init: function (callbacks) {
            for (var k in callbacks) on[k] = callbacks[k];
            loadApi();
        },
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
            player.seekTo(seconds, true);
        },
        // Un poco más allá del final: YouTube lo ajusta al presente de la transmisión.
        toLive: function () {
            if (!ready) return;
            wantPause = false;
            player.seekTo((times() || { end: player.getDuration() }).end + 60, true);
            player.playVideo();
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
