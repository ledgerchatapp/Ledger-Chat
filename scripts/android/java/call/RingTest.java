package org.ledgerchat.app.call;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.ledgerchat.app.R;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;

/** The alert of a call that Chrome hands over: drawn as a call, one at a time, and gone when it is over. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {28, 30, 34})
public final class RingTest {
    private static final String TAG = "p#https://ledgerchat.org#0ledger-wake-call";
    private Context c;
    private NotificationManager m;

    @Before public void start() { c = RuntimeEnvironment.getApplication(); m = c.getSystemService(NotificationManager.class); m.createNotificationChannel(new NotificationChannel("web", "Web", NotificationManager.IMPORTANCE_DEFAULT)); }
    @After public void end() { Ring.over(TAG); }

    private PendingIntent tap(String what) { return PendingIntent.getBroadcast(c, what.hashCode(), new Intent(what), PendingIntent.FLAG_IMMUTABLE); }
    /** As Chrome makes it from what the worker asks for. */
    private Notification alert(String who, String what, boolean rings) {
        Notification.Builder b = new Notification.Builder(c, "web").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(who).setContentText(what).setContentIntent(tap("OPEN"));
        if (rings) b.addAction(new Notification.Action.Builder(null, "Answer", tap("ANSWER")).build()).addAction(new Notification.Action.Builder(null, "Decline", tap("DECLINE")).build());
        return b.build();
    }
    private Notification shown() { return shadowOf(m).getNotification(TAG, 7); }
    private List<String> sent() { List<String> l = new ArrayList<>(); for (Intent i : shadowOf(RuntimeEnvironment.getApplication()).getBroadcastIntents()) l.add(i.getAction()); return l; }
    private static Button button(View v, String text) {
        if (v instanceof Button && text.contentEquals(((Button) v).getText())) return (Button) v;
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) { Button b = button(((ViewGroup) v).getChildAt(i), text); if (b != null) return b; }
        return null;
    }
    private ActivityController<CallActivity> screen() { return Robolectric.buildActivity(CallActivity.class, new Intent(c, CallActivity.class)).setup(); }

    @Test public void aCallRingsOverTheLockWithTheSoundOfThePhone() {
        assertTrue(Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true)));
        Notification n = shown();
        assertNotNull(n);
        assertEquals(Ring.CHANNEL, n.getChannelId());
        assertEquals(Notification.CATEGORY_CALL, n.category);
        assertNotNull("without it Android refuses the style of a call", n.fullScreenIntent);
        assertTrue("it goes round", (n.flags & Notification.FLAG_INSISTENT) != 0);
        assertTrue("it cannot be swiped away by mistake", (n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        assertEquals("it goes quiet by itself if nobody says that it is over", Ring.LONGEST_MS, n.getTimeoutAfter());
        NotificationChannel ch = m.getNotificationChannel(Ring.CHANNEL);
        assertEquals(NotificationManager.IMPORTANCE_HIGH, ch.getImportance());
        assertEquals(AudioAttributes.USAGE_NOTIFICATION_RINGTONE, ch.getAudioAttributes().getUsage());
        assertNotNull(ch.getSound());
    }

    @Test public void anythingElseIsDrawnAsAlways() {
        assertFalse(Ring.draw(c, "p#https://ledgerchat.org#0ledger-msg:0xaa", 7, alert("Ana", "Wrote to you", true)));
        assertFalse("a missed call does not ring", Ring.draw(c, TAG, 7, alert("Ana", "Missed call", false)));
        assertFalse(Ring.draw(c, null, 7, alert("Ana", "", true)));
        assertFalse(Ring.draw(c, TAG, 7, null));
        assertNull(shown());
    }

    @Test public void theWorkerSaysItAgainAndItIsOneCall() {
        assertTrue(Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true)));
        Notification first = shown();
        assertTrue(Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true)));
        assertEquals("the ring would begin again", first, shown());
        assertTrue(Ring.draw(c, TAG, 7, alert("Bea", "Incoming call", true)));
        assertEquals("Bea", shown().extras.getCharSequence(Notification.EXTRA_TITLE).toString());
    }

    @Test public void theyHangUpAndTheScreenGoesAway() {
        Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true));
        CallActivity a = screen().get();
        assertFalse(a.isFinishing());
        assertFalse("its place is for the missed call", Ring.draw(c, TAG, 7, alert("Ana", "Missed call", false)));
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(a.isFinishing());
        assertNull(Ring.now());
    }

    @Test public void declineTellsTheWorkerAndNothingIsLeft() {
        Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true));
        CallActivity a = screen().get();
        button(a.getWindow().getDecorView(), c.getString(R.string.call_decline)).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(Collections.singletonList("DECLINE"), sent());
        assertNull(shown());
        assertTrue(a.isFinishing());
    }

    @Test public void answerWithThePhoneOpenGoesStraightIn() {
        Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true));
        shadowOf(c.getSystemService(android.app.KeyguardManager.class)).setKeyguardLocked(false);
        CallActivity a = screen().get();
        button(a.getWindow().getDecorView(), c.getString(R.string.call_answer)).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(Collections.singletonList("ANSWER"), sent());
        assertTrue(a.isFinishing());
    }

    @Test public void itIsOverBeforeTheScreenOpens() {
        assertTrue(screen().get().isFinishing());
    }

    @Test public void androidClosedTheAppMeanwhileAndTheAlertStillAnswers() {
        Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true));
        Intent said = Ring.now().in(new Intent(c, CallActivity.class));
        Ring.over(TAG); // what was in memory is gone; the alert is still on the screen
        CallActivity a = Robolectric.buildActivity(CallActivity.class, said).setup().get();
        assertFalse(a.isFinishing());
        button(a.getWindow().getDecorView(), c.getString(R.string.call_decline)).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(Collections.singletonList("DECLINE"), sent());
    }

    @Test public void thePersonSilencedTheCallsOfThisApp() {
        NotificationChannel off = new NotificationChannel(Ring.CHANNEL, "Calls", NotificationManager.IMPORTANCE_NONE);
        m.createNotificationChannel(off);
        assertTrue("and it is not said another way", Ring.draw(c, TAG, 7, alert("Ana", "Incoming call", true)));
        assertNull(shown());
    }
}
