package app.sytopro.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.annotation.NonNull;

/** A local UI access lock, not a database encryption layer. */
final class SytoPrivacyGate {
    private static final int AUTH = BiometricManager.Authenticators.BIOMETRIC_STRONG |
            BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    private final MainActivity activity;
    private final SharedPreferences prefs;
    private LinearLayout cover;
    private TextView message;
    private Button unlock;
    private boolean enabled, locked, resumed, prompting;
    private long revealDeadline;

    interface Result { void done(boolean success); }

    SytoPrivacyGate(MainActivity activity) {
        this.activity = activity;
        prefs = activity.getSharedPreferences("syto_privacy_gate_v1", Context.MODE_PRIVATE);
        enabled = prefs.getBoolean("enabled", false);
        resumed = false;
        secureWindow();
        if (enabled) lock();
    }

    boolean enabled() { return enabled; }
    boolean locked() { return locked; }
    boolean available() {
        return Build.VERSION.SDK_INT >= 30 &&
                BiometricManager.from(activity).canAuthenticate(AUTH) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private void secureWindow() {
        if (enabled) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void lock() {
        if (!enabled) return;
        locked = true;
        if (activity.getBridge() != null && activity.getBridge().getWebView() != null)
            activity.getBridge().getWebView().setVisibility(View.INVISIBLE);
        if (cover != null) return;
        cover = new LinearLayout(activity);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.CENTER);
        cover.setBackgroundColor(Color.rgb(246, 246, 242));
        cover.setClickable(true);
        cover.setFocusableInTouchMode(true);
        cover.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        int pad = Math.round(24 * activity.getResources().getDisplayMetrics().density);
        cover.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(activity);
        title.setText("СЫТО PRO");
        title.setTextSize(28);
        title.setTextColor(Color.rgb(25, 33, 30));
        title.setGravity(Gravity.CENTER);
        cover.addView(title);
        message = new TextView(activity);
        message.setText("Дневник защищён. Подтвердите личность на устройстве.");
        message.setTextSize(16);
        message.setTextColor(Color.rgb(54, 62, 59));
        message.setGravity(Gravity.CENTER);
        message.setPadding(0, pad, 0, pad);
        cover.addView(message);
        unlock = new Button(activity);
        unlock.setText("Разблокировать");
        cover.addView(unlock);
        unlock.setOnClickListener(v -> authenticate(success -> {
            if (success) revealAfterAuthentication();
            else if (message != null) message.setText("Доступ не подтверждён. Повторите попытку или проверьте блокировку экрана телефона.");
        }));
        activity.addContentView(cover, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        cover.requestFocus();
    }

    private void reveal() {
        locked = false;
        if (cover != null) {
            if (cover.getParent() instanceof ViewGroup) ((ViewGroup) cover.getParent()).removeView(cover);
            cover = null;
            message = null;
            unlock = null;
        }
        if (activity.getBridge() != null && activity.getBridge().getWebView() != null)
            activity.getBridge().getWebView().setVisibility(View.VISIBLE);
    }

    private void revealAfterAuthentication() {
        if (resumed) reveal();
        else revealDeadline = SystemClock.elapsedRealtime() + 3000;
    }

    void pause() {
        resumed = false;
        revealDeadline = 0;
        if (enabled) lock();
    }

    void resume() {
        resumed = true;
        if (enabled && locked) {
            if (revealDeadline > SystemClock.elapsedRealtime()) reveal();
            else lock();
        }
        revealDeadline = 0;
    }

    void changeEnabled(boolean next, Result result) {
        if (!resumed || locked || prompting) { result.done(false); return; }
        if (next == enabled) { result.done(true); return; }
        authenticate(success -> {
            if (!success) { result.done(false); return; }
            if (!prefs.edit().putBoolean("enabled", next).commit()) {
                result.done(false); return;
            }
            enabled = next;
            secureWindow();
            if (enabled && !resumed) { lock(); revealAfterAuthentication(); } else reveal();
            result.done(true);
        });
    }

    void authenticate(Result result) {
        if (!resumed || prompting || !available() || activity.isFinishing() || activity.isDestroyed()) {
            result.done(false);
            return;
        }
        prompting = true;
        if (unlock != null) unlock.setEnabled(false);
        Result finish = success -> {
            prompting = false;
            if (unlock != null) unlock.setEnabled(true);
            result.done(success);
        };
        try {
            BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity),
                    new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult auth) {
                    finish.done(true);
                }
                @Override public void onAuthenticationError(int code, @NonNull CharSequence error) {
                    finish.done(false);
                }
            });
            prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("СЫТО PRO")
                    .setSubtitle("Подтвердите доступ к дневнику")
                    .setAllowedAuthenticators(AUTH)
                    .build());
        } catch (RuntimeException error) { finish.done(false); }
    }
}
