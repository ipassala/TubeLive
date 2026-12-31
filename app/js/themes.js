/*
 * Temas que se eligen en Configuración. Para agregar uno: una línea aquí y sus
 * estilos en css/themes.css con la clase t-<id>.
 */
(function () {
    'use strict';
    var TL = window.TL;

    TL.THEMES = [
        { id: 'original', name: 'Original', about: 'Petróleo y menta' },
        { id: 'cine', name: 'Cine', about: 'Terciopelo y ampolletas' },
        { id: 'neon', name: 'Neón', about: 'Letrero encendido' },
        { id: 'dia', name: 'Día', about: 'Claro, para ver con sol' },
        { id: 'teletexto', name: 'Teletexto', about: 'Como en los 80' },
        { id: 'cordillera', name: 'Cordillera', about: 'Los Andes al atardecer' }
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
