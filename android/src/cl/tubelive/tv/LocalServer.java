package cl.tubelive.tv;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.Charset;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lo que en la TV Samsung hacen wgt/static.js y service/service.js: entrega la página de la app y
 * reenvía a YouTube las consultas que una página web no puede hacer directamente. Solo escucha
 * dentro del equipo.
 *
 * No usa nada de Android, para poder probarlo en el computador.
 */
final class LocalServer {
    /** De dónde salen los archivos de la carpeta app. */
    interface Files {
        InputStream open(String path) throws IOException;
    }

    /** La página. Su dirección no puede cambiar: ahí quedan guardados los temas y favoritos. */
    static final int PAGE_PORT = 8098;
    /** Las consultas: app/js/youtube.js las pide aquí. */
    static final int API_PORT = 8099;

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final int MAX_HEAD = 16 * 1024;
    private static final int MAX_BODY = 32 * 1024;
    private static final int MAX_PAGE = 2 * 1024 * 1024;
    private static final int TIMEOUT = 9000;

    private static final Set<String> ALLOWED = new HashSet<String>(Arrays.asList("search", "browse", "player", "next", "navigation/resolve_url"));
    private static final Pattern LOCAL_ORIGIN = Pattern.compile("http://(127\\.0\\.0\\.1|localhost)(:\\d+)?");
    private static final Pattern FILE = Pattern.compile("/app/(?:[\\w-]+/)*[\\w-]+\\.(html|js|css)");
    // Lo que la app pide recibir de cada respuesta. Dentro de un texto las comillas van con \, así que no se confunde.
    private static final Pattern FIELDS = Pattern.compile(",?\"context\":\\{\"fields\":\"([\\w.,()]+)\"\\}");
    private static final Pattern VIDEO = Pattern.compile("\"videoId\":\"([\\w-]{11})\"");
    private static final Pattern PLAYABLE = Pattern.compile("\"previewPlayabilityStatus\":\\{\"status\":\"(\\w+)\"");
    private static final String CLIENT = "\"context\":{\"client\":{\"clientName\":\"WEB\",\"clientVersion\":\"2.20250101.00.00\",\"hl\":\"es\",\"gl\":\"CL\"}}";
    private static final String USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

    private final Files files;
    private final ExecutorService workers = Executors.newCachedThreadPool();

    LocalServer(Files files) throws IOException {
        this.files = files;
        listen(PAGE_PORT);
        listen(API_PORT);
    }

