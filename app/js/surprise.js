/*
 * Descubrir: qué video de un canal desconocido viene después. YouTube no entrega nada al azar, así que se
 * sortea un tema de un catálogo, se busca y se elige uno de los resultados:
 *   - dos seguidos nunca son de la misma familia de temas
 *   - prefiere canales pequeños y medianos, y no repite canal ni muestra los que ya están en un tema
 *   - las familias que gustan salen más, pero una parte se sortea siempre sin mirar eso
 *   - lo hecho con IA se salta, salvo que se pida verlo (ver madeByAI en youtube.js)
 * El usuario puede proponer sus temas: cada uno se elige aparte, y no entra en el sorteo.
 * Los siguientes quedan elegidos y comprobados de antemano, para que el cambio sea inmediato.
 *
 * TL.makeSurprises arma una sección. Aquí está la de todo YouTube; la de música, en music.js.
 */
(function () {
    'use strict';
    var TL = window.TL;
    var yt = TL.yt;
    var store = TL.store;

    /*
     * Familias de temas. Lo que se busca es también lo que se muestra; si conviene buscar otra cosa va antes de
     * "|". Las que empiezan con "*" buscan transmisiones en vivo.
     */
    var CATALOG = {
        oficios: 'carpintería japonesa;herrero forjando un cuchillo;cómo se hace un violín;soplado de vidrio artesanal;zapatero artesano;encuadernación de libros a mano;cerámica en torno;tallado en madera;tejido a telar;luthier construye una guitarra;cuero artesanal;cómo se hacen los vitrales;cestería tradicional;joyería hecha a mano',
        fabricas: 'cómo se fabrica;cómo se construye un puente;fundición de acero;cómo se hacen los lápices;fábrica de autos por dentro;cómo se fabrica el papel;planta de reciclaje por dentro;cómo se construye un barco;fábrica de chocolate por dentro;cómo se funde una campana;máquinas gigantes trabajando;cómo se construye un túnel',
        rescate: 'restauración de herramientas oxidadas;restauración de juguetes antiguos;reparar consolas antiguas;motor abandonado vuelve a funcionar;restauración de autos clásicos;restauración de radios antiguas;tractor antiguo vuelve a arrancar;restaurar una bicicleta antigua;restauración de muebles antiguos;restauración de pinturas antiguas;restaurar una casa abandonada;reparar relojes antiguos',
        viajes: 'viajar en tren por los Andes;viaje en barco de carga;pueblos más aislados del mundo;Sudamérica en bicicleta;Islandia en invierno;África en moto;viaje en el Transiberiano;recorrido por Chiloé;Carretera Austral;viaje por el desierto de Atacama;cómo se vive en Groenlandia;mochilero en Asia Central;vivir viajando en una camper;ruta por el Himalaya',
        ciudades: 'tokyo night walk|Tokio de noche, a pie;napoli walking tour|Nápoles a pie;Buenos Aires a pie;Ciudad de México a pie;cerros de Valparaíso;mercados de Marruecos;Estambul a pie;La Habana a pie;hong kong walk|Hong Kong a pie;pueblos medievales;historia de un barrio;metros más bonitos del mundo;venice walking tour|Venecia a pie',
        historia: 'historia de un invento;cómo vivían los incas;vida cotidiana en la Edad Media;batallas navales;misterios de la historia;la Ruta de la Seda;vida cotidiana en el antiguo Egipto;historia desconocida de Chile;expediciones polares;historia de los vikingos;civilizaciones perdidas;espías de la Guerra Fría;historia de los faros;historia de la aviación',
        ciencia: 'experimentos de física;experimentos de química;matemáticas curiosas;cómo funciona el cerebro;paradojas explicadas;qué es el tiempo;el mundo microscópico;física cuántica fácil;experimentos con nitrógeno líquido;ilusiones ópticas explicadas;cómo funcionan las vacunas;el origen de la vida',
        espacio: 'agujeros negros;astrofotografía;misiones a Marte;lunas de Júpiter;descubrimientos del telescopio James Webb;vida en la estación espacial;observatorios de Chile;el programa Apolo;eclipses solares;planetas de otras estrellas;construir un telescopio casero;las sondas Voyager',
        tierra: 'volcanes;exploración de cuevas;expedición a un glaciar;auroras boreales;cazadores de tornados;el fondo del mar;selva amazónica;cómo ocurren los terremotos;buscadores de fósiles;minerales y cristales;dinosaurios;ríos salvajes',
        animales: 'la inteligencia de los pulpos;aves de Chile;colonias de hormigas;rescate de animales silvestres;encuentros con ballenas;lobos en libertad;apicultura;insectos extraños;acuarios plantados;pumas de la Patagonia;peces abisales;doma natural de caballos;perros de trabajo;búhos y lechuzas',
        cocina: 'comida callejera en Asia;pan de masa madre;cocina a leña en el campo;cocina mapuche;ramen casero;cómo se hace el queso artesanal;cocina peruana tradicional;asado argentino;recetas de la abuela;pastelería francesa;recetas de la Edad Media;café de especialidad;comida callejera en México;cocinar al aire libre',
        campo: 'construir una cabaña en el bosque;la vida en el campo;vivir en una isla remota;pesca artesanal;huerto en casa;permacultura;vivir sin electricidad;construir una casa de barro;la vida de un pastor;vivir en un velero;supervivencia en el bosque;casas pequeñas por dentro;off grid cabin winter|Una cabaña en invierno',
        musica: 'guitarrista callejero;banda independiente sesión en vivo;jazz en vivo;folclor latinoamericano en vivo;public piano|Piano en la calle;cumbia en vivo;música andina en vivo;guitarra flamenca;beatbox;handpan;coro en vivo;cantautora acústico;tango en vivo;street musician|Músicos callejeros del mundo',
        sonido: 'sintetizadores en vivo;instrumentos musicales raros;cómo se compone una canción;producción musical desde cero;teoría musical fácil;solo de batería;historia del rock;pipe organ cathedral|Órganos de catedral;coleccionista de vinilos;theremin;cómo se grabó el disco;músicos analizan una canción',
        arte: 'acuarela paso a paso;murales gigantes;retrato al óleo;caligrafía;origami;esculturas de arena;proceso de una pintura abstracta;la historia detrás de una pintura;ilustración digital;maquetas y dioramas;grabado en madera;cómo se hace el stop motion;dibujo a lápiz realista',
        cine: 'cortometraje animado;cortometraje chileno;cortometraje de ciencia ficción;cómo se filmó la escena;efectos especiales;análisis de películas clásicas;cine mudo;cortometraje de suspenso;stop motion short film|Cortos en stop motion;historia del cine;cortometraje premiado;maquillaje de efectos especiales',
        edificios: 'arquitectura insólita;casas modernas por dentro;cómo se construyeron las catedrales;ingeniería de rascacielos;arquitectura brutalista;casas subterráneas;puentes increíbles;castillos por dentro;urbanismo;estaciones de tren abandonadas;exploración de lugares abandonados;arquitectura en madera',
        maquinas: 'autos clásicos;trenes a vapor;cómo funciona un motor;aviones antiguos en vuelo;camioneros en ruta;motos clásicas;submarinos por dentro;trenes a escala;convertir un auto a eléctrico;helicópteros de rescate;rally desde adentro;barcos gigantes;aterrizaje desde la cabina',
        juegos: 'partidas de ajedrez explicadas;speedrun explicado;documental sobre videojuegos;juegos de mesa;videojuegos retro;cubo de Rubik;crear un videojuego independiente;máquinas de pinball;trucos de magia;malabares;domino chain reaction|Dominó en cadena;rompecabezas mecánicos',
        deportes: 'escalada en roca;parkour;surf en olas gigantes;buceo en apnea;esgrima;skate en la calle;carreras de montaña;wingsuit;curling;sumo;descenso en bicicleta de montaña;patinaje artístico;kayak en ríos;lucha libre mexicana',
        personas: 'un día en la vida de;entrevista a un farero;cómo es ser bombero;la vida de un cirujano;guardaparques;historias de inmigrantes;entrevista a un artista;trabajar en la Antártica;oficios que desaparecen;personas centenarias;historias de barrio;vivir en un monasterio',
        inventos: 'robots caseros;proyectos de impresión 3D;proyectos con Arduino;drones de carrera;computadores antiguos;radioaficionados;construir una bicicleta eléctrica;electrónica desde cero;fotografía analógica;inventores caseros;rube goldberg machine|Máquinas de Rube Goldberg;construir un sintetizador',
        ideas: 'filosofía para principiantes;curiosidades de la psicología;economía explicada fácil;mitología griega;mitología nórdica;idiomas en extinción;curiosidades del español;análisis de un libro;culturas del mundo;poesía recitada;geografía curiosa;cómo se aprende un idioma',
        enigmas: 'leyendas urbanas;exploración de barcos hundidos;tesoros encontrados;hallazgos con detector de metales;códigos sin descifrar;lugares prohibidos;leyendas de Chiloé;islas fantasma;mapas curiosos;expediciones perdidas;casos resueltos por la ciencia;objetos misteriosos',
        calma: 'cab view train|Tren desde la cabina;drone 4k montañas;navegar entre fiordos;jardines japoneses;sonidos del bosque;train ride snow|Un tren en la nieve;timelapse de ciudades;arrecifes de coral;walking in the rain|Caminata bajo la lluvia;timelapse de estrellas;paisajes de la Patagonia;scenic drive|Un camino con buena vista',
        humor: 'stand up chileno;stand up en español;sketches de humor;humor absurdo;improvisación teatral;títeres;mimo;parodias;payasos de circo;humor gráfico;monólogos de humor',
        escena: 'danza contemporánea;bailar tango;campeonato de cueca;batalla de breakdance;ballet por dentro;danzas folclóricas;bailar salsa;baile flamenco;teatro callejero;tap dance|Tap;circo contemporáneo;danza aérea',
        camaras: '*city skyline live cam|Una ciudad, en vivo;*train live cam|Trenes en vivo;*aquarium live|Un acuario, en vivo;*airport live|Aeropuertos en vivo;*volcano live|Volcanes en vivo;*africa wildlife live|Fauna africana, en vivo;*beach live cam|Playas en vivo;*nest live cam|Nidos en vivo;*harbor live cam|Puertos en vivo;*earth from space live|La Tierra desde el espacio',
        vivos: '*jazz live radio|Radio de jazz;*música clásica en vivo;*ajedrez en vivo;*lofi radio|Radio lofi;*dj set live|DJ en vivo;*pintando en vivo;*blues live radio|Blues en vivo;*piano live stream|Piano en vivo;*ciencia en vivo;*radio en vivo;*bossa nova live|Bossa nova en vivo'
    };

    // Cómo se llama cada familia en el selector de tema.
    var NAMES = {
        oficios: 'Oficios y artesanía', fabricas: 'Cómo se hacen las cosas', rescate: 'Restauración', viajes: 'Viajes', ciudades: 'Ciudades a pie',
        historia: 'Historia', ciencia: 'Ciencia', espacio: 'Espacio', tierra: 'La Tierra', animales: 'Animales', cocina: 'Cocina',
        campo: 'Vida en el campo', musica: 'Música', sonido: 'Sonido e instrumentos', arte: 'Arte', cine: 'Cine y cortos', edificios: 'Arquitectura',
        maquinas: 'Autos, trenes y máquinas', juegos: 'Juegos', deportes: 'Deportes', personas: 'Vidas ajenas', inventos: 'Inventos y electrónica',
        ideas: 'Ideas y culturas', enigmas: 'Enigmas', calma: 'Para relajarse', humor: 'Humor', escena: 'Danza y circo',
        camaras: 'Cámaras en vivo', vivos: 'Transmisiones en vivo'
    };

    var READY = 4;          // cuántos quedan listos
    var APART = 3;          // zappings que pasan antes de repetir familia o, dentro de una sola, tema
    var AGAIN = 12;         // y antes de repetir tema
    var FREE = 0.3;         // parte que se sortea sin mirar los gustos
    var KEEP = 14 * 24 * 60 * 60 * 1000;
    var CALM = 20 * 60 * 1000;
    var OWN = 12;           // temas propuestos que se guardan
    var LIVE = 30 * 60 * 1000; // una transmisión encontrada hace más que esto puede haber terminado

    function any(list) { return list[Math.floor(Math.random() * list.length)]; }
    // Uno de la lista, con más probabilidad mientras más pese.
    function draw(list, weight) {
        var total = 0, sums = list.map(function (x) { return (total += weight(x)); }), at = Math.random() * total;
        for (var i = 0; i < list.length; i++) if (at < sums[i]) return list[i];
        return list[list.length - 1];
    }

    /*
     * kind, cómo es la sección:
     *   id            dónde se guarda lo que recuerda
     *   catalog       familia -> temas, como los entiende topic()
     *   names         familia -> su nombre
     *   topic(texto)  { query, label, live }. El nombre no se puede repetir, ni entre secciones
     *   ask(tema, cb, vez) cb(err, filas, más, avance) con lo que hay de ese tema. vez: para los propuestos, qué intento
     *                 es, y avance, cuántos adelantar si el que sigue no puede traer nada
     *   turns(tema)   cuántos intentos distintos admite uno propuesto
     *   effort        cuánto pesa cada uno que no trae nada: pasado 17 se deja de insistir
     *   fits, appeal  si un video sirve, y cuánto conviene mostrarlo
     *   from(video)   segundo desde donde parte
     *   perTopic      canales que se sacan de una consulta, y saved, los que se guardan para otro día
     *   stock         temas que puede haber en reserva, y gap, los ms entre una consulta y otra por cada uno de ellos
     */
    function make(kind) {
        var topics = [], byLabel = {}, families = Object.keys(kind.catalog);
        // A qué se puede limitar el zapping: { name, family, topic }. Sin topic, a la familia entera.
        var choices = {};
        families.forEach(function (family) {
            var whole = choices[family] = { name: kind.names[family], family: family, topic: null };
            kind.catalog[family].split(';').forEach(function (text) {
                var t = kind.topic(text);
                t.family = family;
                t.choice = t.label === whole.name ? whole : { name: t.label, family: family, topic: t };
                topics.push(byLabel[t.label] = t);
            });
        });
        function lives(family) { return kind.catalog[family].charAt(0) === '*'; }

        /*
         * Lo que se recuerda entre una vez y otra. taste: cuánto gusta cada familia. seen: canales que ya salieron.
         * used: últimos temas. found: canales en que el usuario se detuvo. next: los que siguen. pools: tema ->
         * { ts, rows, more, given } con lo que queda de su búsqueda, y cut si es de otro día y se guardó solo una
         * parte. calm: hasta cuándo no preguntar.
         */
        var mem = store.loadSurprises(kind.id), seen = {};
        mem.taste = mem.taste || {};
        mem.seen = mem.seen || [];
        mem.used = mem.used || [];
        mem.found = mem.found || [];
        mem.own = mem.own || [];    // los temas que propuso el usuario, del más nuevo al más antiguo
        mem.seen.forEach(function (id) { seen[id] = true; });
        mem.own.forEach(adopt);
        // saved: lo que se guarda de él.
        function adopt(saved) {
            var t = byLabel[saved.label] = { query: saved.label, label: saved.label, live: false, own: true, saved: saved };
            t.choice = { name: t.label, family: '', topic: t, own: true };
            return t.choice;
        }

        // Si se puede mostrar: lo que se eligió sin averiguar si es de IA, solo cuando da lo mismo.
        function clean(item) { return item.clean || !store.noAI(); }
        var next = (Date.now() - (mem.ts || 0) < KEEP ? mem.next || [] : []).filter(clean);
        var pools = mem.pools || {};
        Object.keys(pools).forEach(function (label) {
            if (!byLabel[label] || Date.now() - pools[label].ts > KEEP) delete pools[label]; else pools[label].cut = true;
        });
        var focus = null;       // lo único que el usuario quiere ver (ver choices), o null: de todo un poco
        var aside = [];         // los que había listos antes de elegir eso
        var lately = next.map(function (item) { return byLabel[item.entry.topic]; }).filter(Boolean); // temas de los últimos
        var round = 0, busy = false, misses = 0, waiting = null, asked = 0;
        var dry = null;         // tema propuesto del que ya no aparece nada
        var hooks = {}, saveTimer = null;

        // Se escribe junto, un rato después: guardar detiene la página un instante.
        function save() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(saveNow, 2000);
        }
        // Lo que está en vivo no se guarda: mañana ya no estará. Las páginas siguientes de una búsqueda, tampoco.
        function saveNow() {
            clearTimeout(saveTimer);
            mem.ts = Date.now();
            mem.next = (focus ? aside : next).filter(function (item) { return !item.v.live; });
            mem.pools = {};
            Object.keys(pools).forEach(function (label) {
                var pool = pools[label];
                if (byLabel[label] && !byLabel[label].live && pool.rows.length && (byLabel[label].own || pool.given < kind.perTopic)) mem.pools[label] = { ts: pool.ts, rows: pool.rows.slice(0, kind.saved), given: pool.given };
            });
            store.saveSurprises(kind.id, mem);
        }

        // ------------------------------------------------------- qué tema viene

        function rested(family) { return !lately.slice(-APART).some(function (t) { return t.family === family; }); }
        function liking(family) { return Math.pow(1.6, mem.taste[family] || 0); }
        function poolOf(t) {
            var pool = pools[t.label];
            if (pool && t.live && Date.now() - pool.ts > LIVE) { delete pools[t.label]; return null; }
            return pool;
        }
        function within(t, choice) { return !choice || (choice.topic ? t === choice.topic : t.family === choice.family); }
        // Temas ya buscados, de lo que se eligió, a los que les quedan canales por mostrar.
        function stocked() {
            return (focus && focus.topic ? [focus.topic] : topics).filter(function (t) { var pool = poolOf(t); return pool && pool.rows.length && within(t, focus); });
        }
        // Si se le puede pedir más a YouTube de ese tema: la página que sigue u otro modo de buscarlo.
        function more(t, pool) { return !!pool.more || (!!t.own && pool.turn < kind.turns(t)); }
        function spent(t) { var pool = poolOf(t); return !!pool && !pool.rows.length && !more(t, pool) && !pool.cut; }

        // family: de cuál tiene que ser. Sin ella, de una que no haya salido recién.
        function pickTopic(family) {
            var free = Math.random() < FREE, calm = Date.now() < mem.calm, stock = stocked();
            var all = stock.filter(function (t) { return pools[t.label].given < kind.perTopic; });
            var left = all.filter(function (t) { return family ? lately.slice(-APART).indexOf(t) < 0 : rested(t.family) && lately.indexOf(t) < 0; });
            var open, fresh;
            function wish(t) { return free ? 1 : liking(t.family); }
            if (left.length && (calm || all.length >= kind.stock || Date.now() - asked < kind.gap * all.length)) return draw(left, wish);
            if (calm) return stock.length ? draw(all.length ? all : stock, wish) : null;
            family = family || draw(families.filter(rested), function (f) { return (lives(f) ? 1.6 : 1) * (free ? 1 : liking(f)); });
            open = topics.filter(function (t) { return t.family === family && !spent(t); });
            fresh = open.filter(function (t) { return mem.used.indexOf(t.label) < 0; });
            return any(fresh.length ? fresh : open);
        }

        // De lo que se eligió: si fue un solo tema, hasta que se agote, y después otros de su familia. Uno propuesto no tiene.
        function focusTopic() {
            if (focus.topic && !focus.own && spent(focus.topic)) focus = choices[focus.family];
            return focus.topic || pickTopic(focus.family);
        }

        // -------------------------------------------------- qué video de ese tema

        function usable(v) {
            return !seen[v.channelId] && !hooks.skip(v.channelId, v.id) && !next.some(function (item) { return item.entry.c === v.channelId; }) &&
                !(store.noAI() && yt.namedAI(v));
        }

        // cb(pool) con los resultados de un tema, o cb(null) si YouTube no respondió.
        function rowsOf(t, cb) {
            var pool = poolOf(t), page = '';
            function arrived(err, rows, next, step) {
                if (err) {
                    if (/^http|json/.test(err)) mem.calm = Date.now() + CALM; // se quejó
                    save();
                    return cb(null);
                }
                pool = pools[t.label] = pool || { ts: Date.now(), rows: [], given: 0 };
                pool.more = next;
                if (!page) pool.turn = (pool.turn || 0) + (step || 1);
                pool.rows = pool.rows.concat(rows.filter(function (v) { return v.id && kind.fits(v, t); }));
                cb(pool);
            }
            if (pool && !pool.rows.length && pool.cut) { delete pools[t.label]; pool = null; }
            if (pool && (pool.rows.length || !more(t, pool))) return cb(pool);
            if (Date.now() < mem.calm) return cb(null);
            asked = Date.now();
            page = pool ? pool.more : '';
            if (page) return yt.nextPage(page, arrived);
            if (t.own) return kind.ask(t, arrived, pool ? pool.turn : 0);
            mem.used = mem.used.filter(function (x) { return x !== t.label; }).concat(t.label).slice(-Math.floor(topics.length / 2));
            kind.ask(t, arrived);
        }

        // cb(si sirve, si se sabe que no es de IA). Las dos cosas se preguntan a la vez.
        function check(v, cb) {
            var hide = store.noAI(), left = hide ? 2 : 1;
            function heard(good) {
                if (left <= 0) return;
                left = good ? left - 1 : 0;
                if (!left) cb(good, hide);
            }
            yt.embeddable(v.id, function (ok) { hooks.note(v.id, ok); heard(ok !== false); });
            if (hide) yt.madeByAI(v, function (made) { heard(made !== true); });
        }

        // cb(sorpresa, su tema), o cb(null) si esta vez no resultó; cb(null, null), si fue porque no hubo respuesta, y
        // cb(null, tema, true), si no quedaba ninguno que sirviera.
        function one(cb) {
            var t = focus ? focusTopic() : pickTopic();
            if (!t) return cb(null, null);
            rowsOf(t, function (pool) {
                if (!pool) return cb(null, null);
                pool.rows = pool.rows.filter(usable);
                if (!pool.rows.length) return cb(null, t, true);
                var v = draw(pool.rows, kind.appeal);
                pool.rows.splice(pool.rows.indexOf(v), 1);
                check(v, function (good, known) {
                    var item = { entry: { n: v.channel, c: v.channelId, avatar: v.avatar, topic: t.label }, v: v, at: Date.now(), from: kind.from(v), clean: known };
                    if (!good || !clean(item)) return cb(null, t);
                    pool.given++;
                    if (t.own) t.saved.given = true;
                    cb(item, t);
                });
            });
        }

        // ------------------------------------------------------ los que siguen

        // Con un tema propuesto se insiste menos: cada intento sería otra búsqueda de lo mismo.
        function cost(t, empty) { return !t ? (focus && focus.own ? 9 : 3) : t.own && empty ? kind.effort : 1; }
        function prepare() {
            var mine = round;
            if (busy || next.length >= READY) return;
            busy = true;
            one(function (item, t, empty) {
                busy = false;
                if (mine !== round) return prepare(); // mientras tanto se pidió otra cosa
                if (item) {
                    misses = 0;
                    dry = null;
                    if (!focus || !focus.topic) lately = lately.concat(t).slice(-AGAIN);
                    next.push(item);
                    hooks.ready(item);
                    save();
                    if (waiting) hand();
                } else if ((misses += cost(t, empty)) > 17 || (Date.now() < mem.calm && !stocked().length) || (t && t.own && spent(t))) {
                    misses = 0;
                    dry = t && t.own ? t.choice : null;
                    if (waiting) hand();
                    return;
                }
                setTimeout(prepare, 120);
            });
        }
        function hand() {
            var cb = waiting, item = next.shift() || null;
            waiting = null;
            if (item) {
                seen[item.entry.c] = true;
                mem.seen = mem.seen.concat(item.entry.c).slice(-800);
                save();
            }
            cb(item);
        }

        function discard(label) { delete byLabel[label]; delete pools[label]; }

        // Los gustos se van olvidando a medida que aparecen otros.
        function like(family, points) {
            var taste = mem.taste;
            Object.keys(taste).forEach(function (f) { taste[f] = Math.round(taste[f] * 98) / 100; });
            taste[family] = Math.max(-3, Math.min(4, (taste[family] || 0) + points));
            save();
        }

        return {
            /*
             * skip(channelId, videoId): si ya lo conoce o no se puede ver. note(videoId, ok): si se comprobó que se
             * puede ver. ready(sorpresa): quedó lista una más.
             */
            init: function (h) { hooks = h; },
            prepare: prepare,
            // Cambió si se muestra lo hecho con IA: lo que no se había comprobado, sale.
            sift: function () {
                next = next.filter(clean);
                aside = aside.filter(clean);
                save();
            },
            save: saveNow,
            // YouTube está frenando las búsquedas.
            calm: function () { return Date.now() < mem.calm; },
            // El tema propuesto del que ya no aparece nada, si se había elegido uno. given en su saved: si alguna vez trajo algo.
            dry: function () { return dry && dry === focus ? dry : null; },

            // cb({ entry, v, from }), altiro si hay una lista, o cb(null) si YouTube no responde.
            take: function (cb) {
                next = next.filter(function (item) { return !hooks.skip(item.entry.c, item.v.id) && !(item.v.live && Date.now() - item.at > LIVE); });
                waiting = cb;
                if (next.length) hand(); else prepare();
            },
            // No se alcanzó a mostrar.
            giveBack: function (item) { next.unshift(item); },

            // A qué se puede limitar: sus familias o solo el tema de una sorpresa. Y limitarlo; con null, a nada.
            choices: function () { return families.map(function (family) { return choices[family]; }); },
            // Los temas de una familia, para contar qué trae.
            inside: function (choice) { return choice.topic ? [] : topics.filter(function (t) { return t.family === choice.family; }).map(function (t) { return t.label; }); },
            // Los que propuso el usuario. propose devuelve cómo elegirlo; si ya había uno que se llama así, es ese.
            own: function () { return mem.own.map(function (saved) { return byLabel[saved.label].choice; }); },
            propose: function (text) {
                var label = text.charAt(0).toUpperCase() + text.slice(1), name = yt.plain(label), known = null, saved;
                function same(choice) { if (!known && yt.plain(choice.name) === name) known = choice; }
                families.forEach(function (family) { same(choices[family]); });
                Object.keys(byLabel).forEach(function (l) { same(byLabel[l].choice); });
                if (known && !known.own) return known;
                saved = known ? known.topic.saved : { label: label };
                mem.own = [saved].concat(mem.own.filter(function (s) { return s !== saved; }));
                mem.own.slice(OWN).forEach(function (s) { discard(s.label); });
                mem.own = mem.own.slice(0, OWN);
                save();
                return known || adopt(saved);
            },
            drop: function (choice) {
                mem.own = mem.own.filter(function (s) { return s.label !== choice.name; });
                discard(choice.name);
                save();
            },
            choiceOf: function (entry) { return (byLabel[entry.topic] || {}).choice || null; },
            within: function (entry, choice) { return !!byLabel[entry.topic] && within(byLabel[entry.topic], choice); },
            focused: function () { return focus; },
            focus: function (choice) {
                if (choice === focus) return;
                if (!focus) aside = next;
                next = choice ? [] : aside;
                focus = choice;
                if (choice && !choice.own) like(choice.family, 1);
                misses = 0;
                dry = null;
                round++;
                prepare();
            },

            // Cuánto gustó, de -1 a 2.
            rate: function (entry, points) { if (points && byLabel[entry.topic] && !byLabel[entry.topic].own) like(byLabel[entry.topic].family, points); },

            // Canales en que el usuario se detuvo, del más nuevo al más antiguo.
            found: function () { return mem.found; },
            remember: function (entry) {
                mem.found = [entry].concat(mem.found.filter(function (e) { return e.c !== entry.c; })).slice(0, 40);
                save();
            },
            reset: function () {
                mem = { taste: {}, seen: [], used: [], found: [], own: mem.own, calm: mem.calm };
                seen = {};
                save();
            }
        };
    }

    // ---------------------------------------------------------- todo YouTube

    /*
     * YouTube frena a quien busca mucho, y entonces tampoco funciona Buscar. Por eso de cada búsqueda salen
     * varios canales, lo que sobra se guarda para otro día, las nuevas van de a una y separadas, y si se queja
     * no se le pregunta más por un rato.
     */
    // Con qué filtros se busca un tema propuesto: cuando uno se agota, sigue el próximo. El segundo y el cuarto piden
    // una parte de lo que pide el anterior: si ese vino vacío, sobran.
    var TURNS = ['year', 'yearLong', 'videos', 'brief', 'live'];

    TL.makeSurprises = make;
    TL.surprises = {
        canales: make({
            id: 'canales', catalog: CATALOG, names: NAMES, perTopic: 4, saved: 8, stock: 40, gap: 1500,
            topic: function (text) {
                var live = text.charAt(0) === '*', parts = (live ? text.slice(1) : text).split('|');
                return { query: parts[0], label: parts[1] || parts[0].charAt(0).toUpperCase() + parts[0].slice(1), live: live };
            },
            // Sobre todo de este último año: así el canal encontrado sigue activo.
            effort: 4,
            turns: function () { return TURNS.length; },
            ask: function (t, cb, turn) {
                var r = Math.random();
                if (t.own) return yt.hits(t.query, TURNS[turn], function (err, rows, more) {
                    cb(err, rows, more, !err && !rows.length && turn % 2 === 0 ? 2 : 1);
                });
                yt.hits(t.query, t.live ? 'live' : r < 0.5 ? 'year' : r < 0.8 ? 'yearLong' : 'brief', cb);
            },
            // Que dure algo y que su título se pueda leer.
            fits: function (v, t) {
                if (/ - (Topic|Tema)$/.test(v.channel) || /[\u0370-\u1fff\u3040-\ud7af]/.test(v.title + v.channel)) return false;
                // Las partidas de videojuegos se cuelan en cualquier búsqueda: construir un barco, historia de…
                if (t.family !== 'juegos' && !t.own && /roblox|minecraft|fortnite|free fire|gameplay|\bgta\b/i.test(v.title)) return false;
                return t.live || (t.own && v.live) ? !!v.live : !v.live && v.minutes >= 4 && v.minutes <= 240;
            },
            // Lo muy visto ya lo muestra YouTube en su portada, y lo que nadie vio rara vez vale la pena.
            appeal: function (v) {
                if (v.live) return v.viewers > 2 ? 1 : 0.2;
                return v.views < 100 ? 0.03 : v.views < 1000 ? 0.25 : v.views <= 3e5 ? 1 : v.views <= 2e6 ? 0.35 : 0.12;
            },
            // Como en la televisión, ya está empezado.
            from: function (v) { return v.live ? 0 : Math.floor(v.minutes * 60 * (0.08 + Math.random() * 0.25)); }
        })
    };
})();
