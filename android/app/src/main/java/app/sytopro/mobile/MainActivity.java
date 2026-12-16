package app.sytopro.mobile;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private SytoPrivacyGate privacyGate;
    SytoPrivacyGate privacyGate() { return privacyGate; }

    @Override protected void onPause() {
        if (privacyGate != null) privacyGate.pause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (privacyGate != null) privacyGate.resume();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SytoFilesPlugin.class);
        registerPlugin(SytoNotificationsPlugin.class);
        registerPlugin(SytoBiometricsPlugin.class);
        HealthRegistration.register(this);
        super.onCreate(savedInstanceState);
        privacyGate = new SytoPrivacyGate(this);
        // Android cancels alarms on force-stop; restore local opt-in schedules on next launch.
        try { SytoReminderReceiver.restore(this); }
        catch (RuntimeException error) { android.util.Log.w("SytoReminders", "Could not restore schedules", error); }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            private boolean pending = false;
            @Override
            public void handleOnBackPressed() {
                if (pending || isFinishing() || isDestroyed()) return;
                if (privacyGate != null && privacyGate.locked()) { moveTaskToBack(true); return; }
                if (getBridge() == null || getBridge().getWebView() == null) return;
                pending = true;
                getBridge().getWebView().evaluateJavascript(
                    "(typeof window.SytoHandleBack === 'function') ? window.SytoHandleBack() : null",
                    result -> {
                        pending = false;
                        // Only a confirmed root screen may send the app to the background.
                        if ("false".equals(result) && !isFinishing() && !isDestroyed()) {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }
}
