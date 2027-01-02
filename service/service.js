/*
 * Servicio local de TubeLive. TizenBrew lo ejecuta en el Node de la TV.
 *
 * YouTube no permite que una página web de otro origen consulte su API interna (CORS),
 * así que este proxy reenvía solo cinco consultas de lectura y averigua si un video se puede
 * ver fuera de YouTube. El resto de la lógica está en app/js/youtube.js.
 *
 * Tizen 3 trae Node 4: usar solo ES5 y módulos nativos.
 */
'use strict';

(function () {
    var http = require('http');
    var https = require('https');

    var PORT = 8099;
    var MAX_BODY = 32 * 1024;
    var MAX_PAGE = 2 * 1024 * 1024;
    var ALLOWED = { 'search': true, 'browse': true, 'player': true, 'next': true, 'navigation/resolve_url': true };
    var LOCAL_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
    var CLIENT = { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'CL' };
    var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

    var agent = new https.Agent({ keepAlive: true, maxSockets: 4 });

    function fail(res, code, message) {
        if (res.headersSent) return res.end();
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: message }));
    }

    function forward(endpoint, payload, res) {
        // La app dice qué partes de la respuesta le sirven: así pesa cuatro veces menos.
        var fields = String((payload.context || {}).fields || '');
        payload.context = { client: CLIENT };
        // new Buffer y no Buffer.from: el Node 4.4 de Tizen 3 no acepta textos en Buffer.from.
        var body = new Buffer(JSON.stringify(payload), 'utf8');
        var headers = {
            'Content-Type': 'application/json',
            'Content-Length': body.length,
            'Accept-Encoding': 'gzip',
            'User-Agent': USER_AGENT
        };
        if (/^[\w.,()]+$/.test(fields)) headers['X-Goog-FieldMask'] = fields;

        var upstream = https.request({
            hostname: 'www.youtube.com',
            path: '/youtubei/v1/' + endpoint + '?prettyPrint=false',
            method: 'POST',
            agent: agent,
            headers: headers
        }, function (reply) {
            res.statusCode = reply.statusCode;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            // El cuerpo pasa comprimido tal cual: lo descomprime el navegador.
            if (reply.headers['content-encoding']) {
                res.setHeader('Content-Encoding', reply.headers['content-encoding']);
            }
            reply.pipe(res);
        });

        upstream.setTimeout(9000, function () { upstream.abort(); });
        upstream.on('error', function (e) { fail(res, 502, String(e && e.message)); });
        upstream.end(body);
    }

    // El reproductor insertado dice en su propia página si el dueño del video permite usarlo. Depende de la
    // dirección de la app: casi toda la música oficial se ve desde localhost y no desde 127.0.0.1.
    function checkEmbed(videoId, origin, res) {
        if (!/^[\w-]{11}$/.test(videoId)) return fail(res, 400, 'bad video');
        var upstream = https.request({
            hostname: 'www.youtube.com',
            path: '/embed/' + videoId + '?enablejsapi=1&origin=' + origin,
            agent: agent,
            headers: { 'User-Agent': USER_AGENT, 'Referer': origin + '/' }
        }, function (reply) {
            var parts = [], size = 0;
            reply.on('data', function (chunk) {
                size += chunk.length;
                if (size <= MAX_PAGE) parts.push(chunk);
            });
            reply.on('end', function () {
                var page = Buffer.concat(parts).toString('utf8').replace(/\\"/g, '"');
                var found = /"previewPlayabilityStatus":\{"status":"(\w+)"/.exec(page);
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ status: found ? found[1] : '' }));
            });
        });
        upstream.setTimeout(9000, function () { upstream.abort(); });
        upstream.on('error', function (e) { fail(res, 502, String(e && e.message)); });
        upstream.end();
    }

    var server = http.createServer(function (req, res) {
        var origin = req.headers.origin || '';
        if (LOCAL_ORIGIN.test(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Cache-Control', 'no-store');

        if (req.url === '/ping') return res.end('tubelive');

        var endpoint = req.url.indexOf('/yt/') === 0 ? req.url.slice(4) : '';
        if (req.method !== 'POST' || (ALLOWED[endpoint] !== true && endpoint !== 'embed')) return fail(res, 404, 'not found');
        if (!LOCAL_ORIGIN.test(origin)) return fail(res, 403, 'forbidden');

        var chunks = [];
        var size = 0;
        req.on('data', function (chunk) {
            size += chunk.length;
            if (size <= MAX_BODY) chunks.push(chunk);
        });
        req.on('end', function () {
            if (size > MAX_BODY) return fail(res, 413, 'too large');
            var payload;
            try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { payload = null; }
            if (!payload || typeof payload !== 'object') return fail(res, 400, 'bad json');
            if (endpoint === 'embed') checkEmbed(String(payload.videoId), origin, res);
            else forward(endpoint, payload, res);
        });
    });

    // Si el puerto ya está tomado, es otra copia de este mismo servicio: se usa esa.
    server.on('error', function (e) { console.log('TubeLive service: ' + e.message); });
    server.listen(PORT, '127.0.0.1');
})();
