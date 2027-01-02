/*
 * Sirve la app en http://localhost:8098 cuando TubeLive se instala como .wgt.
 * tools/build-wgt.ps1 une este archivo con service/service.js y define FILES con el contenido
 * de la carpeta app, para no depender de rutas del paquete dentro de la TV.
 */
(function () {
    var http = require('http');
    var PORT = 8098;

    var server = http.createServer(function (req, res) {
        var path = req.url.split('?')[0];
        res.setHeader('Cache-Control', 'no-store');
        if (path === '/ping') { // lo consulta wgt/index.html, que no tiene origen http
            res.setHeader('Access-Control-Allow-Origin', '*');
            return res.end('tubelive');
        }
        if (req.method !== 'GET' || !Object.prototype.hasOwnProperty.call(FILES, path)) {
            res.statusCode = 404;
            return res.end('not found');
        }
        res.setHeader('Content-Type', FILES[path].type + '; charset=utf-8');
        res.end(FILES[path].text);
    });

    server.on('error', function (e) { console.log('TubeLive app: ' + e.message); });
    server.listen(PORT, '127.0.0.1');
})();
