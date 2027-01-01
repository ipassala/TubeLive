/*
 * Aspectos que se eligen en Configuración. Para agregar uno: una línea aquí y sus estilos en
 * css/themes.css con la clase t-<id>. Con base, parte de los estilos de otro y cambia solo lo suyo.
 */
(function () {
    'use strict';
    var TL = window.TL;

    TL.THEMES = [
        { id: 'original', name: 'Original', about: 'Petróleo y menta', dark: true },
        { id: 'dia', name: 'Claro', about: 'Para ver con luz de día' },
        { id: 'cristal', name: 'Claro translúcido', about: 'El claro, con la barra semitransparente', base: 'dia' }
    ];

    TL.themeIndex = function (id) {
        for (var i = 0; i < TL.THEMES.length; i++) if (TL.THEMES[i].id === id) return i;
        return 0;
    };
    TL.themeClass = function (theme) { return (theme.base ? 't-' + theme.base + ' ' : '') + 't-' + theme.id; };

    // El que corresponde ahora: el elegido o, si cambia solo, el de esta hora.
    TL.themeNow = function () {
        var auto = TL.store.auto(), hour = new Date().getHours();
        return !auto.on ? TL.store.theme() : hour >= auto.day && hour < auto.night ? auto.light : auto.dark;
    };

    var worn = '';
    TL.applyTheme = function (id) {
        var skins = document.querySelectorAll('.skin');
        var name = TL.themeClass(TL.THEMES[TL.themeIndex(id)]);
        if (name === worn) return;
        worn = name;
        for (var i = 0; i < skins.length; i++) {
            skins[i].className = skins[i].className.replace(/ t-\S+/g, '') + ' ' + name;
        }
    };

    TL.applyTheme(TL.themeNow());
})();
