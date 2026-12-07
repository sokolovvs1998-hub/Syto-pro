package app.sytopro.mobile;

import static org.junit.Assert.assertFalse;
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
}
