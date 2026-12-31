/*
 * Íconos de los botones de la barra, dibujados sobre 24 × 24 con el color del texto.
 * La clase "f" marca lo que va relleno; lo demás es solo trazo.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    var SHAPES = {
        menu: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
        pause: '<path class="f" d="M6.500 5h4v14h-4zM13.500 5h4v14h-4z"/>',
        play: '<path class="f" d="M7.500 4.500l12 7.500-12 7.500z"/>',
        live: '<circle class="f" cx="12" cy="12" r="2.300"/><path d="M8.300 8.300a5.200 5.200 0 0 0 0 7.400M15.700 8.300a5.200 5.200 0 0 1 0 7.400M5.300 5.300a9.500 9.500 0 0 0 0 13.400M18.700 5.300a9.500 9.500 0 0 1 0 13.400"/>',
        tolive: '<path class="f" d="M3.500 5.500l7.500 6.500-7.500 6.500zM11 5.500l7.500 6.500-7.500 6.500z"/><path d="M20.500 5.500v13"/>',
        restart: '<path d="M4 4.500v5.500h5.500M4.600 10a8 8 0 1 1-.500 4"/>',
        next: '<path class="f" d="M5.500 5l10.500 7-10.500 7z"/><path d="M19 5v14"/>',
        captions: '<rect x="2.500" y="5" width="19" height="14" rx="2.500"/><path d="M6.500 11.500h4M13.500 11.500h4M6.500 15h7.500M17 15h.500"/>',
        captionsOn: '<rect class="f" x="1.500" y="4" width="21" height="16" rx="3"/><path class="hole" d="M6.500 11.500h4M13.500 11.500h4M6.500 15.500h7.500M17 15.500h.500"/>',
        speed: '<path d="M5.300 18.500a9 9 0 1 1 13.400 0M12 13.500l4-4.500"/><circle class="f" cx="12" cy="13.500" r="1.600"/>',
        heart: '<path d="M12 20C6.500 16.300 3 13.200 3 9.300A4.700 4.700 0 0 1 12 7.300a4.700 4.700 0 0 1 9 2C21 13.200 17.500 16.300 12 20z"/>',
        heartOn: '<path class="f" d="M12 21C6 17 2 13.700 2 9.300a5.700 5.700 0 0 1 10-3.600 5.700 5.700 0 0 1 10 3.600C22 13.700 18 17 12 21z"/>'
    };

    TL.icon = function (name) {
        return '<svg viewBox="0 0 24 24">' + (SHAPES[name] || '') + '</svg>';
    };
})();
