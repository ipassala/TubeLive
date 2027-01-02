/*
 * Listas que vienen con la app. Para cambiarlas basta editar este archivo.
 * Cada entrada es un canal de YouTube: si está transmitiendo se ve en vivo y, si no, se ofrecen
 * sus últimos videos.
 *
 *   n: nombre que se muestra
 *   c: ID del canal de YouTube (empieza con UC)
 *   m: opcional. Texto (regex) del título que se prefiere cuando el canal tiene varias señales a la
 *      vez. Sin "m" se elige la que tiene más espectadores.
 */
(function () {
    'use strict';
    window.TL = window.TL || {};

    TL.PRESETS = [
        {
            id: 'chile', name: 'Chile TV', channels: [
                { n: 'TVN', c: 'UCaVaCaiG6qRzDiJDuEGKOhQ' },
                { n: 'Mega', c: 'UCEpId-jtRABuZyX6D2z6FZQ' },
                { n: 'Chilevisión', c: 'UC8EdTmyUaFIfZvVttJ9lgIA' },
                { n: 'Canal 13', c: 'UCd4D3LfXC_9MY2zSv_3gMgw' },
                { n: 'T13', c: 'UCsRnhjcUCR78Q3Ud6OXCTNg' },
                { n: '24 Horas', c: 'UCTXNz3gjAypWp3EhlIATEJQ' },
                { n: 'CHV Noticias', c: 'UCRsUoZYC1ULUspipMRnMhwg' },
                { n: 'Meganoticias', c: 'UCkccyEbqhhM3uKOI6Shm-4Q' },
                { n: 'Bío Bío', c: 'UCuvM3c8rmdApmk-g22shZ7w' },
                { n: 'Tele13 Radio', c: 'UCQcmb3lvx7hZCoOXvcCvgBg' },
                { n: 'Cooperativa', c: 'UC13uZwIWmnmBJQuiTJWbVhQ' },
                { n: 'MegaTiempo', c: 'UCMlbrjJMsxg5KRSLVN-hbeg' },
                { n: '13C', c: 'UCLgzQavukZG7Q4Chi7WjsQg' },
                { n: '13 Rec', c: 'UC-3PCFdJ_MSN0SaaMmMF2fg' },
                { n: '13Go', c: 'UCQLo3CkYpARq1oOvKEEzVVw' },
                { n: '31 Minutos', c: 'UCJwtKyJIfr31zI077EnQTXg', m: '31 ?minutos' },
                { n: 'Gran Hermano', c: 'UCrX6emNPo0_2jy1vNje3rxg' },
                // Congreso
                { n: 'TV Senado', c: 'UC4GJ43VNn4AYfiYa0RBCHQg' },
                { n: 'Cámara de Diputados', c: 'UCYd5k2TyOyOmUJNx0SH17KA' },
                // Regiones, de norte a sur
                { n: 'Municipalidad de Arica', c: 'UCcVtpRl__F8KinypQGhO7VA' },
                { n: 'Iquique Televisión', c: 'UC1Uqq-BMRc_nkF1xDYR7xKQ' },
                { n: 'RTC Iquique', c: 'UCZR0fmth8k33hgZ0qaNcdMw' },
                { n: 'Canal 7 Tocopilla', c: 'UC0K_sXl7rnvsxvZnHh-410w' },
                { n: 'Antofagasta TV', c: 'UCPPF9v9ISzU_wp8ao2SBfpg' },
                { n: 'TVN Antofagasta', c: 'UCyK1fnTVRneQTbe_YzQQCzw' },
                { n: 'Atacama Noticias', c: 'UCCfaUvT9Gbq5TH_3gcrOWJw' },
                { n: 'MDTV Atacama', c: 'UCKsW6QcKQ2xkr14gH9Jf5wA' },
                { n: 'TVN Coquimbo', c: 'UCtPuS2Fw7D_mV5KZJK7ZiIA' },
                { n: 'Mi Radio TV La Serena', c: 'UCflUbt1g29kPG-H9SV5QIyw' },
                { n: 'UCV TV', c: 'UCn7_t2xpkPIqOCaOwhPnDIA' },
                { n: 'Quinta Visión', c: 'UCJUYYLIeG_nDFHxak7-ppyw' },
                { n: 'Girovisual', c: 'UCWJkIrCmaM0Abf7_IbM84Dw' },
                { n: 'VTV Los Andes', c: 'UCrLZOWYIynXOOGVDmQlLCwQ' },
                { n: 'Canal 2 San Antonio', c: 'UC5fAKnDU5IVlR854N2jBzaw' },
                { n: 'Mata o te Rapa Nui', c: 'UCjtD4jRfJDwHy0NnVEM9RNQ' },
                { n: 'TVN O\'Higgins', c: 'UCFfhQAmUpaJiEJ1e8XVWW7w' },
                { n: 'TVO San Vicente', c: 'UCJ27FyobM-qUaPGQQKO5JVw' },
                { n: 'Sextavisión', c: 'UCJ35SI8ql956Ksw5gSb8zxw' },
                { n: 'TVN Maule', c: 'UCdQcktVHGQy4Fzo6wv2tpiw' },
                { n: 'UTalca TV', c: 'UCIgDezAuy6jYN2Qf6WH89vg' },
                { n: 'Canal 1 Chillán', c: 'UCTddesXQ0nyjXcmXe6mgrbA' },
                { n: 'Canal 9 Bío Bío', c: 'UCUyXwD-J--EZlv90KHyqOUg' },
                { n: 'TVU Concepción', c: 'UCaPrA09BrT5m_ggp-qXc4nA' },
                { n: 'TVN Biobío', c: 'UCAVZME065sAKCDhaG1hrt4g' },
                { n: 'TVN Araucanía', c: 'UCQsKo1SecDgg7scQZuU66-g' },
                { n: 'TV UCT Temuco', c: 'UCdGQHFBFDJoROOVKTCMsDrA' },
                { n: 'Pucón TV', c: 'UCqFkqnqS6DhFEwyD2GmqoXA' },
                { n: 'Valdivia TV', c: 'UChyG_Kuz_nmtThVnj9wS6eg' },
                { n: 'ATV Valdivia', c: 'UCGOkx7_yZqNqk-1XpqlpGRQ' },
                { n: 'Osorno TV', c: 'UCVFEFmfTjlKtnz7eloCCdug' },
                { n: 'Vértice TV Puerto Montt', c: 'UC_oDk5WW0atr50tmhEERxrw' },
                { n: 'Aysén TV', c: 'UCBVPu6vmh0MmBP0nOKMd9Mg' },
                { n: 'Coyhaique TV', c: 'UCPpCkFlzRoe9mFAR4bLKcVQ' },
                { n: 'Pingüino Multimedia', c: 'UC65KUOe02xSJ_uxbTTz0dMQ' },
                { n: 'TVN Red Austral', c: 'UCoYG24PWQxBBqHs1er8-RKA' },
                { n: 'ITV Patagonia', c: 'UCrzab0S4lNqFjmv4fQArnTA' },
                { n: 'umagtv', c: 'UCOLiwIksoxzYz4hGB_kCNyg' }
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
                { n: 'Rock & Pop', c: 'UC49MwUzUI2dF_phYTg7mBXw' },
                { n: 'Concierto', c: 'UCnN6wrS3nloRl0xB6Qglb0g' },
                { n: 'Sonar', c: 'UC2WhQ76luTakpRSDWFTJ0YA' },
                { n: 'Corazón', c: 'UCi85Z68fSImgVgtuBt3QJ0w' },
                { n: 'Pudahuel', c: 'UCoWsL-wFoohh78hRo_eZARA' },
                { n: 'FM Dos', c: 'UCM0-eJHWqLUxBrI3KMcL4VA' },
                { n: 'Romántica', c: 'UCrdbO8nfLlezHZlDQAeki6w' },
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
            id: 'chile-podcasts', name: 'Podcasts de Chile', channels: [
                { n: 'Tomás Va a Morir', c: 'UChGSXxcUvXES8Q7Le93a8oQ' },
                { n: 'Vamo a Calmarno', c: 'UCZkQafWjqvkpFUgkU1CAUsQ' },
                { n: 'Lo Que Importa', c: 'UChWYrrNbOat3LC_hcoGqefQ' },
                { n: 'Emisor Podcasting', c: 'UCmBtYC3tY2BMCdmoy8IH1LQ' },
                { n: 'Podium Podcast', c: 'UCVpssE3Xsat6YIig1rD-ywQ' },
                { n: 'De Mal en Peor', c: 'UCJyL1CE7uG30TAgSWHPUWmg' },
                { n: 'Hasta que el Podcast nos Separe', c: 'UCGc0m8chq_blZAFO9_HJ2gA' },
                { n: '2 Completos y 1 Wantán', c: 'UCrZcJTgq7lHwNWxLKZlJtrA' },
                { n: 'Free Solo', c: 'UCmBIkirviRhv8pMy8m-tR4w' },
                { n: 'Pioneros de la República', c: 'UCwJKdHErPjexuQdJvWj9uzw' },
                { n: 'La Cosa Nostra', c: 'UCv_vFvFjEXgBcvw1QGsjBzA' },
                { n: 'Nicole Podcast', c: 'UC2FVjIdvd3kT-H_ZYgW6idg' },
                { n: 'Un Amigo Me Contó', c: 'UCHWsJVomgV9FKLVIvmXBYeQ' },
                { n: 'Somos Rentable', c: 'UCfLXn7TBKxVajtY2dInmGkQ' },
                { n: 'Nico Luengos', c: 'UC2UsNVJMSb9FUuZoRYIrzEQ' },
                { n: 'Arturo Vidal', c: 'UCXzyR2pGwwxnnCKcCkRVLUA' },
                { n: 'Cómo te lo Explico', c: 'UCPIRMaZ1U_5s0UeXQWfSP0g' },
                { n: 'Chile Podcast', c: 'UCHNGefBZUsgZXGmI16iVoxg' },
                // Programas y canales que transmiten por internet
                { n: 'Once', c: 'UCtAgHOoYy1VO7dOOG-9UeBg' },
                { n: 'LaJunta+', c: 'UCi9sBjR_va6jork-2bB1CCw' },
                { n: 'El Sentido del Humor', c: 'UCcu_KeE8jAsExQ1hbSKW6Ww' },
                { n: 'Somos Fabuloso', c: 'UCaQh8FH5ET2bZQ7rBTdFmUw' },
                { n: 'Turno', c: 'UCoMBIlBDtaxuqUfTLzV6PDQ' },
                { n: 'Sin Filtros', c: 'UC-nTFv8vp1k9vFqCPqGmv1Q' },
                { n: 'Yuly', c: 'UCCOy8XWnsWBj2kmrulT6YnA' },
                { n: 'Porcel TV', c: 'UCMuirEHovhLHe0Z8d92xTWQ' },
                { n: 'Dantesco Media', c: 'UCw8OGD8evLqVpV6xeKz7DWw' },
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
            id: 'chile-camaras', name: 'Cámaras de Chile', channels: [
                { n: 'Ledrium: Santiago', c: 'UCDMqTaUZsY3ElB4xWpO8tFA' },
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
                { n: 'Movie Central en español', c: 'UCQJZ7iNyu1wBhwmkfB9lS5g' },
                { n: 'Cindie', c: 'UCIk43JAOwpgW5c33-QS82nw' },
                { n: 'Romance Channel', c: 'UCcLzwVXQXSFlWYzhnYTaWqw' },
                { n: 'Suspenso Channel', c: 'UCkw_YisZMwl8OZ8ADL1ZazA' },
                { n: 'Warner Bros.', c: 'UCgKkNPU2Ib7_TcyAl8M2S-w' },
                { n: 'Caso Cerrado', c: 'UCGbofRROopWrumVob5w61OA' },
                { n: 'Hercai', c: 'UCD4CupPMCP09s7oKyh4hyKA' },
                { n: 'Series turcas', c: 'UCL8NiLIfyxflqBMhNTsGOHQ' },
                { n: 'FilmRise (inglés)', c: 'UC8IHAQMuiJdY6ALuhG7iU8Q' }
            ]
        },
        {
            id: 'documentales', name: 'Documentales', channels: [
                { n: 'Nat Geo en Español', c: 'UCKVtMu6QLSEA528Li51ndPQ' },
                { n: 'DW Documental', c: 'UCQ1GpKa15ulyoQuxz7H4rng' },
                { n: 'Free Documentary Español', c: 'UCvGAXaf8b6NDwCWIAltRFww' },
                { n: 'History Latinoamérica', c: 'UCVvwbez-BNlWvbxtpOx0MGQ' },
                { n: 'Crimen e Investigación', c: 'UCU9X20mRkgGlnS6orKsX6eg' },
                { n: 'Investigación Discovery', c: 'UCWOHkX8eiahk92U4vtbWUTw' },
                { n: 'WatchMojo Español', c: 'UClgevvAYKcfuthTWppKT0IQ' },
                { n: 'Science Channel (inglés)', c: 'UCvJiYiBUbw4tmpRSZT2r1Hw' },
                { n: 'Nat Geo Animals (inglés)', c: 'UCDPk9MG2RexnOMGTD-YnSnA' },
                { n: 'Timeline (inglés)', c: 'UC88lvyJe7aHZmcvzvubDFRg' },
                { n: 'All Out History (inglés)', c: 'UCfrd3BAfIxnQurW6onoaY1Q' },
                { n: 'Free Documentary (inglés)', c: 'UCijcd0GR0fkxCAZwkiuWqtQ' },
                { n: 'Segunda Guerra (inglés)', c: 'UCTTqBgYdkmFogITlPDM0M4A' }
            ]
        },
        {
            id: 'dibujos', name: 'Dibujos animados', channels: [
                { n: '31 Minutos', c: 'UCJwtKyJIfr31zI077EnQTXg', m: '31 ?minutos' },
                { n: 'Bluey', c: 'UCYvpkMpzo1S_rmcj2Axmbig' },
                { n: 'Nickelodeon', c: 'UCNeq3Obf4zOv5rhORI8Vz5g' },
                { n: 'Peppa Pig', c: 'UCrreHSUa5rnuCVDeO8dX4eA' },
                { n: 'WB Kids', c: 'UCtW5GPO_DZon6zVAuinvwxA' },
                { n: 'Masha y el Oso', c: 'UCuSo4gcgxJRf4Bzu43wwVyg' },
                { n: 'PAW Patrol', c: 'UCJNBZaQWMIHACqvHT_k2cWw' },
                { n: 'Pocoyó', c: 'UCnB5W_ZJgiDFnklejRGADxw' },
                { n: 'Plim Plim', c: 'UCYQo8CdhXD22qfwUBUw591Q' },
                { n: 'El Reino Infantil', c: 'UCK1i2UviaXLUNrZlAFpw_jA' },
                { n: '44 Gatos', c: 'UCAGBeBuCaOy2Zi3D1nN2pZw' },
                { n: 'Ladybug', c: 'UClO_ni5PslPD9LsfZiyfcyA' },
                { n: 'Talking Tom', c: 'UCC9R-cxQeOpPhq2lAru0V8w' },
                { n: 'Sheriff Labrador', c: 'UCAbiZQ6CF0fE8X0oS3IoDWQ' },
                { n: 'LooLoo', c: 'UC5WwPdvAHvdS1ZK_v6AE90A' },
                { n: 'Yu-Gi-Oh!', c: 'UConsW7bxRwetBihLsschPvw' },
                { n: 'NTV', c: 'UC-qGzxz4cJjbWCdYndyO1gg' },
                { n: 'Pokémon', c: 'UC8wrbl5viYtQmRUgdFdf4ew', m: 'en vivo' },
                { n: 'Disney Animation (inglés)', c: 'UCw7SNYrYei7F5ttQO3o-rpA' },
                { n: 'Tom y Jerry (inglés)', c: 'UC9trsD1jCTXXtN3xIOIU8gg' },
                { n: 'Hora de Aventura (inglés)', c: 'UCFuU-5B1eKAWaTeLUu3JuyA' },
                { n: 'Total Drama (inglés)', c: 'UCaf_hcOZous_DNct6xmc-Ow' }
            ]
        },
        {
            id: 'humor', name: 'Humor', channels: [
                { n: 'Distrito Comedia', c: 'UCms2rIXwmMvIpDUU69X0PoQ' },
                { n: 'Mr. Bean', c: 'UCkAGrHCLFmlK3H2kd6isipg' },
                { n: 'El Sentido del Humor', c: 'UCcu_KeE8jAsExQ1hbSKW6Ww' },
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
                { n: 'BattleBots', c: 'UCxNDM5ZhvDa_Z1qTUap7IRw' },
                { n: 'Cámaras de surf', c: 'UC4i3-yfVazfuqwoz71T79Sw' },
                { n: 'Outside TV', c: 'UCl3x43YzlP2RyWCNpOWV2oA' },
                { n: 'talkSPORT', c: 'UCWw6scNyopJ0yjMu1SyOEyw' }
            ]
        },
        {
            id: 'cocina', name: 'Cocina', channels: [
                { n: 'Hell\'s Kitchen', c: 'UCyZQGi9vZNFQHouRKLndszA' },
                { n: 'Anthony Bourdain', c: 'UC5jViTVNcsHaaZ-vcqcF06w' },
                { n: 'Paulina Cocina', c: 'UCpNbMDNc_GXApuxL4aHjSsA' },
                { n: 'MrT\'s Kitchen', c: 'UC-oW0H0wEuJDuN4XN4en0aA' }
            ]
        },
        {
            id: 'musica', name: 'Música', channels: [
                // En español
                { n: 'Quiero Música', c: 'UC_-fqnv3Rp8k9VJ06_aDIHg' },
                { n: 'FM Vida', c: 'UCAFrs1tFvZB0WclEiU03DnA' },
                { n: 'Vale 97.5', c: 'UC1Oa7gHuqzGHB90FPb0ssPA' },
                { n: 'La Pop 101.5', c: 'UCtc_WjDRwCrZSEq2WEwD7XQ' },
                { n: 'Mega 98.3', c: 'UCtloZ7xFNO9O114pkoV9a5g' },
                { n: 'Rock en español', c: 'UC8frCloHh40Au1bmdTDQb_A' },
                { n: 'Radio Oxígeno (Perú)', c: 'UC6CuLpTe1cGLNqQU32bT5vw' },
                { n: 'Reggaetón', c: 'UCqqrHrBEoX0Ulzwd0dXtQQg' },
                { n: 'Cumbia ViVa!', c: 'UCccwrZ_NaVSnQzU-kUbur7A' },
                { n: 'Cumbias clásicas', c: 'UCxenq2bHPNitISFjlzlfguQ' },
                { n: 'CumbiaTube', c: 'UCVPpwGeA4np6EFi4HouLfzA' },
                { n: 'Cumbia: Leader Music', c: 'UCX_j6Q0OoP1HXiiw1NEMFXw' },
                { n: 'Salsa y jazz latino', c: 'UCimq6i2D_2xNs2cWMZX7daQ' },
                { n: 'Bachata', c: 'UCmuMlbMwomf-RcvG9y4tqJA' },
                { n: 'Boleros', c: 'UCubnMk2Td9-IC24iC8fLArA' },
                { n: 'Banda MS', c: 'UCV6ZlWpVitOcQvaL_RFgu5w' },
                { n: 'Inti-Illimani', c: 'UCPu0kuRIsTR2ctqlYjC7M8Q' },
                // Rock, blues y country
                { n: 'Rock FM', c: 'UCx3H_0xNy6vB_RUtG-_7Hhw', m: 'Rock Classics' },
                { n: 'Hits 70s y 80s', c: 'UCdi-sBYfs6v76OPfeiiec8w', m: '70s 80s' },
                { n: 'Metal: Wacken', c: 'UCvQT6N9nu2BJ-lJuMg1jEZQ' },
                { n: 'Metal: Nuclear Blast', c: 'UCoxg3Kml41wE3IPq-PC-LQw' },
                { n: 'Metal: Napalm Records', c: 'UCG7AaCh_CiG6pq_rRDNw72A' },
                { n: 'Blues Radio', c: 'UCbzOT-iuTHKN4O6FU1Y1Qmg' },
                { n: 'Country y folk', c: 'UCjvO9OjMSsaZxVKhMwVCpiQ' },
                { n: 'Country: CMT', c: 'UCStBfpQeA4imrUzPJoTXoFA' },
                // Sesiones en vivo, soul, reggae, rap y K-pop
                { n: 'Tiny Desk (NPR)', c: 'UC4eYXhJI4-7wSWc8UNRwD4A' },
                { n: 'KEXP', c: 'UC3I2GFN_F8WudD_2jUZbojA' },
                { n: 'COLORS', c: 'UC2Qw1dzXDBAZPwS7zm37g8g' },
                { n: 'Sofar Sounds', c: 'UCRLZb8PpI9N7COmYqHiDH7A' },
                { n: 'Indie: Audiotree', c: 'UCWjmAUHmajb1-eo5WKk_22A' },
                { n: 'Soul y funk', c: 'UCbBJW2PeEue8srqYImS86UA' },
                { n: 'Reggae: Sugarshack', c: 'UCSHfOL-Ke32Qi7Sn9_BGTqg' },
                { n: 'Reggae: Tuff Gong', c: 'UC6Tfcp7gVE6ObJccEFZr1Mg' },
                { n: 'Freestyle: Red Bull Batalla', c: 'UCRRtRg9N0R0WHZcyPZGiLKg' },
                { n: 'K-pop', c: 'UCweOkPb1wVVH0Q0Tlj4a5Pw' },
                { n: 'K-pop: KBS', c: 'UCeLPm9yH_a_QH8n6445G-Ow' },
                { n: 'Playing For Change', c: 'UCn25nZ12HEZq_w_m_1DmbbA' },
                // Electrónica y para acompañar
                { n: 'Cercle', c: 'UCPKT_csvP72boVX0XrMtagQ' },
                { n: 'Boiler Room', c: 'UCGBpxWJr9FNOcFYA5GkKrMg' },
                { n: 'House: Good Life Radio', c: 'UChs0pSaEoNLV4mevBFGaoKA' },
                { n: 'House: Defected', c: 'UCnOxaDXBiBXg9Nn9hKWu6aw' },
                { n: 'Deep house: Selected', c: 'UCFZ75Bg73NJnJgmeUX9l62g' },
                { n: 'Trance: Armin van Buuren', c: 'UCalCDSmZAYD73tqVZ4l8yJg' },
                { n: 'Drum and bass: Liquicity', c: 'UCSXm6c-n6lsjtyjvdD0bFVw' },
                { n: 'Electrónica: NCS', c: 'UC_aEa8K-EOJ3D6gOs7HcyNg' },
                { n: 'Electrónica: Monstercat', c: 'UCJ6td3C9QlPO9O_J5dF4ZzA' },
                { n: 'Nightride FM', c: 'UCJ80_CMnIOrKtMyFbIFIQ7A' },
                { n: 'Lofi Girl', c: 'UCSJ4gkVC6NrvII8umztf0Ow', m: 'lofi hip ?hop' },
                { n: 'Chillhop', c: 'UCOxqgCwgOqC2lMqC5PYz_Dg' },
                // Jazz y clásica
                { n: 'Cafe Jazz', c: 'UCJhjE7wbdYAae1G25m0tHAA', m: 'jazz' },
                { n: 'Jazz noir', c: 'UCw-beZQ5Q0eByuueJFjlziA' },
                { n: 'Jazz en vivo: Emmet Cohen', c: 'UCuKBb--0F0qT_deSpMLsFRA' },
                { n: 'Clásica junto al fuego', c: 'UCFd5q5UWWV0RpSpPkTFOtRg' },
                { n: 'Clásica: DW', c: 'UC_kqgIRwOD3XCZXXr4B6bPQ' },
                { n: 'Conciertos ARTE', c: 'UC-smeLB9AnOTeypr1YyjJ3A' },
                { n: 'Orquesta y cine: DR', c: 'UCGtAoge4_OloSgbXMyoh5vw' },
                { n: 'Ópera: OperaVision', c: 'UCBTlXPAfOx300RZfWNw8-qg' }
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
                { n: 'The Pet Collective', c: 'UCPIvT-zcQl2H0vabdXJGcpg' },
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
