/*
 * Temas que se eligen en Configuración. Para agregar uno: una línea aquí y sus
 * estilos en css/themes.css con la clase t-<id>.
 */
(function () {
    'use strict';
    var TL = window.TL;

    TL.THEMES = [
        { id: 'original', name: 'Original', about: 'Petróleo y menta' },
        { id: 'dia', name: 'Claro', about: 'Para ver con luz de día' }
    ];

    TL.themeIndex = function (id) {
        for (var i = 0; i < TL.THEMES.length; i++) if (TL.THEMES[i].id === id) return i;
        return 0;
    };

    TL.applyTheme = function (id) {
        var skins = document.querySelectorAll('.skin');
        var name = TL.THEMES[TL.themeIndex(id)].id;
        for (var i = 0; i < skins.length; i++) {
            skins[i].className = skins[i].className.replace(/ t-\S+/g, '') + ' t-' + name;
        }
    };

    TL.applyTheme(TL.store.theme());
})();
