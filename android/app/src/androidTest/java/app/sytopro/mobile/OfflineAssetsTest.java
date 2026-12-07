package app.sytopro.mobile;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class OfflineAssetsTest {
    @Test
    public void applicationContainsBothLanguagesForOfflineOcr() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("app.sytopro.mobile", context.getPackageName());
        for (String file : new String[] {
            "public/index.html",
            "public/vendor/ocr/lang/rus.traineddata.gz",
            "public/vendor/ocr/lang/eng.traineddata.gz",
            "public/catalog/sr28.json.gz"
        }) {
            try (var contents = context.getAssets().open(file)) {
                assertTrue(contents.read() != -1);
            }
        }
    }
}
