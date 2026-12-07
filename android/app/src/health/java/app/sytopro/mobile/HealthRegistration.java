package app.sytopro.mobile;

import android.os.Build;

final class HealthRegistration {
    static void register(MainActivity app) {
        if (Build.VERSION.SDK_INT >= 28) app.registerPlugin(SytoHealthConnectPlugin.class);
    }
}
