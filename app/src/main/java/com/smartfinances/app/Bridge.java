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

    @JavascriptInterface
    public void askToNotify() {
        activity.runOnUiThread(new Runnable() { @Override public void run() { activity.askToNotify(true); } });
    }
}
