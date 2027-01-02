/*
 * Íconos de los botones y de los menús, dibujados sobre 24 × 24 con el color del texto.
 * La clase "f" marca lo que va relleno; lo demás es solo trazo.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var SHAPES = {
        menu: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
        pause: '<path class="f" d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>',
        play: '<path class="f" d="M7.5 4.5l12 7.5-12 7.5z"/>',
        live: '<circle class="f" cx="12" cy="12" r="2.3"/><path d="M8.3 8.3a5.2 5.2 0 0 0 0 7.4M15.7 8.3a5.2 5.2 0 0 1 0 7.4M5.3 5.3a9.5 9.5 0 0 0 0 13.4M18.7 5.3a9.5 9.5 0 0 1 0 13.4"/>',
        tolive: '<path class="f" d="M3.5 5.5l7.5 6.5-7.5 6.5zM11 5.5l7.5 6.5-7.5 6.5z"/><path d="M20.5 5.5v13"/>',
        restart: '<path d="M4 4.5v5.5h5.5M4.6 10a8 8 0 1 1-.5 4"/>',
        next: '<path class="f" d="M5.5 5l10.5 7-10.5 7z"/><path d="M19 5v14"/>',
        captions: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6.5 11.5h4M13.5 11.5h4M6.5 15h7.5M17 15h.5"/>',
        captionsOn: '<rect class="f" x="1.5" y="4" width="21" height="16" rx="3"/><path class="hole" d="M6.5 11.5h4M13.5 11.5h4M6.5 15.5h7.5M17 15.5h.5"/>',
        quality: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6.5 9v6M10.5 9v6M6.5 12h4M14 9v6h1.2a3 3 0 0 0 0-6z"/>',
        screenOff: '<path d="M8 4.5h11a2.5 2.5 0 0 1 2.5 2.5v8c0 .6-.2 1.1-.5 1.5M17 17.5H5A2.5 2.5 0 0 1 2.5 15V7c0-1 .6-1.9 1.5-2.3M8.5 21h7M3 3l18 18"/>',
        move: '<path d="M12 3.5v17M7.5 8L12 3.5 16.5 8M7.5 16l4.5 4.5 4.5-4.5"/>',
        eye: '<path d="M2.5 12c2.3-4.3 5.6-6.5 9.5-6.5s7.2 2.2 9.5 6.5c-2.3 4.3-5.6 6.5-9.5 6.5S4.8 16.3 2.5 12z"/><circle class="f" cx="12" cy="12" r="2.8"/>',
        eyeOff: '<path d="M9.5 5.8A9.6 9.6 0 0 1 12 5.5c3.9 0 7.2 2.2 9.5 6.5a15.5 15.5 0 0 1-2.8 3.7M6 7.7A15 15 0 0 0 2.5 12c2.3 4.3 5.6 6.5 9.5 6.5a9.8 9.8 0 0 0 4.5-1.1M4 3.5l16 17"/>',
        search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4l5.6 5.6"/>',
        compass: '<circle cx="12" cy="12" r="9"/><path class="f" d="M16.5 7.5l-2.6 6.4-6.4 2.6 2.6-6.4z"/>',
        music: '<path d="M9 17.5V5.5l11-2.3v12"/><circle class="f" cx="6.3" cy="17.7" r="3"/><circle class="f" cx="17.3" cy="15.4" r="3"/>',
        ai: '<path class="f" d="M10 4.5l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5L2.5 12 8 10z"/><path d="M18.5 2.5v5M16 5h5M19 17v4M17 19h4"/>',
        aiOff: '<path d="M8.6 8.3L10 4.5l2 5.5 5.5 2-3.8 1.4M11.4 15.7L10 19.5 8 14l-5.5-2L8 10M18.5 2.5v5M16 5h5M3 3l18 18"/>',
        down: '<path d="M6 9l6 6.5L18 9"/>',
        lists: '<path d="M3.5 6h15M3.5 12h8.5M3.5 18h6"/><path class="f" d="M14 11.5l7.5 4.7-7.5 4.7z"/>',
        gear: '<path d="M18.9 10.2L21.6 10.4L21.6 13.6L18.9 13.8L18.1 15.6L19.9 17.6L17.6 19.9L15.6 18.1L13.8 18.9L13.6 21.6L10.4 21.6L10.2 18.9L8.4 18.1L6.4 19.9L4.1 17.6L5.9 15.6L5.1 13.8L2.4 13.6L2.4 10.4L5.1 10.2L5.9 8.4L4.1 6.4L6.4 4.1L8.4 5.9L10.2 5.1L10.4 2.4L13.6 2.4L13.8 5.1L15.6 5.9L17.6 4.1L19.9 6.4L18.1 8.4z"/><circle cx="12" cy="12" r="3"/>',
        look: '<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2.2-1.1 1.7-2.5-.5-1.5.3-2.7 1.9-2.7h2.2A3.2 3.2 0 0 0 21 12.5C20.8 7 16.9 3 12 3z"/><path d="M8 8.5h.01M12.5 7h.01M16.5 9.5h.01M7 13h.01"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.5 2.2"/>',
        help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.8M12 17h.01"/>',
        exit: '<path d="M14.5 4.5h-9v15h9M10 12h11M17.5 8.5L21 12l-3.5 3.5"/>',
        toTopic: '<path d="M3.5 6h14M3.5 11.5h14M3.5 17h7M17.5 14v7.5M13.7 17.8h7.6"/>',
        add: '<path d="M12 4.5v15M4.5 12h15"/>',
        idea: '<path d="M9 17.5h6M10 20.5h4M8.8 14.5C7 13.3 6 11.5 6 9.5a6 6 0 0 1 12 0c0 2-1 3.8-2.8 5z"/>',
        pencil: '<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5"/>',
        trash: '<path d="M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6"/>',
        speed: '<path d="M5.3 18.5a9 9 0 1 1 13.4 0M12 13.5l4-4.5"/><circle class="f" cx="12" cy="13.5" r="1.6"/>',
        heart: '<path d="M12 20C6.5 16.3 3 13.2 3 9.3A4.7 4.7 0 0 1 12 7.3a4.7 4.7 0 0 1 9 2C21 13.2 17.5 16.3 12 20z"/>',
        heartOn: '<path class="f" d="M12 21C6 17 2 13.7 2 9.3a5.7 5.7 0 0 1 10-3.6 5.7 5.7 0 0 1 10 3.6C22 13.7 18 17 12 21z"/>'
    };

    TL.icon = function (name) {
        return '<svg viewBox="0 0 24 24">' + (SHAPES[name] || '') + '</svg>';
    };
})();
