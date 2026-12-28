package com.smartfinances.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Hosts the screens in assets/www and connects them to the phone. */
public class MainActivity extends Activity {
    private static final String HOST = "smartfinances.localhost";
    private static final int PICK_PDF = 1, NOTIFY = 2, PICK_BACKUP = 3, EXPORT = 4;
    private static final int MAX_FILE = 40 * 1024 * 1024;

    volatile String insets = "0,0";
    private volatile byte[] picked;
    private volatile String pickedName = "file";
    private String action = "";
    private boolean ready;
    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Reminder.createChannel(this);
        boolean dark = isDark();
        int ui = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (!dark) ui |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10 /* LIGHT_NAVIGATION_BAR, API 26 */;
        getWindow().getDecorView().setSystemUiVisibility(ui);

        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.ground, null));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true); // the page never goes online by itself, only through Net
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setTextZoom(Math.round(100 * Math.min(1.3f, getResources().getConfiguration().fontScale)));
        web.addJavascriptInterface(new Bridge(this), "Bridge");
        web.setWebViewClient(new Client());

        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                float d = getResources().getDisplayMetrics().density;
                int bottom = in.getSystemWindowInsetBottom(), bar = in.getStableInsetBottom();
                boolean keyboard = bottom > bar + 80 * d;
                v.setPadding(in.getSystemWindowInsetLeft(), 0, in.getSystemWindowInsetRight(), keyboard ? bottom : 0);
                insets = Math.round(in.getSystemWindowInsetTop() / d) + "," + (keyboard ? 0 : Math.round(bottom / d));
                run("app.insets(" + insets + ")");
                return in.consumeSystemWindowInsets();
            }
        });
        setContentView(root);

        if (saved == null) readIntent(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
        if (saved == null) askToNotify(false);
    }

    boolean isDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Runs only once the page has loaded; before that, the page asks through Bridge instead. */
    private void run(String js) {
        if (ready) web.evaluateJavascript("window.app&&" + js, null);
    }

    private void readIntent(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return; // already dealt with
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            Uri shared = i.getParcelableExtra(Intent.EXTRA_STREAM);
            // Only what another app offers. A path could point to this app's own files.
            if (shared != null && "content".equals(shared.getScheme())) open(shared, "pdf");
            else Toast.makeText(this, "This file couldn’t be opened", Toast.LENGTH_LONG).show();
            return;
        }
        if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null) {
            String uri = i.getData().toString();
            post("signedin:" + uri, "app.signedIn(" + JSONObject.quote(uri) + ")");
            return;
        }
        if (i.getBooleanExtra(Reminder.EXTRA_REMINDER, false)) post("reminder", "app.reminderTapped()");
    }

    /** Delivers an event to the page, or keeps it for launchAction() if the page is still starting. */
    private void post(final String name, final String js) {
        synchronized (this) { action = name; }
        if (!ready) return;
        web.evaluateJavascript("window.app?(" + js + ",1):0", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if ("1".equals(v)) takeAction(); }
        });
    }

    synchronized String takeAction() {
        String a = action;
        action = "";
        return a;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readIntent(i);
    }

    @Override
    protected void onResume() {
        super.onResume();
        run("app.resumed()");
    }

    @Override
    public void onBackPressed() {
        if (!ready) { finish(); return; }
        web.evaluateJavascript("window.app?app.back():false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) finish(); }
        });
    }

    @Override
    protected void onDestroy() {
        ready = false;
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    // Going online

    void openInBrowser(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "This phone has no browser to sign in with", Toast.LENGTH_LONG).show();
        }
    }

    void answered(final String id, final int status) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (isDestroyed()) Net.ANSWERS.remove(id);
                else web.evaluateJavascript("window.app&&app.answered(" + JSONObject.quote(id) + "," + status + ")", null);
            }
        });
    }

    // Choosing and saving files

    void pick(boolean backup) {
        // File apps disagree on the type of a .json file, so any file can be chosen and the page checks it.
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(backup ? "*/*" : "application/pdf");
        launch(i, backup ? PICK_BACKUP : PICK_PDF);
    }

    void exportBackup(String name) {
        launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE, name), EXPORT);
    }

    private void launch(Intent i, int request) {
        try {
            startActivityForResult(i, request);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "This phone has no app for choosing files", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(final int request, int result, Intent data) {
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        final Uri uri = data.getData();
        if (request == PICK_PDF || request == PICK_BACKUP) open(uri, request == PICK_BACKUP ? "backup" : "pdf");
        else if (request == EXPORT) new Thread(new Runnable() {
            @Override
            public void run() {
                boolean ok = writeBackup(uri);
                deliver(ok ? "exported" : "failed", "app.exported(" + ok + ")");
            }
        }).start();
    }

    /** Reads a file that was chosen or shared, and tells the page to collect it. */
    private void open(final Uri uri, final String kind) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                byte[] bytes = null;
                String name = null;
                try {
                    bytes = readAll(uri);
                    name = displayName(uri);
                } catch (Exception ignored) { /* the page explains that the file couldn't be opened */ }
                picked = bytes;
                pickedName = name == null ? "file" : name;
                deliver("picked:" + kind, "app.picked('" + kind + "')");
            }
        }).start();
    }

    private void deliver(final String name, final String js) {
        runOnUiThread(new Runnable() { @Override public void run() { if (!isDestroyed()) post(name, js); } });
    }

    /** The backup is exactly the data the app has saved. */
    private boolean writeBackup(Uri uri) {
        try {
            OutputStream out;
            try {
                out = getContentResolver().openOutputStream(uri, "wt");
            } catch (Exception e) { // some storage apps don't know "wt"
                out = getContentResolver().openOutputStream(uri, "w");
            }
            if (out == null) return false;
            try {
                out.write(Reminder.prefs(this).getString("state", "").getBytes("UTF-8"));
            } finally {
                out.close();
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private byte[] readAll(Uri uri) throws IOException {
        InputStream in = getContentResolver().openInputStream(uri);
        if (in == null) throw new IOException();
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (out.size() > MAX_FILE) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    private String displayName(Uri uri) {
        Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
        if (c == null) return null;
        try {
            return c.moveToFirst() ? c.getString(0) : null;
        } finally {
            c.close();
        }
    }

    // Notifications

    void askToNotify(boolean fromSettings) {
        String permission = "android.permission.POST_NOTIFICATIONS";
        boolean canAsk = Build.VERSION.SDK_INT >= 33 && checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED
                && (!Reminder.prefs(this).getBoolean("asked", false) || shouldShowRequestPermissionRationale(permission) && fromSettings);
        if (canAsk) {
            Reminder.prefs(this).edit().putBoolean("asked", true).apply();
            requestPermissions(new String[]{permission}, NOTIFY);
        } else if (fromSettings) {
            startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS")
                    .putExtra("android.provider.extra.APP_PACKAGE", getPackageName()));
        }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == NOTIFY) Reminder.arm(this);
    }

    // Serves the screens from the app itself. Anything else is refused.

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath();
            if (!HOST.equals(u.getHost()) || path == null) return missing();
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            if (path.equals("/answer")) {
                byte[] bytes = Net.ANSWERS.remove(String.valueOf(u.getQueryParameter("id")));
                return bytes == null ? missing() : new WebResourceResponse("application/json", "utf-8", 200, "OK", headers, new ByteArrayInputStream(bytes));
            }
            if (path.equals("/picked")) {
                byte[] bytes = picked;
                picked = null;
                if (bytes == null) return missing();
                headers.put("X-File-Name", Uri.encode(pickedName));
                return new WebResourceResponse("application/octet-stream", null, 200, "OK", headers, new ByteArrayInputStream(bytes));
            }
            try {
                return new WebResourceResponse(type(path), path.endsWith(".woff2") ? null : "utf-8", 200, "OK", headers, getAssets().open("www" + path));
            } catch (IOException e) {
                return missing();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            ready = true;
            run("app.insets(" + insets + ")");
            run("app.launched()"); // something may have arrived after the page asked for it
        }

        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }

        private String type(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }
    }
}
