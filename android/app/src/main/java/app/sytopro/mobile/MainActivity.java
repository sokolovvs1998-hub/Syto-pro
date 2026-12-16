package app.sytopro.mobile;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SytoFilesPlugin.class);
        registerPlugin(SytoNotificationsPlugin.class);
        HealthRegistration.register(this);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            private boolean pending = false;
            @Override
            public void handleOnBackPressed() {
                if (pending || isFinishing() || isDestroyed()) return;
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
