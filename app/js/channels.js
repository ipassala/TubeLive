/*
 * Listas temáticas que vienen con la app. Para cambiarlas basta editar este archivo.
 *
 *   n: nombre que se muestra
 *   c: ID del canal de YouTube (empieza con UC)
 *   m: opcional. Texto (regex) que debe tener el título, para canales con varias señales a la vez.
 *      Sin "m" se elige la transmisión con más espectadores.
 *   r: opcional. Si el canal no está en vivo, poner sus últimos videos de al menos r minutos.
 *      Sin "r", un canal que no está transmitiendo se salta al hacer zapping.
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
            id: 'chile-radios', name: 'Radios de Chile', channels: [
                { n: 'ADN', c: 'UCczkrFICr0xEgDsk51zZojA' },
                { n: 'Cooperativa', c: 'UC13uZwIWmnmBJQuiTJWbVhQ' },
                { n: 'Tele13 Radio', c: 'UCQcmb3lvx7hZCoOXvcCvgBg' },
                { n: 'Agricultura', c: 'UCBkkqRIsRTbio4W7MwAZiEw' },
                { n: 'Infinita', c: 'UCqRSHnlmSRcHEnr0TjmmKow' },
                { n: 'Duna', c: 'UC2dUjKdv0sezxuflNK4w8Pg' },
                { n: 'Pauta', c: 'UCiy1wN5P8nYj_oJK1vdZTRw' },
                { n: 'Futuro', c: 'UC4ZQZFCySssx8rM21sZ5z4A' },
                { n: 'Concierto', c: 'UCnN6wrS3nloRl0xB6Qglb0g' },
                { n: 'Sonar', c: 'UC2WhQ76luTakpRSDWFTJ0YA' },
                { n: 'Corazón', c: 'UCi85Z68fSImgVgtuBt3QJ0w' },
                { n: 'Pudahuel', c: 'UCoWsL-wFoohh78hRo_eZARA' },
                { n: 'FM Dos', c: 'UCM0-eJHWqLUxBrI3KMcL4VA' },
                { n: 'Carolina', c: 'UCmleXhXwXkhuL17RkSGAMXg' },
                { n: 'Los 40', c: 'UCdrMBPlRp8mzz1YWO1revxA' },
                { n: 'RadioActiva', c: 'UCvNfoG_LaHXsX67L6Y7OqyQ' },
                { n: 'Imagina', c: 'UCNGkgu_jclc0Wak1vXMnYgw' },
                { n: 'El Conquistador', c: 'UCiBkbU6jMFk1wRsgpCt_Rdw' },
                { n: 'Universidad de Chile', c: 'UCLFjv-Saz8b2_01asg9IQ-w' },
                { n: 'Nuevo Mundo', c: 'UCv_g7sIeN1wplHYWZHWvBZw' },
                { n: 'Polar', c: 'UC-WLKC5CiAlTKCYJNsI3GMg' },
                { n: 'Radio María', c: 'UClMwb2kCYemWyDIZ2dYttKA' }
            ]
        },
        {
            id: 'chile-streaming', name: 'Streaming de Chile', channels: [
                { n: 'Once', c: 'UCtAgHOoYy1VO7dOOG-9UeBg', r: 30 },
                { n: 'El Sentido del Humor', c: 'UCcu_KeE8jAsExQ1hbSKW6Ww', r: 30 },
                { n: 'Somos Fabuloso', c: 'UCaQh8FH5ET2bZQ7rBTdFmUw', r: 30 },
                { n: 'Turno', c: 'UCoMBIlBDtaxuqUfTLzV6PDQ', r: 30 },
                { n: 'Sin Filtros', c: 'UC-nTFv8vp1k9vFqCPqGmv1Q', r: 30 },
                { n: 'Yuly', c: 'UCCOy8XWnsWBj2kmrulT6YnA', r: 30 },
                { n: 'Porcel TV', c: 'UCMuirEHovhLHe0Z8d92xTWQ', r: 30 },
                { n: 'Dantesco Media', c: 'UCw8OGD8evLqVpV6xeKz7DWw', r: 30 },
                { n: 'Tevex', c: 'UC_ikcfLiZgPmw5P8Zre8YWg' },
                { n: 'CNN Chile', c: 'UCpOAcjJNAp0Y0fhznRrXIJQ' },
                { n: 'La Tercera', c: 'UCEQ_IiWGNvyvwSF3Sd-aQFA' },
                { n: 'El Mostrador', c: 'UCAOZvFm0xSBcom35r6-mcEA' },
                { n: 'El Desconcierto', c: 'UCLJP7x6rgYFJMuP59B9LK1A' },
                { n: 'Diario Financiero', c: 'UClsjSNCR-0KAFw0v5uVMCHQ' },
                { n: 'UChileTV', c: 'UCL1W3e0pxL1vuO0LokW6erA' },
                { n: 'Vía X', c: 'UCdxumXNz0uUt_h9POWtR8pQ' },
                { n: 'Zona Latina', c: 'UC1mxPedvfMZCw48brknNg3g' },
                { n: 'TV+', c: 'UCZnboDa_k5jxFCGp6jVhpUQ' }
            ]
        },
        {
            id: 'chile-podcasts', name: 'Podcasts de Chile', channels: [
                { n: 'Tomás Va a Morir', c: 'UChGSXxcUvXES8Q7Le93a8oQ', r: 20 },
                { n: 'Vamo a Calmarno', c: 'UCZkQafWjqvkpFUgkU1CAUsQ', r: 20 },
                { n: 'Lo Que Importa', c: 'UChWYrrNbOat3LC_hcoGqefQ', r: 20 },
                { n: 'Emisor Podcasting', c: 'UCmBtYC3tY2BMCdmoy8IH1LQ', r: 20 },
                { n: 'Podium Podcast', c: 'UCVpssE3Xsat6YIig1rD-ywQ', r: 20 },
                { n: 'De Mal en Peor', c: 'UCJyL1CE7uG30TAgSWHPUWmg', r: 20 },
                { n: 'Hasta que el Podcast nos Separe', c: 'UCGc0m8chq_blZAFO9_HJ2gA', r: 20 },
                { n: '2 Completos y 1 Wantán', c: 'UCrZcJTgq7lHwNWxLKZlJtrA', r: 20 },
                { n: 'Free Solo', c: 'UCmBIkirviRhv8pMy8m-tR4w', r: 20 },
                { n: 'Pioneros de la República', c: 'UCwJKdHErPjexuQdJvWj9uzw', r: 20 },
                { n: 'La Cosa Nostra', c: 'UCv_vFvFjEXgBcvw1QGsjBzA', r: 20 },
                { n: 'Nicole Podcast', c: 'UC2FVjIdvd3kT-H_ZYgW6idg', r: 20 },
                { n: 'Un Amigo Me Contó', c: 'UCHWsJVomgV9FKLVIvmXBYeQ', r: 20 },
                { n: 'Somos Rentable', c: 'UCfLXn7TBKxVajtY2dInmGkQ', r: 20 },
                { n: 'Nico Luengos', c: 'UC2UsNVJMSb9FUuZoRYIrzEQ', r: 20 },
                { n: 'Arturo Vidal', c: 'UCXzyR2pGwwxnnCKcCkRVLUA', r: 20 },
                { n: 'Cómo te lo Explico', c: 'UCPIRMaZ1U_5s0UeXQWfSP0g', r: 20 },
                { n: 'Chile Podcast', c: 'UCHNGefBZUsgZXGmI16iVoxg', r: 20 }
            ]
        },
        {
            id: 'chile-regiones', name: 'Regiones y Congreso', channels: [
                { n: 'TV Senado', c: 'UC4GJ43VNn4AYfiYa0RBCHQg' },
                { n: 'Cámara de Diputados', c: 'UCYd5k2TyOyOmUJNx0SH17KA' },
                { n: 'RTC Iquique', c: 'UCZR0fmth8k33hgZ0qaNcdMw' },
                { n: 'Antofagasta TV', c: 'UCPPF9v9ISzU_wp8ao2SBfpg' },
                { n: 'Canal 2 San Antonio', c: 'UC5fAKnDU5IVlR854N2jBzaw' },
                { n: 'UCV TV', c: 'UCn7_t2xpkPIqOCaOwhPnDIA' },
                { n: 'Canal 9 Bío Bío', c: 'UCUyXwD-J--EZlv90KHyqOUg' },
                { n: 'TVU Concepción', c: 'UCaPrA09BrT5m_ggp-qXc4nA' },
                { n: 'ITV Patagonia', c: 'UCrzab0S4lNqFjmv4fQArnTA' },
                { n: 'umagtv', c: 'UCOLiwIksoxzYz4hGB_kCNyg' }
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
            id: 'peliculas', name: 'Películas y TV', channels: [
                { n: 'Adrenalina Pura', c: 'UCzmWjMOI7_ycJ3JFAXSrM7A' },
                { n: 'Runtime', c: 'UC9siLvJBvmESA3zNS9Jnxbw' },
                { n: 'Movie Central en español', c: 'UCQJZ7iNyu1wBhwmkfB9lS5g', r: 60 },
                { n: 'Cindie', c: 'UCIk43JAOwpgW5c33-QS82nw', r: 60 },
                { n: 'Romance Channel', c: 'UCcLzwVXQXSFlWYzhnYTaWqw', r: 60 },
                { n: 'Suspenso Channel', c: 'UCkw_YisZMwl8OZ8ADL1ZazA', r: 60 },
                { n: 'Warner Bros.', c: 'UCgKkNPU2Ib7_TcyAl8M2S-w' },
                { n: 'Caso Cerrado', c: 'UCGbofRROopWrumVob5w61OA' },
                { n: 'FilmRise (inglés)', c: 'UC8IHAQMuiJdY6ALuhG7iU8Q', r: 60 }
            ]
        },
        {
            id: 'documentales', name: 'Documentales', channels: [
                { n: 'Nat Geo: Reino Salvaje', c: 'UCKVtMu6QLSEA528Li51ndPQ', m: 'Salvaje|Animal' },
                { n: 'Nat Geo: Investigación', c: 'UCKVtMu6QLSEA528Li51ndPQ', m: 'Investigaci' },
                { n: 'DW Documental', c: 'UCQ1GpKa15ulyoQuxz7H4rng', r: 20 },
                { n: 'Free Documentary Español', c: 'UCvGAXaf8b6NDwCWIAltRFww', r: 20 },
                { n: 'History Latinoamérica', c: 'UCVvwbez-BNlWvbxtpOx0MGQ', r: 20 },
                { n: 'Crimen e Investigación', c: 'UCU9X20mRkgGlnS6orKsX6eg' },
                { n: 'Investigación Discovery', c: 'UCWOHkX8eiahk92U4vtbWUTw' },
                { n: 'WatchMojo Español', c: 'UClgevvAYKcfuthTWppKT0IQ' },
                { n: 'Science Channel (inglés)', c: 'UCvJiYiBUbw4tmpRSZT2r1Hw' },
                { n: 'Nat Geo Animals (inglés)', c: 'UCDPk9MG2RexnOMGTD-YnSnA' },
                { n: 'Timeline (inglés)', c: 'UC88lvyJe7aHZmcvzvubDFRg', r: 40 },
                { n: 'Free Documentary (inglés)', c: 'UCijcd0GR0fkxCAZwkiuWqtQ', r: 40 },
                { n: 'Segunda Guerra (inglés)', c: 'UCTTqBgYdkmFogITlPDM0M4A' }
            ]
        },
        {
            id: 'dibujos', name: 'Dibujos animados', channels: [
                { n: '31 Minutos', c: 'UCJwtKyJIfr31zI077EnQTXg', m: '31 ?minutos' },
                { n: 'Bluey', c: 'UCYvpkMpzo1S_rmcj2Axmbig' },
                { n: 'WB Kids', c: 'UCtW5GPO_DZon6zVAuinvwxA' },
                { n: 'Masha y el Oso', c: 'UCuSo4gcgxJRf4Bzu43wwVyg' },
                { n: 'PAW Patrol', c: 'UCJNBZaQWMIHACqvHT_k2cWw' },
                { n: 'Pocoyó', c: 'UCnB5W_ZJgiDFnklejRGADxw' },
                { n: 'Plim Plim', c: 'UCYQo8CdhXD22qfwUBUw591Q' },
                { n: '44 Gatos', c: 'UCAGBeBuCaOy2Zi3D1nN2pZw' },
                { n: 'Ladybug', c: 'UClO_ni5PslPD9LsfZiyfcyA' },
                { n: 'Talking Tom', c: 'UCC9R-cxQeOpPhq2lAru0V8w' },
                { n: 'Sheriff Labrador', c: 'UCAbiZQ6CF0fE8X0oS3IoDWQ' },
                { n: 'LooLoo', c: 'UC5WwPdvAHvdS1ZK_v6AE90A' },
                { n: 'Yu-Gi-Oh!', c: 'UConsW7bxRwetBihLsschPvw' },
                { n: 'NTV', c: 'UC-qGzxz4cJjbWCdYndyO1gg' },
                { n: 'Disney Animation (inglés)', c: 'UCw7SNYrYei7F5ttQO3o-rpA' },
                { n: 'Tom y Jerry (inglés)', c: 'UC9trsD1jCTXXtN3xIOIU8gg' },
                { n: 'Hora de Aventura (inglés)', c: 'UCFuU-5B1eKAWaTeLUu3JuyA' },
                { n: 'Total Drama (inglés)', c: 'UCaf_hcOZous_DNct6xmc-Ow' }
            ]
        },
        {
            id: 'humor', name: 'Humor', channels: [
                { n: 'La Familia P. Luche', c: 'UCms2rIXwmMvIpDUU69X0PoQ', m: 'Luche' },
                { n: 'Vecinos', c: 'UCms2rIXwmMvIpDUU69X0PoQ', m: 'Vecinos' },
                { n: 'El Sentido del Humor', c: 'UCcu_KeE8jAsExQ1hbSKW6Ww', r: 30 },
                { n: 'Rick and Morty', c: 'UCxuhdOCPDRTN0kqNBzSzdcA' },
                { n: 'Adult Swim', c: 'UChTXQgNabB8pVtj4o11Jqyw' }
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
            id: 'deportes', name: 'Deportes y motores', channels: [
                { n: 'TNT Sports Chile', c: 'UChCovZlgNh2x6Z57MJ5fhFw' },
                { n: 'RedGol', c: 'UC9wtFRUML30Zob8-xZsod8A' },
                { n: 'Club Hípico', c: 'UC9EMIVRYX1bAi5VHJbQVzCQ' },
                { n: 'IndyCar', c: 'UCy1F61QvUUQXAXi2Voa_fUw' },
                { n: 'Top Gear', c: 'UCx6xmIOXqnQ79ZI6VVpARXw' },
                { n: 'Cámaras de surf', c: 'UC4i3-yfVazfuqwoz71T79Sw' },
                { n: 'Outside TV', c: 'UCl3x43YzlP2RyWCNpOWV2oA' },
                { n: 'talkSPORT', c: 'UCWw6scNyopJ0yjMu1SyOEyw' }
            ]
        },
        {
            id: 'cocina', name: 'Cocina', channels: [
                { n: 'Hell\'s Kitchen', c: 'UCyZQGi9vZNFQHouRKLndszA' },
                { n: 'Anthony Bourdain', c: 'UC5jViTVNcsHaaZ-vcqcF06w' },
                { n: 'Paulina Cocina', c: 'UCpNbMDNc_GXApuxL4aHjSsA', r: 8 },
                { n: 'MrT\'s Kitchen', c: 'UC-oW0H0wEuJDuN4XN4en0aA' }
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
            id: 'musica-latina', name: 'Música en español', channels: [
                { n: 'Quiero Música', c: 'UC_-fqnv3Rp8k9VJ06_aDIHg' },
                { n: 'Mega 98.3', c: 'UCtloZ7xFNO9O114pkoV9a5g' },
                { n: 'FM Vida', c: 'UCAFrs1tFvZB0WclEiU03DnA' },
                { n: 'La Pop 101.5', c: 'UCtc_WjDRwCrZSEq2WEwD7XQ' },
                { n: 'Vale 97.5', c: 'UC1Oa7gHuqzGHB90FPb0ssPA' },
                { n: 'Boleros', c: 'UCubnMk2Td9-IC24iC8fLArA' },
                { n: 'Bachata', c: 'UCmuMlbMwomf-RcvG9y4tqJA' },
                { n: 'Salsa y jazz latino', c: 'UCimq6i2D_2xNs2cWMZX7daQ' }
            ]
        },
        {
            id: 'relajacion', name: 'Para relajarse', channels: [
                { n: 'Chimenea', c: 'UCn963-Gp3kSwC-oFJXyYxFw' },
                { n: 'Lluvia y truenos', c: 'UCa6DBGeztqfXOwcpUnk0Ccg' },
                { n: 'Lluvia para dormir', c: 'UC4tCxNE1TaLA3vRXhXkg0TQ' },
                { n: 'Olas del mar', c: 'UCNjGqISO6V2WFpOFWPC8pIw' },
                { n: 'Piano y lluvia', c: 'UCjzHeG1KWoonmf9d5KBvSiw' },
                { n: 'Cabaña lofi', c: 'UCaya-hpXjRkHvBBsdT3O-aA' },
                { n: 'Música de spa', c: 'UCphfoKR9Dlc4dJA3Bdpqy0A' },
                { n: 'Guitarra tranquila', c: 'UCOwqCR2WrnS9AeRcPkk9sYg' },
                { n: 'Ruido blanco', c: 'UCbunYN0o9Yaid7zHaor_UHA' }
            ]
        },
        {
            id: 'animales', name: 'Mascotas y animales', channels: [
                { n: 'TV para gatos', c: 'UCyAGQdduZO3jIxIFRkIl9vg' },
                { n: 'TV para perros', c: 'UCsyL_cJcoZ6uUSQ9J6TwGVQ' },
                { n: 'Acuario para gatos', c: 'UCBmkr5NGAq1Kpg8dKkvC_5A' },
                { n: 'Gatitos en rescate', c: 'UC-2KSeUU5SMCX6XLRD-AEvw', m: 'Kitten|Cat Cam' },
                { n: 'Pandas de Atlanta', c: 'UCh1d5bkhX3DGMgBFOQtl5Sw', m: 'Panda' },
                { n: 'Nido de águilas', c: 'UC51tfMdZhBpyEUP_uWOC-ZA' },
                { n: 'Santuario Alveus', c: 'UCbJ-1yM55NHrR1GS9hhPuvg' },
                { n: 'Comedero de aves', c: 'UCuL60_Ko4m9xCaa4QDNgJrw' }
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
        },
        {
            id: 'fe', name: 'Fe', channels: [
                { n: 'Radio María Chile', c: 'UClMwb2kCYemWyDIZ2dYttKA' },
                { n: 'Santuario de Maipú', c: 'UC-DX4ysDLfjtaHR9xu3bCiQ' },
                { n: 'Iglesia de Santiago', c: 'UC5VbiGJTJsrGNSxr84sSMUA' },
                { n: 'Vaticano', c: 'UCnB5vfb9FMMNTnC6-kAT3fQ' },
                { n: 'EWTN Español', c: 'UC5IhMW3nYXyBODozNVFwtOg' },
                { n: 'Santuario de Lourdes', c: 'UC7zlbnNCnuAPiC3goKcFgUg' },
                { n: 'Santuario de Fátima', c: 'UCOAjX8pc2fY1S5AqsXvZywg' },
                { n: 'TV Nuevo Tiempo', c: 'UC-tWTVnpX9LComzfhEbFB5g' }
            ]
        }
    ];
})();
