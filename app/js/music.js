/*
 * Descubrir música: lo mismo que surprise.js, con canciones. Salen de listas que arman los editores de YouTube
 * Music y, para los estilos que ellos no tienen, de listas hechas por personas. Buscar música en YouTube trae
 * mucha hecha con IA (más de la mitad, en una prueba con jazz, blues y baladas); en estas listas casi no hay.
 * Además no gastan búsquedas, que YouTube limita, y traen tanto videos oficiales como la música sola, que
 * YouTube publica en canales "Nombre - Topic".
 */
(function () {
    'use strict';
    var TL = window.TL;
    var yt = TL.yt;

    // Familia -> listas, como "id|nombre". Las de los editores empiezan con EDITORS, que se omite.
    var EDITORS = 'RDCLAK5uy_';
    var CATALOG = {
        rock: 'nZiG9ehz_MQoWQxY5yElsLHCcG0tv9PRg|Rock clásico;mf3Hk1WnIllyErqEkU1wUc9YGNcr0nQ_g|Rock psicodélico;lAwdB_kA-rABMKXIx42zw-hx0Icdhz7sc|Surf rock;kQDX7ciH8Pm8h48FWNLv5suF7U6abRhU4|Grunge;m_h-nx7OCFaq9AlyXv78lG0AuloqW_NUA|Rock alternativo de los 90;PLNsLUIE-J1TuiUfDxuEgjBGGu88oEqrtv|Stoner y doom;PLoOZX-PHUI1iiXE8WeLvZjlPUbByUm0bT|Krautrock;PLC8B7DF34B4A03980|Math rock;nZlfIhNnYA93xdkt6JAbK9F2ITGbRC5E0|Post-punk;mHLCuEiu46C-PlUU4vF5eLKw-IfPNlWQU|Rock nuevo;l1808Z_5ROmizp5R_gYV_4j_yt3rrqFtc|Rock irlandés',
        metal: 'kdLRTwcG-OLyPU48xgkWB42KGBPKdePf0|Los comienzos del heavy metal;kd0jYs5ssZ0yMCd8g_oPiIGGQQ4CB7Ffc|Death metal;l_lvmeoF7r_PT-cMEJagW3WutxkeGX-bQ|Black metal;lBVNxnQ9RF9ebeFNHsaLPTJdem3IPWl7o|Thrash metal;lNJWTKAQXB9QGN2JwdS_wfvJQq7NLlBo8|Power metal;leGeXSJUXcic_9YyekWAjAbnSQB9hxDbg|Metalcore;n1Jq7LbxcDPgi35Q-R13rsGZzo4ZEeP8w|Folk metal;lhKsFGmKkGIdQFU4VmpyHI1sgwNu4n-KI|Metal japonés;napgK_iovZVEjXWa7eGd9HbSPbeaXR4dw|Death metal melódico;kvoM_zNp2def1e49ddEJhTdsPdA_uJQBc|Metal nuevo;ld9n1pQQy7GLWOFtlG_yKwTDMKdQBfb2E|Metal de los 90',
        indie: 'lY6JFrs7W9yIhFjUN_yxQ_ubkjcrqQaVs|Indie pop;nwousilOXg-bLqinsmjg489Ubhml0-wPI|Shoegaze;l4rPvz8nCpkqPnBxstuE6OhDSRsCW4aVk|Dream pop;lzovqKuo2WXDbKmON6Jrl51hmqoK1uo04|Slowcore;nfrVn6_UDA0TrYu8sSpraHoLEC0OqrYQc|Britpop;lxhmz4vtFxk7bbZfgJD0ajFPYJe1OZx1Y|Indietrónica;mDjgFurKZ7-JQgQUoNVU0Ydwb_g6oqMvI|Indie de los 2000;kPazyVLjdDuNJ_OxrjeXIyMYeKsz7vVAU|Hyperpop;kOp_Jn5cqp0lkCY6jQ2xRxekyGT_txl6Y|Radios universitarias;mA3uToE28jqsXw85IA7hwbrQP4HDoKDBM|Indie nuevo;nwv9WTWpCNUphjwSIg0sQLlPqGZQ7pfnA|Indie folk;maMuZv8TdZTJ_ZYa1Ps0SBF5RgTJH8vkc|Indie turco;kwmNQ6C3BXrVOcih6fGljxeeekGrzjTtE|Indie de la India;lgUiRZLoEefwv4IdQBJfoXEgHiSKXctEM|Indie de Indonesia',
        punk: 'mQmPoJ7Ray-n-7pQ0gnf5Tq67RuATSKO4|Punk;m_4zR2FQcuFQfy7QIrhKRL0Sa6RKL7Jvk|Punk japonés;lnCm_XtFBPLTWRpMKfqiemrdBkBM7OtPc|Pop punk;loy5AcRTCthBz66OzjfKEUM6dBjbvwsQ4|Emo;lhAf-D6rV74sX3PRx33HfuEtP1Ms0y6gY|Ska de los 90;kqBGsek2woUWKPChLBxxERoeZVtdFQ7cE|Punk de Indonesia;kPjcoqujX4nTKs3YhCKNIZtS67cICOsYc|Pop punk de los 90',
        chile: 'PLY50G60VnAby2Wz_NDL_vEw2_11d9AaS9|Rock chileno;PLku1391Kb7Eb1pfieuVx-pGEQbsL-1msO|Nueva canción chilena;PLJvgSAF1t3ziU2q-3Ay_IVau3MUKJiO6n|Indie chileno;PLJ5QKcILEebO-h0_5pxXVzzTF1Nka9nxU|Trap chileno;PLdcY4ciEVT85j-e4ne1LEiujp-byElIYs|Cuecas y tonadas;PLvAlTXRxNJ4J69OENZwWyffAEOa0qwMjS|Música andina;PLCdQziBDXOaimAE9o8c_JrEGA3U7J48H3|Chile en los 90 y 2000;PL6ZpJ3s4edCuBHtzx_UbSYgvxd3dMuffJ|Pop y rock de Chile;PLXrAt7PZtRYOgGQyL43HExMwVIdTIkXmb|Canto nuevo',
        argentina: 'kxo_VDUiaw-r_ApQ5NannKN6lmw7liiE0|Tango;n0V247UgAY3tHl1rmQjpZ8DV-uiJPmads|Folclore argentino;ngA1E0LVODPMXLDuaGLPVXoIznyN6HhcM|Rock argentino de los 60;l32Nzm3wc2z0BXYpQSfmyV289ZNOMuGVg|Rock argentino de los 80;kSCKLfm5K-43ggfMt2oPW3uhKtbrzQ_Uk|Rock argentino de los 90;mjutndPqCMuQL6ub0uaWA3RAKu1t2CsRg|Indie argentino;nkcRVm-uQ2bgDkcRnM6IS28MxFb7xUHDs|Cuarteto cordobés;nvypSKjlXICQ7ggiCe8_CUyftlLpA8iUI|Pop argentino;kwxd30gzn4bdP8EPNnkF2VYqMW386G6uQ|Turreo',
        latina: 'nUYX9D7nEde4wYy9CSsARKQIpPeA6U2Ys|Rock mexicano;mTVAjR_kMKJpTDFh_0BqLlhEQT19fi2qg|Rock latino nuevo;n3ubQkLycZsMffDXi4d9sER65ROmR9yg0|Nuevo bolero;nGTZ-bU3GDTL3y16JZY8OVn1rXIEgqkOM|Alternativa latina;nkj7114547qr2wr_plIDCfn0MxADKqli0|R&B en español;kyBjXiKUuGfPYEb6TuImB59ptF0i8e0jA|Boleros;lXoTYt3x31LVKo68NbfKdOK1EM98qBDbI|Pop latino que viene;mbgBB2Ibb70n1mYvtAPXYn3L7ziZ2jRD0|Duetos en español;mitaX5N_X-HZbGXtn_Y90vAs0HU8JfWhs|Baladas latinas',
        tropical: 'lRQbFalJOe45Qa-ERq9tTVUIv6WZFW_WA|Salsa;kqniWuplUt9M--kbfQ8wF0kd2M_kkCYgA|Salsa y boogaloo de los 60;lb-iOZG0v0V3Jk6IyAU_Me4zp0UPxtHz8|Salsa colombiana;lQDkJ9n7hXvb2d7P_bZ6tzbZwG2GOapM0|Salsa de Puerto Rico;ktzilGfj9x7BUPWEvdzUQsUEijEB4zFbY|Merengue;PLF4kzb_mQladQpOVEDpkybuPX9lUbZyk1|Son cubano;kzvzuznRCzSSlQaTVubrk7RkOcHuNGkn0|Bachata;kkmAOU1_LO0Iv5bAPK0c-LccQja1U-J0o|Vallenato;m8mWSFy7ODRrQU4o6FEBL51LLXV3j6AdA|Tropical nuevo',
        cumbia: 'PLEA0vKy9-bUBhvZZjDyri2gu3zLkhRGyQ|Cumbia peruana y chicha;mAOgOVs7m8A1-6DXStOQ9_oVpSvMWhYRE|Cumbia santafesina;myt1dSemJCZQJe34xOyNjqRutvTgHD73c|Cumbia villera;ncWGMUZ9FUn7VFxjxvytgQhjVt6uym02A|Cumbias nuevas;mBXBPIVbuOMC55hHH2EJi0on6fOxy--b4|Cumbias románticas;kSyoutZ6xceFykwBFYFry2ARIIZzbNOvg|Clásicos de Colombia;l0WyZeocd3Pjplx0meEc9K7otXnJhBnxs|Cumbia pop',
        mexico: 'n1WDDSBYlWfqRdK5EfeeDYjK9ZJay3jJQ|Mariachi;mqMJnsvmZfpn_M-2meZa_0G1vWrrS6d-k|Corridos;lA5tTlu4_6tbU6_m5gmj6pNu3DvoZ2atI|Norteño;lU0s4jKbigNQXzU4m6v8YWKn0_oFdL5LY|Banda sinaloense;kiqUWUaTZlApaxEidmdEekxjQbalc8MhY|Rancheras;lnnXtgOec8kr_wgpH7eMoZB8eywpdWZpw|Sierreño;mc-cDVDa_pFwIy2b7rWUkxsjfI5EQ_Iio|Grupera;lrsxrTeAmw1oporS8NGMMUikYSno3WReo|Rap mexicano;l5PtosQBTFpm24Dfd4YPpbUx2VzgiGpQc|Cantantes de México',
        brasil: 'n3QuG8R7-PdIR0VmWV_yUIPtwbDDmlMqg|Bossa nova;lIvK11Uic1aglAcuCW1syYeMSWxkJCPug|MPB;kG_cPA_22csD7OPVgwBNVR-jT2i3CND3E|Samba;l6cGXwv53tfYGxVgG_yM4YA9yqXK4nWJc|Forró;n9kn17Jm5zlLOpiXinGz1--0p166Yt7es|Samba rock;nVxNxuAxGniqiN-toHDhELfmp1h2xqHhU|Rock brasileño;kLOhgRkzYpO9kV7vD6EyEsGcuM_lxxfcM|Pagode;liCgdgF8QtrhWOoTj3qhVnUARLwUfHnZ0|Indie brasileño;nq89n3hNAONAICX7hAg1mwqfaNnUcremI|Soul brasileño;nbh5oG5wfU0hOVQ55GaDcUEwJX1-lHuAw|Guitarras del campo brasileño;lgR-AayCdAF03_CUkI74JuiHhYwg0xGhk|Música de Bahía;mT83Azg90Paotlpt3foUZFYeK1x4Rkylk|Baile funk;nJjLIncOVciF8O03S-7ZqAcpROzJy_5MA|Brega',
        jazz: 'm7EF_vYZXBhXNuduyXmhT00DYapc8cobs|Jazz;PLBE6C5146B9CEC9FA|Bebop;lzki7nUlzgW62wBDmL__RL8DiBx5Xhd8o|Jazz fusión;lDA1IUXJfnEH78l7lLI-CcD7pwXSuAyNY|Jazz latino;lFKr5z77iMwCSQYpYTCh_TJFysUHuwzh0|Swing y big bands;m5CeLIvFRb3751kezUJtlgVUIR7qina-c|Jazz del sur de Londres;klg4qG_RREWKOukmTkZZ7WqCi4gxPZTto|Jazz moderno de Tokio;mdTxN0bl86mzbRbdr9gW6MEXhBJ8h-mME|Mujeres del jazz;kyZ7N5lM0kUpn7NbydMRujcq4aTEesP9I|Jazz y hip hop;lz9sz8QrlhkrIzEXKrEQV-ulusmaZ00gM|Electrojazz;kJ_IDbyBg0NncOUY83KQMQw39lspfUuT4|Guitarra de jazz;nlJdxcHTlQmkhdN48_-8CjPKyja3x86tQ|Jazz nuevo;n8797v38N8JhZdT2JJtlM0OfIpgkJ3Mkk|Jazz tradicional',
        blues: 'kFiFlofDDuvu9gYiBrcI8cMG3V2Lab8xA|Las raíces del blues;ljVba2Q-nrSeVsdpsZDeZAFwlIu-yPOsc|Blues de Chicago;m3HzvijoJyqNDV4v6NfYNwpSXLvznIXzg|Blues eléctrico;nvvEIEyr2YI_jkmaPrhk_ci0ZG6J8V4eI|Los orígenes del rock and roll;kmCLVzaWs6atiQDPvN1gj5IbCLItSolMM|Doo wop;k6B0CcfHO04oWPAyUVlO96Vvmg_pB62JM|Blues con funk;kdYeOg2PuX1pYE0n0sZwrDe0wQacapJ9g|Clásicos del blues',
        soul: 'md9QGmtE2Pn3CLaFPcx9AhVuY7CmE2yes|Motown;mrwPvMddgVhpiTxYJ8mPNNx50V4KPUTGY|Soul de Filadelfia;mybtfE45fSgpqHxjWGsD9GqJWchGhJl9k|Soul sureño;mrynfAqqTzblL7eNzOmiG3OCLKl1xblJY|Funk;nxZ3Bp0gO6_Wkb3bp9jESFoOz6bANXw4s|Neo soul;lwXnxGJ28lRP8WzewNcEpQKoSkysytWfU|Música disco;ne3DJMol0EVIfwcuZnx2hQak0q6EbeBlY|R&B de los 90;lGEZwG4gR8OEKC55Ofj-bLT0IDkr8b6BY|Soul de los 60;lNvwIE3Qra5IBQSBBG460nLyxbwnzjDRU|Soul nuevo;kZFOUXnpa_oJMql3vYc-jq6yVxwqhdkrM|Gospel;m236wyT0G46f8oJo7wuW80wb7BDCy5QOw|R&B británico',
        hiphop: 'kjWs8kYE7G6CkEijcEvsO9MVdE5doD3uY|Hip hop de la vieja escuela;mpx6f-Md6iPbWSaizatzQIHfcF33fmT7E|Hip hop de los 90;nop3Tuox6usw3lploMNSliVcytOQnokbQ|Boom bap coreano;ldlwpMghzMwGCDSOA4Kw6TrOCXDaqXQMo|Grime;nwmU7GOH9bo9N3RB566bAfjrMTZHJ6AhY|Clásicos del rap francés;nhSTJDYjFhwODP-S1ofc--v8NiGnxbcc8|Rap japonés;k0RPAZDb4p0DEIY5DKIR3vdKSGHSdIPM8|Rap del Magreb;lM6RrS_mVoUIOm3FPdbpo15oa5vrjaPZI|Hip hop del sur de EE.UU.;m774h5Cc44q7NfQLDqSQrrlezMKFlhddQ|Hip hop latino;miLVOuCHnbtfW7swwNA8o-LjeiaDXy3x8|Rap turco;nw_HsAh4RUoqLazzpalfWycO3BItUjEmY|Mujeres del rap;lE2BDByFc1O8IBYlSEdRMlJecYPZDmbPg|Rap alemán;mU6GwWHPorAUvZLgNsRekuN-Wvltw0oZ0|Rap de la costa oeste',
        electronica: 'miMSxuvE6h6QxKk8pnABxR-CbiRcA5KiI|House de Chicago;khFJzdpmtk0_MaUuWNgqYbNamuGV623kk|Techno;m5-Ur8LO4mxLbawH6xdL4htYBw9mq-1RI|Trance;n24VQSq-J5UBG0hJUFTThmNJZEdWApSUw|Drum and bass;kf6c8Ga41e1bLKYCaulkiZ1NIVYJnr3Jk|French touch;PLPDxQXtaKB6yqWZS6jvTiund3fs_bVmTI|Trip hop;mjYpYJsks469XsQGbs2mVQiY9REH231rE|Synthwave;mxkFDDYBvuCRWbujL-XYKmHXMSN8xvyDE|Mujeres de la electrónica;kBbljBMZ2exMXUc3MZdtXHsMwvGqf3eE8|Electrónica nueva;mfg_6GSiCHx47UrIySSqhp4L-v1sxGPLo|Downtempo;mVvnZOzJPD1C1SqIu44Hwl9AT00fafKNs|Deep house;k3ZZMbcC_yMLnKyto6L54zeVkj7Yytk3g|Hardstyle;k4vb5XmprCCwQITOjUk2ID2ttRuOqdhAY|Electrónica de Tokio;lRr2S1Nmk-a4qeSFpU0WoLuVETphGyBP8|Techno minimalista',
        africa: 'lzrmO98GeMcqAPLHqKxzaUjlU8r2dKElQ|Clásicos de África;m7AKVv8wPv_keNJSwWzb77kdOPCwBGTYk|Nigeria en los 80;kFK3qOw4V1NF5mj3eBKCpEky_8469RkhE|Amapiano;kmq8ZD0NbHbKkZZ6frtlEjd8khfeZrAd0|Afrobeats;mNY7jdVWFrJwPs3J_FxlLYcA-g5GuH9dI|Makossa;PLT0sa3LsER_DuoCXhPlnx4lG5z77idYvR|Jazz etíope;PLtESVlAIO2Gu8xdqASeNV7KisDuVpp9MI|Blues del desierto;luDt9emUbLzJjd6vViurgiUzTQPlGVgww|La nueva ola de África;ken67KPS9ZaraWCRnWq9Vx7ixTOw5xNrk|Reggae africano;npQKlKQ8OHt82UTqPHGw6eg_dRtThs5iU|Afro house',
        oriente: 'kMgoS3_HgBzDD2-R9r4JBphskp7LATbts|Tarab, el canto árabe clásico;n0BEng8y9HmKm6-moud8jAQ9RkE7Ie1G4|Folk turco;nkN2Fde5lIJN38ta7Tyvr8Uona03aHnRo|Rock de Anatolia;mMkLAK1CsbWuEKirPmW6SfXNXX8D3ZNuQ|Laúd árabe;nlISyc3Ro85hbdC6z16nGQo5jif_dzk_M|Indie árabe;k9pWa309yHa1jfBvjknzgIvMUGAFCwvjA|Mahraganat de Egipto;lwfYRUYClF6hUd0dixuLd5S7I5r7CQoEo|Egipto en los 80;m_nTTDNmqZqV2E3Trgyxz8f-d_my9YSZk|Maestros del saz;libYW_CF3kIfvFc3hWof7wNVYQl5mzV3Q|Música del mar Negro;k5cx6i-puyGDCZrYN-XNoqH1ap3LIgo_M|Arabesk;PLmogBlvtk6ooEwOuCEIoXhJeLSihV1sFg|Klezmer;mjUtZ4Ka9DX5NZynOHD9s11R4LHDA70uw|Líbano de siempre;l6iwn_NChNpDeUQkGxLIX1AedfkRmIXcs|Electrónica oriental',
        asia: 'nEjjAWEM3M3fk2tT4Lhb5JOr_HoD0tjnk|City pop;k-msS6PWOCGNcJo7gx0NQIPfyFzHglYEk|Rock japonés;mn7OLm9QvyB230t7RtLWt0BvUmFVlQ-Hc|Indie y folk coreano;mTDHYYJLCkFv8XL1Z8AFkMqF9RfQZzeRc|Mandopop;ms281XCNJ52jooEbIELW2_VAp1GJ96qL4|Cantopop;mnvuhZke__zGYhdT9rP6Et9jnmfGR2azc|Japón en los 70;kEKTPKBC1v7lmR6uIdqDp6jg4R67imeXs|Japón en los 80;lYcZ4MYVJGyRwpiW773f6tOgQGK8rqD9Q|K-pop;kRMtamnVCD4AQaBkMy_ULry_26F3YzYps|Ambient japonés;lFT2tp5TOqPhbSJSlFmbvCvmlMiufajjk|Música tradicional de Tailandia;loo-8N6E9gYLKQCNNwIbYQj8HH7lV1TfE|Rock de Filipinas;kh_Nb0B9ye_BOVJluQzUm3D0Q7_6xar6I|City pop de Yakarta;mNIfk4Qb_Xw-vTRtZIjA2NARXrRAtSYUQ|City pop de Seúl;kQoMG7rBommncLBIPIArLZuDsACDON-wA|Rock coreano',
        india: 'mLJf8i5vYsqR7oTk6CNO4Ge49J3OU4sRs|Clásicos de Bollywood;lyuGyT2hcVaZaLltpUTw-2zy-9Jz0nTlY|Música clásica del norte de la India;lGCIuty60Rwpfv_C841kKqn-1jZvggfZY|Música clásica del sur de la India;nusa99pjb23HT86uCZf-JW2rjJIGnpp_g|Ghazal;nLiyfsi--sMOoimdtbTH-4TUKOfsYf91I|Folk de Rajastán;lw3Wo_6JX3tDi4b6YExttWA7mqdi3drXA|Música del Punjab;nASi5xj4ufYXfuP-8aBUpohNZ4CnMqdIA|Hip hop de la India;mmbki5KAzdd4NFMn8dhIZSQOQTAaZ2Ikc|Cine tamil;nqxeMqT9qhQGmFlMuLa-vtvh2gB_PGfLE|Folk de Guyarat;k2M7Bug3ZvV6NgY8QLsSNPD5I-AQz7wMo|Bollywood en los 80',
        europa: 'PL_HoiGNUauFmyCF8zjtJu224F7LmIN9xS|Fado;klkdmXJrzrkbQarGTsInTgw5gsKsvyXnM|Rumba y flamenco;m8ULgAe9Lkf7wIsoguU3IqZ8ZePk1ndMc|Guitarra española;PLm90DCMQmtlkfPRuHftoKRh-YwpXMA4zU|Bronces de los Balcanes;PL7B8C8399C380B6FB|Folk irlandés;k1VhMCqnxKBUtnyLY2-ukw7d7LEW4_By4|Canción francesa;mWwefjEmOc-aIL0y5ce5hrur6-HPEHRsM|Pop francés de los 80;mlyVuBRfbjZLOPV1UXU_LT8z9vZImlJps|Folk ucraniano;kh8Lql3OCDc5uAW9WsrPpQFymSgp5euyI|Nueva ola alemana;mR3VE_wMgQT1A6F4XmBGdBq2rxuvfKJ4k|Indie francés;k8X5cgTG2AnXbnkwEV7uQFptEKvSRmkjU|Rock alemán',
        folk: 'kNt1WT5NSpZ4HErcqC6sDbZlPTpsZW9aM|Folk;nZNPjOWSL_aSJ50pAjJQtRXCNeMRCMOi0|Mujeres del folk;lGQ-0FFaPuWq8QI-KDIg8SaADWGUEPTjo|Bluegrass;kVfoKrYSsJaHx3SLO8mp3WYuRHMrS8U_Q|Country clásico;kS7go2RzwaQfoH1vus2LMupSZrEmcIAIM|Americana;lf0UDPbXIpI8XkNkXoxvtx06bemub0sDA|Outlaw country;kI6GIjGYJRkOWHZe86i1fAqaAhzg06Zf4|Folk rock de los 60;lwgzFdir-pT6A_woyT3aMKq4cvT7zY2hk|Country alternativo;kgqkRvauJpdhkUvA9Koo--9pMwPkVbHgQ|Música de Hawái;mfaUwDt7NeNk6xtpIkmd6C7KLfaOG-T8s|Cantautores clásicos;nqHoq8CFYwOb_JdlZUn9mbV7wiSjRC3w4|Cantautores de hoy;mUa11Ovw8K63TZiOfDHoLhTYBKNKmBmlU|Mujeres del country',
        reggae: 'nGgzkCTUJrY6A8IWiySTH-NK_7dNOB5Bk|Roots reggae;PL6979A4BC1209DEA6|Dub;mWChIyo800Sh01YcXvbP_kinI3XpQ_Cak|Ska;ncXhIKFnvPuvLTNX-hjLwhQYl7GR8UmyA|Dancehall de los 90;lqF-F7XEInAA9x7SLAVbGjXXDoJVOg9as|Soca;k9J5Gley3uvN5GYRbZPE2f94UTR7QbN0I|Lovers rock;lOrMYjlStLSkEGVp4KYM_pvC9EAVtmE4I|Reggae latino;ltf-jG6zP7J0dy6On8e9BHTTkHFZ73MEQ|Reggae japonés;mwPENoJkIZpAZvKBEUH-Sqxb5bvc-7QRw|Zouk;kak1eJLcrvuud50-z5FWgVwI2FOrwIVf8|Caribe francés;nfAqPYfMu2y-zWf0ZhwiG5eWGJO8zR57s|Mujeres del reggae',
        clasica: 'lahGu6JbqItqnvE8Juv2Kh2CkvwSx5B_w|Barroco;kmK1aMjb7sJ6eWV95Co02JwJJmdi0z05M|Piano clásico;mbHOHCYgimRm1xwaa_UARrX6CC3vaPd1M|Ópera;mIkMchlKkmo9Y6P34-sloRxLPzKKf2cGY|Violín;m2p5A1NXN8SInEzfsxzFEvQ6zws-V-wBo|Música de cámara;PLwLXOiQs5OoTGXjVr-a88rYgerFVuUIMI|Minimalismo;n7sTcaLpQClN41GSmP1jFn2pZs2uPeSw4|Arpa;nSOL68i5YjTpuaCX0BlTL1pMzg2uAmmq0|Guitarra clásica contemporánea;li40oRtkZfR06nf8rRzgRMraDx764TEN0|Violonchelo;lB7q8MpES1yLxQ3bQAgZybpdxKEmRjhTM|Clásica con otros estilos;kd0s9Uk9uvNw1RUkbK82DGdRvq5Y1dQKg|Guitarras de hoy',
        pantalla: 'nixo3rhrzllo_TPCR0bOGV_Sw-dZdkuHU|Bandas sonoras;lhPxRcfvxKaj3JOusRY7QEdchpKAfpFG4|Música del cine de terror;nebpZj-vRJ3W47DV1uCky0oAZkZFHuxWM|Música de videojuegos;nPnGWGH5heS4fkBjX2B7mJi3AZlYYzMMc|Broadway;lWUgQMJH8qJHlLGqmzTY2jcIMePc8Rdi8|Canciones que ganaron el Oscar;lwuEBboC99qPJNGXs0Um80VvHYNtxSTFg|Música épica de cine;m7lPvSqMhf3jITap1dAptuHHpzMeeGd4Y|Canciones del cine de los 80;kSZ85qHgyyqQCKkCtrjbA3m8Am7GfOTcQ|Música de series coreanas',
        decadas: 'moVT3RtwEjOmKiQ29AV1QNtUoLqyD0B50|Éxitos de los 50;nK5Gc1RXC3Qj5f6q2q8yKSNHP9bc-5td0|Éxitos de los 60;l9zGPtwEeIpwVXtBZ216yRhklsre5bbOM|Éxitos de los 70;lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI|Éxitos de los 80;nQkPLhMF6chdzKSlWdX8NHMrLVpdci-eU|Éxitos de los 90;l2pHac-aawJYLcesgTf67gaKU-B9ekk1o|Éxitos de los 2000;naw1C0OeGlLj48gCdhHAQYIy5tzXRgOwY|New wave;lRZPrRiskUd_P0ld4JdIZNxOmqFVWOZIU|Yacht rock;n47GxdoomrFNTUFtgEbZVtRt5WaIOMbCM|Un solo éxito en los 80;kiVGsxsxfhDCvIsBIQ1k3V0hRPeEz6SuE|Un solo éxito en los 90;mODoXSJeiOpgt_UVHmVsURrDfXEx3Ruok|Éxitos españoles',
        nuevo: 'kkkZR6KAV5kBSqDCeaBb_pDDhA83VGFwg|Promesas del pop;latg1ZI9CZNHAJVjUird8WRB6QB0NtA0E|Pop alternativo;lFJ89YweCFLE5XiRWX9CZ6UHulZ5uTAWw|Sin género fijo;n1quIxbUdCfJDCklZQxyss75yUKLp1oMQ|Alternativa nueva;nOwL35BM_GUTEbdbw_9FmvQhPWWdd3sAg|Pop recién salido;nGZRi-an-ruqiZlNJSGhCDHucdp2FBNfI|R&B recién salido;k7O9KByATGA1TqFYhyOkylpJ6fM1avtww|Hip hop recién salido;k9hcDSEZTyQALm36TLE4ELPDcB7TelKDE|Country que viene;l-JbTcCK10aQ5AFrXLmiNt9sVCbnCDVC0|Música nueva latina',
        urbano: 'lk7bC42AIcIBpSBiioTBrFdJeDNLSGCyE|Reggaetón de la vieja guardia;nYv621iHUkzRYzkFw8cjTq40OVIRuwNSQ|Urbano nuevo;mqyWrEinpkO47PY_Rlhl5zVu3U6dcFk5w|Dembow;mxceCEenoAtnGAp7e0M_dzCxi4wurGLYg|Trap latino;ll_3x-AJOymCxeODF09ZjyXg7b6m7OBqs|Perreo;nA2_logGyRMmEVm1U5o7Hl9Z6o8u0V7nA|RKT;lRLuvElaGElBwDdToDP7bUHsA_p6ZPtUw|Reggaetón mexicano;nTD2NLV0pZovARsCdpstJt3UuQ5UN65VI|Reggaetón del sur'
    };

    var NAMES = {
        rock: 'Rock', metal: 'Metal', indie: 'Indie', punk: 'Punk y emo', chile: 'Chile', argentina: 'Argentina', latina: 'Rock y baladas latinas',
        tropical: 'Salsa y tropical', cumbia: 'Cumbia', mexico: 'México', brasil: 'Brasil', jazz: 'Jazz', blues: 'Blues', soul: 'Soul, funk y R&B',
        hiphop: 'Hip hop', electronica: 'Electrónica', africa: 'África', oriente: 'Medio Oriente', asia: 'Asia', india: 'India', europa: 'Europa',
        folk: 'Folk y country', reggae: 'Reggae y Caribe', clasica: 'Clásica', pantalla: 'Cine, series y juegos', decadas: 'Éxitos por década',
        nuevo: 'Recién salido', urbano: 'Urbano'
    };

    TL.surprises.musica = TL.makeSurprises({
        id: 'musica', catalog: CATALOG, names: NAMES, perTopic: 10, saved: 4, stock: 80, gap: 100,
        topic: function (text) {
            var at = text.indexOf('|'), id = text.slice(0, at);
            return { query: /^PL/.test(id) ? id : EDITORS + id, label: text.slice(at + 1), live: false };
        },
        // Lo que propone el usuario se busca entre las listas que arma la gente, y se recorren de a una. Al final, como video.
        effort: 1,
        turns: function (t) { return t.saved.lists ? t.saved.lists.length + 1 : 1; },
        // Si la lista ya no existe, se busca su estilo. Que ahí YouTube se queje no dice nada de las listas.
        ask: function ask(t, cb, turn) {
            var words = t.query + (/m[uú]sica|cancion/i.test(t.query) ? '' : ' música');
            if (t.own) {
                if (!t.saved.lists) return yt.playlists(words, function (err, ids) {
                    if (err) return cb('búsqueda');
                    t.saved.lists = ids.slice(0, 8);
                    ask(t, cb, turn);
                });
                if (turn < t.saved.lists.length) return yt.tracks(t.saved.lists[turn], function (err, rows) {
                    cb(err && !/^http 40[04]/.test(err) ? err : null, mix(rows || []), '');
                });
                return yt.hits(words, 'videos', function (err, rows) { cb(err ? 'búsqueda' : null, rows, ''); });
            }
            yt.tracks(t.query, function (err, rows) {
                if ((err && !/^http 40[04]/.test(err)) || (rows && rows.length)) return cb(err, rows && mix(rows), '');
                yt.hits(t.label + ' música', 'videos', function (err, rows) { cb(null, rows || [], ''); });
            });
        },
        // Una canción, de un artista con nombre: ni un fragmento ni un disco entero.
        fits: function (v) { return !v.live && v.minutes >= 2 && v.minutes <= 15 && !/^(various artists|varios artistas|release)$/i.test(v.channel); },
        // Entre lo muy conocido y lo que casi nadie ha escuchado, más bien lo segundo.
        appeal: function (v) { return v.views < 100 ? 0.15 : v.views < 1000 ? 0.5 : v.views <= 3e6 ? 1 : v.views <= 3e7 ? 0.5 : 0.2; },
        from: function () { return 0; }
    });

    // Vienen ordenadas por el editor, con lo más famoso primero, y para otro día solo se guardan algunas.
    function mix(rows) {
        for (var i = rows.length - 1, k, x; i > 0; i--) {
            k = Math.floor(Math.random() * (i + 1));
            x = rows[i]; rows[i] = rows[k]; rows[k] = x;
        }
        return rows;
    }
})();
