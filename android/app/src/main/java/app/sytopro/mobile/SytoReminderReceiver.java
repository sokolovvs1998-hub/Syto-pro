package app.sytopro.mobile;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.Calendar;

/** Local, inexact daily reminders. No network or exact-alarm permission. */
public final class SytoReminderReceiver extends BroadcastReceiver {
    static final String ACTION = "app.sytopro.mobile.DAILY_REMINDER";
    static final String CHANNEL = "syto_daily_reminders";
    static final String[] KINDS = {"nutrition", "water", "training", "recovery"};
    private static final String[] LABELS = {"Дневник питания", "Вода", "Тренировки", "Восстановление"};

    static int index(String kind) {
        for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(kind)) return i;
        return -1;
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("syto_daily_reminders_v1", Context.MODE_PRIVATE);
    }

    static int saved(Context c, String kind) {
        int value = prefs(c).getInt(kind, -1);
        return value >= 0 && value < 1440 ? value : -1;
    }

    static NotificationManager manager(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Ежедневные напоминания", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Локальные напоминания СЫТО PRO");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            nm.createNotificationChannel(channel);
        }
        return nm;
    }

    static boolean allowed(Context c) {
        NotificationManager nm = manager(c);
        return nm.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 ||
                nm.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static long nextTime(Calendar now, int minutes) {
        if (minutes < 0 || minutes >= 1440) throw new IllegalArgumentException("Invalid time");
        Calendar next = (Calendar) now.clone();
        next.set(Calendar.HOUR_OF_DAY, minutes / 60);
        next.set(Calendar.MINUTE, minutes % 60);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= now.getTimeInMillis()) {
            next.add(Calendar.DAY_OF_YEAR, 1);
            next.set(Calendar.HOUR_OF_DAY, minutes / 60);
            next.set(Calendar.MINUTE, minutes % 60);
        }
        return next.getTimeInMillis();
    }

    private static PendingIntent alarm(Context c, String kind, int minutes, int flags) {
        Intent intent = new Intent(c, SytoReminderReceiver.class).setAction(ACTION)
                .putExtra("kind", kind).putExtra("minutes", minutes);
        return PendingIntent.getBroadcast(c, 7300 + index(kind), intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void arm(Context c, String kind, int minutes) {
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, nextTime(Calendar.getInstance(), minutes),
                alarm(c, kind, minutes, PendingIntent.FLAG_UPDATE_CURRENT));
    }

    static synchronized void save(Context c, String kind, int minutes) {
        if (index(kind) < 0 || minutes < 0 || minutes >= 1440) throw new IllegalArgumentException("Invalid reminder");
        if (!allowed(c)) throw new IllegalStateException("Notifications disabled");
        int previous = saved(c, kind);
        if (!prefs(c).edit().putInt(kind, minutes).commit()) throw new IllegalStateException("Could not save reminder");
        try {
            arm(c, kind, minutes);
        } catch (RuntimeException error) {
            if (previous < 0) prefs(c).edit().remove(kind).commit();
            else prefs(c).edit().putInt(kind, previous).commit();
            throw error;
        }
    }

    static synchronized void cancel(Context c, String kind) {
        if (index(kind) < 0) throw new IllegalArgumentException("Invalid reminder");
        if (!prefs(c).edit().remove(kind).commit()) throw new IllegalStateException("Could not remove reminder");
        PendingIntent pending = alarm(c, kind, -1, PendingIntent.FLAG_NO_CREATE);
        if (pending != null) {
            c.getSystemService(AlarmManager.class).cancel(pending);
            pending.cancel();
        }
        manager(c).cancel(7300 + index(kind));
    }

    static synchronized void restore(Context c) {
        for (String kind : KINDS) {
            int minutes = saved(c, kind);
            if (minutes >= 0) arm(c, kind, minutes);
        }
    }

    private static synchronized void deliver(Context c, Intent intent) {
        String kind = intent.getStringExtra("kind");
        int index = index(kind), minutes = intent.getIntExtra("minutes", -1);
        if (index < 0 || minutes < 0 || saved(c, kind) != minutes) return;
        arm(c, kind, minutes);
        if (!allowed(c)) return;
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent launch = PendingIntent.getActivity(c, 7400 + index, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        Notification notification = builder.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("СЫТО PRO · " + LABELS[index])
                .setContentText("Откройте приложение, если сейчас удобно.")
                .setContentIntent(launch).setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE).build();
        manager(c).notify(7300 + index, notification);
    }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        try {
            if (ACTION.equals(action)) deliver(context, intent);
            else if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                    || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) restore(context);
        } catch (RuntimeException error) {
            android.util.Log.w("SytoReminders", "Local reminder unavailable", error);
        }
    }
}
