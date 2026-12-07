package app.sytopro.mobile;

final class BackupFile {
    private BackupFile() {}

    static boolean validName(String value) {
        return value != null && value.matches("[A-Za-z0-9._-]{1,115}\\.json")
            && !value.startsWith(".");
    }
}
