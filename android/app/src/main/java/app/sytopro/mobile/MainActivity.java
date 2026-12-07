package app.sytopro.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SytoFilesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
