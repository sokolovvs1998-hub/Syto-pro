package app.sytopro.mobile;

final class BackupFile {
    private BackupFile() {}

    static boolean validName(String value) {
        return value != null && value.matches("[A-Za-z0-9._-]{1,115}\\.json")
            && !value.startsWith(".");
    }
    static String mimeType(String name, String encoding) {
        if (validName(name) && encoding == null) return "application/json";
        if (name == null || name.startsWith(".") || !name.matches("[A-Za-z0-9._-]{1,115}\\.(csv|pdf)")) return null;
        if (name.endsWith(".pdf")) return "base64".equals(encoding) ? "application/pdf" : null;
        return encoding == null ? "text/csv" : null;
    }
}
