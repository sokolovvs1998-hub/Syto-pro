package app.sytopro.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SytoBiometrics")
public final class SytoBiometricsPlugin extends Plugin {
    private SytoPrivacyGate gate() {
        return ((MainActivity) getActivity()).privacyGate();
    }

    private JSObject statusOf(SytoPrivacyGate gate) {
        return new JSObject().put("available", gate.available()).put("enabled", gate.enabled()).put("platform", "android");
    }

    @PluginMethod public void status(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            SytoPrivacyGate gate = gate();
            if (gate == null) { call.reject("Access protection unavailable"); return; }
            call.resolve(statusOf(gate));
        });
    }

    @PluginMethod public void setEnabled(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) { call.reject("Invalid access protection setting"); return; }
        getActivity().runOnUiThread(() -> {
            SytoPrivacyGate gate = gate();
            if (gate == null) { call.reject("Access protection unavailable"); return; }
            gate.changeEnabled(enabled, success -> {
                if (!success) { call.reject("Identity was not confirmed"); return; }
                call.resolve(statusOf(gate));
            });
        });
    }

    @PluginMethod public void authenticate(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            SytoPrivacyGate gate = gate();
            if (gate == null) { call.reject("Access protection unavailable"); return; }
            gate.authenticate(success -> call.resolve(new JSObject().put("authenticated", success)));
        });
    }
}
