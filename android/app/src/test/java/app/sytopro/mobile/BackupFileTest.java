package app.sytopro.mobile;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import org.junit.Test;

public class BackupFileTest {
    @Test
    public void acceptsTheSameBackupNameAsTheBrowser() {
        assertTrue(BackupFile.validName("syto-backup-2026-12-07.json"));
        assertTrue(BackupFile.validName("syto-01-2026-12-07.json"));
    }

    @Test
    public void rejectsPathsAndUnsupportedExtensions() {
        assertFalse(BackupFile.validName("../backup.json"));
        assertFalse(BackupFile.validName("syto-backup.jpg"));
        assertFalse(BackupFile.validName(null));
    }
    @Test
    public void reportFormatsAcceptOnlyExpectedEncodingAndSafeNames() {
        assertEquals("text/csv", BackupFile.mimeType("syto-report.csv", null));
        assertEquals("application/pdf", BackupFile.mimeType("syto-report.pdf", "base64"));
        assertNull(BackupFile.mimeType("../report.pdf", "base64"));
        assertNull(BackupFile.mimeType("report.pdf", null));
        assertNull(BackupFile.mimeType("report.csv", "base64"));
    }
}
