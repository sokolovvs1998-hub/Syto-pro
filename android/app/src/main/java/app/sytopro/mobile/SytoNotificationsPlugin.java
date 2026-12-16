package app.sytopro.mobile;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "SytoNotifications", permissions = {
        @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public final class SytoNotificationsPlugin extends Plugin {
    private JSObject snapshot() {
        JSArray reminders = new JSArray();
        for (String kind : SytoReminderReceiver.KINDS) {
            int value = SytoReminderReceiver.saved(getContext(), kind);
            if (value >= 0) reminders.put(new JSObject().put("kind", kind).put("minutes", value));
        }
        return new JSObject().put("allowed", SytoReminderReceiver.allowed(getContext())).put("reminders", reminders);
    }

    @PluginMethod public void status(PluginCall call) {
        try { call.resolve(snapshot()); }
        catch (RuntimeException e) { call.reject("Reminder status unavailable", e); }
    }

    @PluginMethod public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "permissionResult");
        } else permissionResult(call);
    }

    @PermissionCallback private void permissionResult(PluginCall call) {
        if (call == null) return;
        try { call.resolve(snapshot()); }
        catch (RuntimeException e) { call.reject("Reminder permission unavailable", e); }
    }

    @PluginMethod public void schedule(PluginCall call) {
        String kind = call.getString("kind", "");
        Integer minutes = call.getInt("minutes");
        if (minutes == null) { call.reject("Invalid reminder time"); return; }
        try {
            SytoReminderReceiver.save(getContext(), kind, minutes);
            call.resolve(snapshot());
        } catch (RuntimeException e) { call.reject("Could not schedule reminder", e); }
    }

    @PluginMethod public void cancel(PluginCall call) {
        try {
            SytoReminderReceiver.cancel(getContext(), call.getString("kind", ""));
            call.resolve(snapshot());
        } catch (RuntimeException e) { call.reject("Could not cancel reminder", e); }
    }
}
