package com.smartfinances.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Schedules and shows the notifications for files that are due. */
final class Reminder {
    static final String ACTION_FIRE = "com.smartfinances.app.REMIND";
    static final String EXTRA_REMINDER = "reminder";
    private static final String CHANNEL = "statements";
    private static final int ID = 1, TEST_ID = 2;

    private Reminder() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("app", Context.MODE_PRIVATE);
    }

    /** list: JSON array of {at, title, text}, earliest first. Replaces any earlier list. */
    static synchronized void schedule(Context c, String list) {
        SharedPreferences p = prefs(c);
        if (!list.equals(p.getString("reminders", ""))) {
            p.edit().putString("reminders", list).commit();
            // The dates changed, so a notification still on screen may be about a file that is now attached.
            manager(c).cancel(ID);
        }
        arm(c);
    }

    /** Shows the latest reminder whose time has come, once, and sets the alarm for the next one. */
    static synchronized void arm(Context c) {
        SharedPreferences p = prefs(c);
        alarms(c).cancel(fireIntent(c));
        long now = System.currentTimeMillis(), shownUntil = p.getLong("shownUntil", 0);
        JSONObject due = null;
        long next = 0;
        try {
            JSONArray list = new JSONArray(p.getString("reminders", "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject r = list.getJSONObject(i);
                long at = r.getLong("at");
                if (at > now) {
                    next = at;
                    break;
                }
                if (at > shownUntil) due = r;
            }
            if (due != null && canNotify(c)) { // otherwise the alert inside the app still shows
                show(c, ID, due.getString("title"), due.getString("text"));
                p.edit().putLong("shownUntil", due.getLong("at")).commit();
            }
        } catch (JSONException e) {
            Log.e("SmartFinances", "reminders", e);
        }
        if (next != 0) alarms(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, fireIntent(c));
    }

    static void test(Context c, String title, String text) {
        show(c, TEST_ID, title, text);
    }

    static boolean canNotify(Context c) {
        try {
            return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(manager(c));
        } catch (Exception e) {
            return true;
        }
    }

    private static void show(Context c, int id, String title, String text) {
        Intent open = new Intent(c, MainActivity.class)
                .setAction(Intent.ACTION_MAIN)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(EXTRA_REMINDER, true);
        PendingIntent tap = PendingIntent.getActivity(c, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        createChannel(c);
        Notification.Builder b = builder(c)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(c.getResources().getColor(R.color.icon_background, null))
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(tap)
                .setAutoCancel(true);
        manager(c).notify(id, b.build());
    }

    // Channels arrived in Android 8 (API 26), after the SDK this project can be compiled with offline.
    // They are public API, called by name so the same source builds with any SDK from 23 up.
    static void createChannel(Context c) {
        try {
            Class<?> type = Class.forName("android.app.NotificationChannel");
            Object channel = type.getConstructor(String.class, CharSequence.class, int.class)
                    .newInstance(CHANNEL, "Statement reminders", 4 /* IMPORTANCE_HIGH */);
            NotificationManager.class.getMethod("createNotificationChannel", type).invoke(manager(c), channel);
        } catch (Exception e) {
            Log.e("SmartFinances", "channel", e);
        }
    }

    private static Notification.Builder builder(Context c) {
        try {
            return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, CHANNEL);
        } catch (Exception e) {
            return new Notification.Builder(c);
        }
    }

    private static PendingIntent fireIntent(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, ReminderReceiver.class).setAction(ACTION_FIRE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static AlarmManager alarms(Context c) {
        return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    }

    private static NotificationManager manager(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }
}
