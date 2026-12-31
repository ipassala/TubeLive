/*
 * Reproductor: un solo iframe de YouTube que se reutiliza. Cambiar de video dentro
 * del mismo reproductor es mucho más rápido que cargar uno nuevo en cada canal.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var player = null;
    var ready = false;      // el reproductor acepta órdenes
    var apiReady = false;   // terminó de cargar la IFrame API
    var mode = '';          // 'video' o 'channel'
    var pending = null;     // última orden recibida antes de estar listo
    var recorded = false;   // lo que se ve es un video grabado, no una transmisión
    var autoMuted = false;
    var wantPause = false;  // la pausa la pidió el usuario
    var kick = null;
    var on = { playing: noop, ended: noop, error: noop, muted: noop, paused: noop };

    function noop() { }

    function handlers() {
        return {
            onReady: function () {
                ready = true;
                if (pending) { var p = pending; pending = null; run(p); }
            },
            onStateChange: function (e) {
                if (e.data === 1) { clearTimeout(kick); on.playing(currentId()); }
                else if (e.data === 0) on.ended();
                else if (e.data === 2) {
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
        mode = cmd.channel ? 'channel' : 'video';
        if (player) { try { player.destroy(); } catch (e) { } player = null; }

        var stage = document.getElementById('stage');
        stage.innerHTML = '<div id="yt"></div>';
        var vars = {
            autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1,
            iv_load_policy: 3, hl: 'es', origin: location.origin
        };
        if (cmd.start) vars.start = cmd.start;
        if (cmd.channel) {
            // Plan B cuando el servicio local no responde: YouTube elige la señal del canal.
            var query = Object.keys(vars).map(function (k) { return k + '=' + encodeURIComponent(vars[k]); }).join('&');
            stage.innerHTML = '<iframe id="yt" allow="autoplay; encrypted-media" src="https://www.youtube.com/embed/live_stream?channel=' +
                encodeURIComponent(cmd.channel) + '&enablejsapi=1&' + query + '"></iframe>';
            player = new YT.Player('yt', { events: handlers() });
        } else {
            player = new YT.Player('yt', { width: '100%', height: '100%', videoId: cmd.video, playerVars: vars, events: handlers() });
        }
    }

    function run(cmd) {
        wantPause = false;
        if (!apiReady) { pending = cmd; return; }
        if (cmd.stop) {
            if (ready) player.stopVideo(); else pending = player ? cmd : null;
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
        // Un video grabado parte desde el segundo indicado y al reanudarlo sigue donde quedó.
        loadRecorded: function (videoId, start) { recorded = true; run({ video: videoId, start: start || 0 }); },
        loadChannel: function (channelId) { recorded = false; run({ channel: channelId }); },
        position: function () {
            try { return Math.floor(player.getCurrentTime()) || 0; } catch (e) { return 0; }
        },
        stop: function () { clearTimeout(kick); run({ stop: true }); },
        toggle: function () {
            if (!ready) return;
            if (player.getPlayerState() === 1) return TL.player.pause();
            wantPause = false;
            // Al reanudar un live, volver al presente y no a donde quedó la pausa.
            if (!recorded) try { player.seekTo(player.getDuration(), true); } catch (e) { }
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
