package app.sytopro.mobile;

import android.app.Activity;
import android.os.Bundle;
import android.app.AlertDialog;

public final class HealthRationaleActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        new AlertDialog.Builder(this)
            .setTitle("Данные здоровья в СЫТО PRO")
            .setMessage("Приложение читает только выбранные показатели. После просмотра вы сами подтверждаете сохранение. Записи хранятся на устройстве. Доступ можно отозвать в Health Connect; импортированные записи можно удалить в СЫТО PRO.")
            .setPositiveButton("Закрыть", (dialog, button) -> finish())
            .setOnCancelListener(dialog -> finish())
            .show();
    }
}
