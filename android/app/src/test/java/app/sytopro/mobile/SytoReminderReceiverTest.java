package app.sytopro.mobile;

import org.junit.Test;
import java.util.Calendar;
import java.util.TimeZone;
import static org.junit.Assert.*;

public class SytoReminderReceiverTest {
    private Calendar time(String zone, int y, int month, int day, int hour, int minute) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone(zone));
        c.clear();
        c.set(y, month - 1, day, hour, minute, 0);
        return c;
    }

    @Test public void selectsNextLocalOccurrence() {
        Calendar now = time("Europe/Moscow", 2026, 12, 16, 12, 30);
        long before = now.getTimeInMillis();
        assertEquals(time("Europe/Moscow", 2026, 12, 16, 18, 0).getTimeInMillis(),
                SytoReminderReceiver.nextTime(now, 1080));
        assertEquals(time("Europe/Moscow", 2026, 12, 17, 12, 30).getTimeInMillis(),
                SytoReminderReceiver.nextTime(now, 750));
        assertEquals(time("Europe/Moscow", 2026, 12, 17, 0, 0).getTimeInMillis(),
                SytoReminderReceiver.nextTime(now, 0));
        assertEquals(before, now.getTimeInMillis());
    }

    @Test public void usesWallClockAcrossDaylightSavingChange() {
        Calendar now = time("America/New_York", 2026, 3, 7, 21, 0);
        assertEquals(time("America/New_York", 2026, 3, 8, 18, 0).getTimeInMillis(),
                SytoReminderReceiver.nextTime(now, 1080));
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsInvalidTime() {
        SytoReminderReceiver.nextTime(Calendar.getInstance(), 1440);
    }
}
