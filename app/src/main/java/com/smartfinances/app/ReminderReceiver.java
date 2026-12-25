package com.smartfinances.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Runs when the reminder is due, and after a restart, an update or a clock change. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Reminder.arm(context);
    }
}