    private void listen(int port) throws IOException {
        final ServerSocket server = new ServerSocket();
        server.setReuseAddress(true);
        server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 50);
        Thread thread = new Thread("TubeLive " + port) {
            @Override public void run() {
                while (true) {
                    try {
                        final Socket socket = server.accept();
                        workers.execute(new Runnable() {
                            @Override public void run() { serve(socket); }
                        });
                    } catch (IOException e) {
                        if (server.isClosed()) return;
                    }
                }
            }
        };
        thread.setDaemon(true);
        thread.start();
    }

    // ---------------------------------------------------------- peticiones

    private static final class Request {
        String method = "", path = "";
        final Map<String, String> headers = new HashMap<String, String>();
        byte[] body = new byte[0];

        String header(String name) {
            String value = headers.get(name);
            return value == null ? "" : value;
        }
    }

    private void serve(Socket socket) {
        try {
            socket.setSoTimeout(15000);
            socket.setTcpNoDelay(true);
            OutputStream out = new BufferedOutputStream(socket.getOutputStream(), 16 * 1024);
            Request request = read(new BufferedInputStream(socket.getInputStream()));
            if (request != null) answer(request, out);
            out.flush();
        } catch (IOException e) {
            // La página dejó de esperar la respuesta.
        } finally {
            try { socket.close(); } catch (IOException e) { /* ya estaba cerrado */ }
        }
    }

    private static Request read(InputStream in) throws IOException {
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        int end = 0;
        while (end < 4) { // \r\n\r\n
            int b = in.read();
            if (b < 0 || head.size() > MAX_HEAD) return null;
            head.write(b);
            end = b == (end % 2 == 0 ? '\r' : '\n') ? end + 1 : b == '\r' ? 1 : 0;
        }
        String[] lines = head.toString("UTF-8").split("\r\n");
        String[] first = lines[0].split(" ");
        if (first.length < 2) return null;
        Request request = new Request();
        request.method = first[0];
        request.path = first[1].split("\\?")[0];
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon > 0) request.headers.put(lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT), lines[i].substring(colon + 1).trim());
        }
        int length = 0;
        try { length = Integer.parseInt(request.header("content-length")); } catch (NumberFormatException e) { /* sin cuerpo */ }
        if (length < 0 || length > MAX_BODY) return null;
        request.body = new byte[length];
        for (int at = 0; at < length; ) {
            int n = in.read(request.body, at, length - at);
            if (n < 0) throw new EOFException();
            at += n;
        }
        return request;
    }

    private void answer(Request request, OutputStream out) throws IOException {
        String origin = request.header("origin");
        boolean local = LOCAL_ORIGIN.matcher(origin).matches();
        if (!local) origin = "";

        if (request.path.equals("/ping")) {
            reply(out, 200, "text/plain", null, origin, "tubelive".getBytes(UTF8));
        } else if (request.method.equals("GET")) {
            file(request.path, origin, out);
        } else if (!request.method.equals("POST") || !request.path.startsWith("/yt/")) {
            fail(out, 404, "not found", origin);
        } else if (!local) {
            fail(out, 403, "forbidden", origin);
        } else {
            String endpoint = request.path.substring(4), json = new String(request.body, UTF8).trim();
            if (!json.startsWith("{") || !json.endsWith("}")) fail(out, 400, "bad json", origin);
            else if (endpoint.equals("embed")) checkEmbed(json, origin, out);
            else if (ALLOWED.contains(endpoint)) forward(endpoint, json, origin, out);
            else fail(out, 404, "not found", origin);
        }
    }

    private void file(String path, String origin, OutputStream out) throws IOException {
        Matcher name = FILE.matcher(path);
        if (!name.matches()) { fail(out, 404, "not found", origin); return; }
        byte[] content;
        try {
            content = drain(files.open(path.substring(1)), MAX_PAGE);
        } catch (IOException e) {
            fail(out, 404, "not found", origin);
            return;
        }
        String type = name.group(1).equals("js") ? "application/javascript" : "text/" + name.group(1);
        reply(out, 200, type + "; charset=utf-8", null, origin, content);
    }

    // -------------------------------------------------------------- YouTube

    private void forward(String endpoint, String json, String origin, OutputStream out) throws IOException {
        Matcher fields = FIELDS.matcher(json);
        String mask = "";
        if (fields.find()) {
            mask = fields.group(1);
            json = json.substring(0, fields.start()) + json.substring(fields.end());
        }
        String rest = json.substring(1).trim(); // lo que queda después de la primera llave
        if (rest.startsWith(",")) rest = rest.substring(1);
        byte[] body = ("{" + CLIENT + (rest.equals("}") ? "" : ",") + rest).getBytes(UTF8);

        HttpURLConnection youtube = null;
        try {
            youtube = connect("https://www.youtube.com/youtubei/v1/" + endpoint + "?prettyPrint=false");
            youtube.setRequestMethod("POST");
            youtube.setDoOutput(true);
            youtube.setFixedLengthStreamingMode(body.length);
            youtube.setRequestProperty("Content-Type", "application/json");
            // El cuerpo pasa comprimido tal cual: lo descomprime la página.
            youtube.setRequestProperty("Accept-Encoding", "gzip");
            if (mask.length() > 0) youtube.setRequestProperty("X-Goog-FieldMask", mask);
            OutputStream upload = youtube.getOutputStream();
            upload.write(body);
            upload.close();
            int code = youtube.getResponseCode();
            InputStream in = code >= 400 ? youtube.getErrorStream() : youtube.getInputStream();
            byte[] content = in == null ? new byte[0] : drain(in, Integer.MAX_VALUE);
            reply(out, code, "application/json; charset=utf-8", youtube.getContentEncoding(), origin, content);
        } catch (IOException e) {
            // Si lo que falló fue escribirle a la página, esto tampoco le llega.
            fail(out, 502, "youtube", origin);
        } finally {
            if (youtube != null && !succeeded(youtube)) youtube.disconnect();
        }
    }

    /**
     * El reproductor insertado dice en su propia página si el dueño del video permite usarlo. Depende de la
     * dirección de la app: casi toda la música oficial se ve desde localhost y no desde 127.0.0.1.
     */
    private void checkEmbed(String json, String origin, OutputStream out) throws IOException {
        Matcher video = VIDEO.matcher(json);
        if (!video.find()) { fail(out, 400, "bad video", origin); return; }
        String status = "";
        try {
            HttpURLConnection youtube = connect("https://www.youtube.com/embed/" + video.group(1) + "?enablejsapi=1&origin=" + origin);
            youtube.setRequestProperty("Referer", origin + "/");
            String page = new String(drain(youtube.getInputStream(), MAX_PAGE), UTF8).replace("\\\"", "\"");
            Matcher found = PLAYABLE.matcher(page);
            if (found.find()) status = found.group(1);
        } catch (IOException e) {
            fail(out, 502, "youtube", origin);
            return;
        }
        reply(out, 200, "application/json", null, origin, ("{\"status\":\"" + status + "\"}").getBytes(UTF8));
    }

    private static HttpURLConnection connect(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(TIMEOUT);
        connection.setReadTimeout(TIMEOUT);
        connection.setUseCaches(false);
        connection.setRequestProperty("User-Agent", USER_AGENT);
        return connection;
    }
    // Leída entera, la conexión se reutiliza en la próxima consulta: cerrarla la haría más lenta.
    private static boolean succeeded(HttpURLConnection connection) {
        try { return connection.getResponseCode() < 400; } catch (IOException e) { return false; }
    }

    // ---------------------------------------------------------- respuestas

    private static byte[] drain(InputStream in, int limit) throws IOException {
        try {
            ByteArrayOutputStream all = new ByteArrayOutputStream(32 * 1024);
            byte[] chunk = new byte[16 * 1024];
            for (int n; (n = in.read(chunk)) >= 0; ) {
                if (all.size() + n <= limit) all.write(chunk, 0, n);
            }
            return all.toByteArray();
        } finally {
            in.close();
        }
    }

    private static void fail(OutputStream out, int code, String message, String origin) throws IOException {
        reply(out, code, "application/json", null, origin, ("{\"error\":\"" + message + "\"}").getBytes(UTF8));
    }

    private static void reply(OutputStream out, int code, String type, String encoding, String origin, byte[] body) throws IOException {
        StringBuilder head = new StringBuilder("HTTP/1.1 ").append(code).append(code < 400 ? " OK" : " Error").append("\r\n");
        head.append("Content-Type: ").append(type).append("\r\n");
        head.append("Content-Length: ").append(body.length).append("\r\n");
        if (encoding != null) head.append("Content-Encoding: ").append(encoding).append("\r\n");
        if (origin.length() > 0) head.append("Access-Control-Allow-Origin: ").append(origin).append("\r\n");
        head.append("Cache-Control: no-store\r\nConnection: close\r\n\r\n");
        out.write(head.toString().getBytes(UTF8));
        out.write(body);
        out.flush();
    }
}
