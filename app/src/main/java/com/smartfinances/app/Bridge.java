package com.smartfinances.app;

import android.content.Context;
import android.webkit.JavascriptInterface;

/** What the screens (assets/www/js/bridge.js) can ask the phone to do. */
public final class Bridge {
    private final MainActivity activity;
    private final Context app;

    Bridge(MainActivity activity) {
        this.activity = activity;
        this.app = activity.getApplicationContext();
    }

    @JavascriptInterface public String load() { return Reminder.prefs(app).getString("state", ""); }
    @JavascriptInterface public void save(String json) { Reminder.prefs(app).edit().putString("state", json).commit(); }
    @JavascriptInterface public boolean isDark() { return activity.isDark(); }
    @JavascriptInterface public String insets() { return activity.insets; }
    @JavascriptInterface public boolean canNotify() { return Reminder.canNotify(app); }
    @JavascriptInterface public void testNotification(String title, String text) { Reminder.test(app, title, text); }
    @JavascriptInterface public String launchAction() { return activity.takeAction(); }

    @JavascriptInterface public void schedule(String list) { Reminder.schedule(app, list); }

    @JavascriptInterface
    public void pick(final String kind) {
        activity.runOnUiThread(new Runnable() { @Override public void run() { activity.pick("backup".equals(kind)); } });
    }

    @JavascriptInterface
    public void exportBackup(final String name) {
        activity.runOnUiThread(new Runnable() { @Override public void run() { activity.exportBackup(name); } });
    }

    /** What this phone needs to sync: kept apart from the data, so it never goes into a backup. */
    @JavascriptInterface public String loadSync() { return Reminder.prefs(app).getString("sync", ""); }
    @JavascriptInterface public void saveSync(String json) { Reminder.prefs(app).edit().putString("sync", json).commit(); }

    /** Opens Google's sign-in page in the browser. */
    @JavascriptInterface
    public void openSignIn(final String url) {
        if (!url.startsWith("https://accounts.google.com/")) return;
        activity.runOnUiThread(new Runnable() { @Override public void run() { activity.openInBrowser(url); } });
    }

    /** Sends a request and then calls app.answered(id, status). The page collects the answer from /answer. */
    @JavascriptInterface
    public void http(final String id, final String method, final String url, final String headers, final String body) {
        new Thread(new Runnable() {
            @Override public void run() { activity.answered(id, Net.send(id, method, url, headers, body)); }
        }).start();
    }

    @JavascriptInterface
    public void askToNotify() {
        activity.runOnUiThread(new Runnable() { @Override public void run() { activity.askToNotify(true); } });
    }
}
