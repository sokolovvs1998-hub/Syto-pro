package app.sytopro.mobile;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "SytoFiles")
public class SytoFilesPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name", "syto-backup.json");
        String contents = call.getString("contents");
        if (!BackupFile.validName(name) || contents == null || contents.length() > 100_000_000) {
            call.reject("Invalid backup");
            return;
        }
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("application/json");
        picker.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, picker, "writeBackup");
    }

    @ActivityCallback
    private void writeBackup(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null ||
                result.getData().getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        var uri = result.getData().getData();
        getBridge().execute(() -> {
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("Unable to open document");
                output.write(call.getString("contents").getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException error) {
                call.reject("Could not save backup", error);
                return;
            }
            call.resolve();
        });
    }
}
