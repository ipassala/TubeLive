/*
 * Listas temáticas que vienen con la app. Para cambiarlas basta editar este archivo.
 *
 *   n: nombre que se muestra
 *   c: ID del canal de YouTube (empieza con UC)
 *   m: opcional. Texto (regex) que debe tener el título, para canales con varias señales a la vez.
 *      Sin "m" se elige la transmisión con más espectadores.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    TL.PRESETS = [
        {
            id: 'chile', name: 'Chile', channels: [
                { n: 'TVN', c: 'UCaVaCaiG6qRzDiJDuEGKOhQ' },
                { n: 'Mega', c: 'UCEpId-jtRABuZyX6D2z6FZQ' },
                { n: 'Chilevisión', c: 'UC8EdTmyUaFIfZvVttJ9lgIA' },
                { n: 'T13', c: 'UCsRnhjcUCR78Q3Ud6OXCTNg' },
                { n: '24 Horas', c: 'UCTXNz3gjAypWp3EhlIATEJQ' },
                { n: 'CHV Noticias', c: 'UCRsUoZYC1ULUspipMRnMhwg' },
                { n: 'Meganoticias', c: 'UCkccyEbqhhM3uKOI6Shm-4Q' },
                { n: 'Bío Bío', c: 'UCuvM3c8rmdApmk-g22shZ7w' },
                { n: 'Tele13 Radio', c: 'UCQcmb3lvx7hZCoOXvcCvgBg' },
                { n: 'Cooperativa', c: 'UC13uZwIWmnmBJQuiTJWbVhQ' },
                { n: 'MegaTiempo', c: 'UCMlbrjJMsxg5KRSLVN-hbeg' },
                { n: '31 Minutos', c: 'UCJwtKyJIfr31zI077EnQTXg', m: '31 ?minutos' },
                { n: 'Gran Hermano', c: 'UCrX6emNPo0_2jy1vNje3rxg' }
            ]
        },
        {
            id: 'chile-camaras', name: 'Cámaras de Chile', channels: [
                { n: 'Providencia', c: 'UCDMqTaUZsY3ElB4xWpO8tFA', m: 'Tobalaba' },
                { n: 'Costanera Center', c: 'UCDMqTaUZsY3ElB4xWpO8tFA', m: 'Costanera' },
                { n: 'Valparaíso', c: 'UCXaQjESu5cdF1CGH1aAA52Q', m: 'Valpara' },
                { n: 'Viña del Mar', c: 'UCMfVFofrKT5qV71nG-sDBRg', m: 'Viña' },
                { n: 'Viña y Valparaíso', c: 'UCTYGzZ1OhdaDtNWfo4ItuuQ' },
                { n: 'Concepción', c: 'UCJizf5PzUJ88hro1m-cUcSA' },
                { n: 'San Pedro de la Paz', c: 'UCjyz6FAZHJdKPfKzHBvTu0Q' },
                { n: 'Faro de La Serena', c: 'UCQJzBVoVLCLe1G7tIxXDc6w' },
                { n: 'Valle Nevado', c: 'UCeugwuttf3KGSyVuax_AzNw' },
                { n: 'La Parva', c: 'UCyDdSnWY0TWGyv7Qiol_WsQ' },
                { n: 'Monitor sísmico', c: 'UCzXbfbZ3HHSnYKS-roQByPA' }
            ]
        },
        {
            id: 'noticias', name: 'Noticias en español', channels: [
                { n: 'CNN en Español', c: 'UC_lEiu6917IJz03TnntWUaQ' },
                { n: 'DW Español', c: 'UCT4Jg8h03dD0iN3Pb5L0PMA' },
                { n: 'France 24', c: 'UCUdOoVWuWmgo1wByzcsyKDQ' },
                { n: 'RTVE 24h', c: 'UC7QZIf0dta-XPXsp9Hv4dTw', m: '24 ?H' },
                { n: 'euronews', c: 'UCyoGb3SMlTlB8CLGVH4c8Rw' },
                { n: 'Telemundo', c: 'UCRwA1NUcUnwsly35ikGhp0A' },
                { n: 'NTN24', c: 'UCEJs1fTF3KszRJGxJY14VrA' },
                { n: 'N+ Foro', c: 'UCUsm-fannqOY02PNN67C0KA' },
                { n: 'Milenio', c: 'UCFxHplbcoJK9m70c4VyTIxg', m: 'Milenio Noticias' },
                { n: 'Caracol', c: 'UC2Xq2PK-got3Rtz9ZJ32hLQ' },
                { n: 'TN', c: 'UCj6PcyLvpnIRT_2W_mwa9Aw' },
                { n: 'C5N', c: 'UCFgk2Q2mVO1BklRQhSv6p0w' },
                { n: 'LN+', c: 'UCba3hpU7EFBSk817y9qZkiA', m: 'LN\\+' }
            ]
        },
        {
            id: 'world-news', name: 'Noticias en inglés', channels: [
                { n: 'Al Jazeera', c: 'UCNye-wNBqNL5ZzHSJj3l8Bg' },
                { n: 'Sky News', c: 'UCoMdktPbSTixAyNGwb-UYkQ' },
                { n: 'DW News', c: 'UCknLrEdhRCp1aegoMqRaCZg' },
                { n: 'France 24', c: 'UCQfwfsi5VrQ8yKZ-UWmAEFg' },
                { n: 'euronews', c: 'UCSrZ3UV4jOidv8ppoVuvW9Q' },
                { n: 'NBC News NOW', c: 'UCeY0bbntWzzVIaj2z3QigXg', m: 'NBC News NOW' },
                { n: 'ABC News', c: 'UCBi2mrWuNuyYy4gbM6fU18Q' },
                { n: 'CNN Headlines', c: 'UCupvZG-5ko_eiXAupbDfxWw' },
                { n: 'LiveNOW from FOX', c: 'UCJg9wBPyKMNA5sRDnvzmkdg' },
                { n: 'Bloomberg', c: 'UCIALMKvObZNtJ6AmdCLP7Lg' },
                { n: 'NHK World', c: 'UCSPEjw8F2nQDtmUKPFNF7_A' },
                { n: 'TRT World', c: 'UC7fWeaHhqgM4Ry-RMpM2YYw' }
            ]
        },
        {
            id: 'musica', name: 'Música 24/7', channels: [
                { n: 'Lofi Girl', c: 'UCSJ4gkVC6NrvII8umztf0Ow', m: 'lofi hip ?hop' },
                { n: 'Lofi Girl Synthwave', c: 'UCSJ4gkVC6NrvII8umztf0Ow', m: 'synthwave' },
                { n: 'Chillhop', c: 'UCOxqgCwgOqC2lMqC5PYz_Dg' },
                { n: 'Rock clásico', c: 'UCx3H_0xNy6vB_RUtG-_7Hhw', m: 'Rock Classics' },
                { n: 'Rock 90s', c: 'UCx3H_0xNy6vB_RUtG-_7Hhw', m: 'Rock 90' },
                { n: 'Rock 2000s', c: 'UCx3H_0xNy6vB_RUtG-_7Hhw', m: 'Rock 2000' },
                { n: 'Hits 70s y 80s', c: 'UCdi-sBYfs6v76OPfeiiec8w', m: '70s 80s' },
                { n: 'Cafe Jazz', c: 'UCJhjE7wbdYAae1G25m0tHAA', m: 'jazz' },
                { n: 'Jazz noir', c: 'UCw-beZQ5Q0eByuueJFjlziA' },
                { n: 'Clásica junto al fuego', c: 'UCFd5q5UWWV0RpSpPkTFOtRg' },
                { n: 'Nightride FM', c: 'UCJ80_CMnIOrKtMyFbIFIQ7A' }
            ]
        },
        {
            id: 'naturaleza', name: 'Naturaleza y espacio', channels: [
                { n: 'Estación Espacial', c: 'UCLA_DiR1FfKNvjuUpBHmylQ', m: 'Space Station|Estación Espacial' },
                { n: 'La Tierra en 4K', c: 'UCkvW_7kp9LJrztmgA4q4bJQ' },
                { n: 'Starbase', c: 'UCSUu1lih2RifWkKtDOJdsBA', m: 'Starbase' },
                { n: 'Desierto de Namibia', c: 'UC9X6gGKDv2yhMoofoeS7-Gg' },
                { n: 'Safari Africam', c: 'UCuoNAKa3P0QR1Lw9QdpmoVg' },
                { n: 'Arrecife tropical', c: 'UC-2KSeUU5SMCX6XLRD-AEvw', m: 'Reef|Arrecife' },
                { n: 'Aurora boreal', c: 'UCUtGnX65osNPQ98Y3-SSgpg', m: 'Aurora' },
                { n: 'Acuario de Monterey', c: 'UCnM5iMGiKsZg-iOlIO2ZkdQ' },
                { n: 'Nutrias marinas', c: 'UCbzl-qtfTKY9QNgtnqmuyBw' },
                { n: 'Aves de Cornell', c: 'UCZXZQxS3d6NpR-eH_gdDwYA' }
            ]
        },
        {
            id: 'mundo', name: 'Ciudades y trenes', channels: [
                { n: 'Times Square', c: 'UC6qrG3W8SMK0jior2olka3g', m: 'Times Square' },
                { n: 'Cruce de Shibuya', c: 'UCoQBJMzcwmXrRSHBFAlTsIw', m: 'Shibuya' },
                { n: 'Bahía de Tokio', c: 'UCaaSp7JYkACHR-Sr-p3OHeQ' },
                { n: 'Venecia', c: 'UCMpn1qLudF-zb4M4bqxLIbw', m: 'Venice|Venecia' },
                { n: 'Venice Beach', c: 'UCegzBUd6-PYoO_v7gjJgufg', m: 'Venice Beach' },
                { n: 'earthTV', c: 'UCRuyAVeVd7oUwh0LWmxxBBQ' },
                { n: 'Trenes de Noruega', c: 'UCj-Xm8j6WBgKY8OG7s9r2vQ' },
                { n: 'Estación de Praga', c: 'UC3ewP9SczRIGGpDXDQvpPyQ', m: 'Prague|Praga' }
            ]
        }
    ];
})();
