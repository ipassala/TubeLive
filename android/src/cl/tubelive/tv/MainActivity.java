package cl.tubelive.tv;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;

/**
 * TubeLive en Android TV: muestra la misma página de la TV Samsung (carpeta app) y le pasa las teclas
 * del control. La página habla con esta clase por window.TubeLiveAndroid.
 */
public final class MainActivity extends Activity {
    private static final String HOME = "http://127.0.0.1:" + LocalServer.PAGE_PORT + "/";
    private static final int BACK = 10009, UP = 38, DOWN = 40;
    /** Al mantener una tecla, cada cuánto se repite. Android lo hace cada 50 ms, demasiado rápido para una lista. */
    private static final int REPEAT_MS = 110;

    private static volatile LocalServer server; // uno por proceso: sigue aunque la pantalla se arme de nuevo
    private static long crashedAt;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private volatile boolean typing;
    private long lastKey;
    private long waiting; // desde cuándo la página debe la respuesta a una tecla, o 0

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!startServer()) {
            showProblem("TubeLive no pudo iniciar. Reinicia el equipo y vuelve a abrirla.");
            return;
        }
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // no está, o se está actualizando
            showProblem("Falta el componente que muestra la app. Actualiza Android System WebView en Google Play y vuelve a abrirla.");
            return;
        }
        prepare(web);
        setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        web.loadUrl(HOME + "app/index.html");
    }

    // Android no permite usar la red desde el hilo de la pantalla. Abrir los puertos toma un instante.
    private boolean startServer() {
        if (server != null) return true;
        final AssetManager assets = getApplicationContext().getAssets();
        Thread opening = new Thread("TubeLive inicio") {
            @Override public void run() {
                try {
                    server = new LocalServer(new LocalServer.Files() {
                        @Override public InputStream open(String path) throws IOException { return assets.open(path); }
                    });
                } catch (IOException e) {
                    Log.e("TubeLive", "No se pudieron abrir los puertos", e);
                }
            }
        };
        opening.start();
        try { opening.join(5000); } catch (InterruptedException e) { return false; }
        return server != null;
    }

    private void showProblem(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(28);
        view.setTextColor(Color.WHITE);
        view.setBackgroundColor(Color.rgb(6, 24, 28));
        view.setGravity(Gravity.CENTER);
        view.setPadding(120, 0, 120, 0);
        setContentView(view);
    }

    private void prepare(WebView view) {
        view.setBackgroundColor(Color.BLACK);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // La página mide todo según el ancho de la pantalla: un mínimo de letra la desarmaría.
        settings.setMinimumFontSize(1);
        settings.setMinimumLogicalFontSize(1);
        settings.setTextZoom(100);
        view.addJavascriptInterface(new Bridge(), "TubeLiveAndroid");
        view.setWebChromeClient(new WebChromeClient() {
            // Sin esto aparece un botón de reproducción gris antes de cada video.
            @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }
        });
        view.setWebViewClient(new WebViewClient() {
            @SuppressWarnings("deprecation") // la versión nueva no existe en Android 6 y anteriores
            @Override public boolean shouldOverrideUrlLoading(WebView from, String url) { return !url.startsWith(HOME); }

            // Al equipo le faltó memoria y cerró la página: se arma de nuevo, salvo que se repita enseguida.
            @TargetApi(26)
            @Override public boolean onRenderProcessGone(WebView from, RenderProcessGoneDetail detail) {
                long now = SystemClock.elapsedRealtime();
                boolean again = crashedAt > 0 && now - crashedAt < 30000;
                crashedAt = now;
                drop();
                if (again) finish(); else recreate();
                return true;
            }
        });
    }

    // ------------------------------------------------------ salir y volver

    @Override protected void onStart() {
        super.onStart();
        if (web == null) return;
        web.onResume();
        // La página se entera sola de que volvió a verse. Por si no: repetirlo no hace nada.
        handler.postDelayed(new Runnable() {
            @Override public void run() { tell("TL.wake()"); }
        }, 800);
    }

    @Override protected void onStop() {
        super.onStop();
        handler.removeCallbacksAndMessages(null);
        if (web == null) return;
        tell("TL.sleep()"); // suelta el video, para no seguir sonando ni ocupando el decodificador
        web.onPause();
    }

    @Override protected void onDestroy() {
        drop();
        super.onDestroy();
    }

    private void drop() {
        handler.removeCallbacksAndMessages(null);
        if (web == null) return;
        ViewGroup parent = (ViewGroup) web.getParent();
        if (parent != null) parent.removeView(web);
        web.destroy();
        web = null;
        typing = false;
        waiting = 0;
    }

    private void tell(String code) {
        if (web != null) web.evaluateJavascript("window.TL&&TL.press&&" + code, null);
    }

    // -------------------------------------------------------- control remoto

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        final int key = keyFor(event.getKeyCode());
        if (key == 0 || web == null) return super.dispatchKeyEvent(event);
        // Al escribir, lo demás es del campo de texto.
        if (typing && key != BACK && key != UP && key != DOWN) return super.dispatchKeyEvent(event);
        if (event.getAction() != KeyEvent.ACTION_DOWN) return true;

        boolean repeat = event.getRepeatCount() > 0;
        long now = SystemClock.uptimeMillis();
        if (repeat && (key == BACK || now - lastKey < REPEAT_MS)) return true;
        // Si la página no da abasto, las repeticiones se saltan: en cola, seguiría andando después de soltar.
        if (repeat && waiting > 0 && now - waiting < 1500) return true;
        lastKey = waiting = now;
        web.evaluateJavascript("window.TL&&TL.press?(TL.press(" + key + "," + repeat + "),1):0", new ValueCallback<String>() {
            @Override public void onReceiveValue(String done) {
                waiting = 0;
                if (key == BACK && !"1".equals(done)) finish(); // la página todavía no carga: sale, como en cualquier app
            }
        });
        return true;
    }

    /** El código con que la página conoce cada tecla, que es el de Samsung (KEY en app/js/app.js). 0 si no la usa. */
    private static int keyFor(int code) {
        if (code >= KeyEvent.KEYCODE_0 && code <= KeyEvent.KEYCODE_9) return 48 + code - KeyEvent.KEYCODE_0;
        if (code >= KeyEvent.KEYCODE_NUMPAD_0 && code <= KeyEvent.KEYCODE_NUMPAD_9) return 48 + code - KeyEvent.KEYCODE_NUMPAD_0;
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT: return 37;
            case KeyEvent.KEYCODE_DPAD_UP: return UP;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return 39;
            case KeyEvent.KEYCODE_DPAD_DOWN: return DOWN;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A: return 13;
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_BUTTON_B: return BACK;
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_PAGE_UP: return 427;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_PAGE_DOWN: return 428;
            case KeyEvent.KEYCODE_LAST_CHANNEL: return 10190;
            case KeyEvent.KEYCODE_MENU:
            case KeyEvent.KEYCODE_GUIDE: return 458;
            case KeyEvent.KEYCODE_INFO: return 457;
            case KeyEvent.KEYCODE_CAPTIONS: return 10221;
            case KeyEvent.KEYCODE_PROG_RED: return 403;
            case KeyEvent.KEYCODE_PROG_GREEN: return 404;
            case KeyEvent.KEYCODE_PROG_YELLOW: return 405;
            case KeyEvent.KEYCODE_PROG_BLUE: return 406;
            case KeyEvent.KEYCODE_HEADSETHOOK:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return 10252;
            case KeyEvent.KEYCODE_MEDIA_PLAY: return 415;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return 19;
            case KeyEvent.KEYCODE_MEDIA_STOP: return 413;
            case KeyEvent.KEYCODE_MEDIA_REWIND: return 412;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return 417;
            default: return 0;
        }
    }

    // ------------------------------------------------- lo que pide la página

    /** También lo ve el marco de YouTube: nada de lo que hay aquí sirve para dañar algo. */
    private final class Bridge {
        @JavascriptInterface public void exit() {
            handler.post(new Runnable() {
                @Override public void run() { finish(); }
            });
        }

        /** Con el video en pausa, el equipo puede apagar la pantalla o mostrar su protector. */
        @JavascriptInterface public void awake(final boolean yes) {
            handler.post(new Runnable() {
                @Override public void run() {
                    if (yes) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        /** El foco entró a un campo de texto o salió de él. El teclado hay que mostrarlo desde aquí. */
        @JavascriptInterface public void typing(final boolean yes) {
            typing = yes;
            handler.post(new Runnable() {
                @Override public void run() { keyboard(yes, 6); }
            });
        }
    }

    // El campo tarda un instante en quedar conectado al teclado: por eso se insiste.
    private void keyboard(final boolean show, final int tries) {
        if (web == null || typing != show) return;
        InputMethodManager input = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (input == null) return;
        if (!show) {
            input.hideSoftInputFromWindow(web.getWindowToken(), 0);
            return;
        }
        web.requestFocus(View.FOCUS_DOWN);
        if (tries < 6 && (input.isActive(web) || tries < 3) && input.showSoftInput(web, 0)) return;
        if (tries > 0) handler.postDelayed(new Runnable() {
            @Override public void run() { keyboard(true, tries - 1); }
        }, 120);
    }
}
