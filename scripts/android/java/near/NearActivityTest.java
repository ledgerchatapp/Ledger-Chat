package org.ledgerchat.app.near;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.Manifest;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.os.Looper;
import android.widget.TextView;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.ledgerchat.app.R;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowDialog;

/**
 * The screen that turns Nearby on is transparent: with no question on it, it is a window that nobody sees and that takes
 * every touch. Android makes it again when the phone turns, goes dark or changes its letter size.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {30, 34})
public final class NearActivityTest {
    private static final String[] ASKED = {Manifest.permission.BLUETOOTH_SCAN};

    private static AlertDialog question() {
        shadowOf(Looper.getMainLooper()).idle();
        return (AlertDialog) ShadowDialog.getLatestDialog();
    }
    private static String words(AlertDialog d) { return ((TextView) d.findViewById(android.R.id.message)).getText().toString(); }
    private static void yes(AlertDialog d) { d.getButton(DialogInterface.BUTTON_POSITIVE).performClick(); shadowOf(Looper.getMainLooper()).idle(); }

    @Test public void theFirstQuestionIsStillThereWhenThePhoneTurns() {
        ActivityController<NearActivity> c = Robolectric.buildActivity(NearActivity.class).setup();
        assertEquals(c.get().getString(R.string.near_text), words(question()));
        c.recreate();
        assertTrue(question().isShowing());
        assertEquals(c.get().getString(R.string.near_text), words(question()));
    }

    @Test public void whatToDoWithoutThePermissionIsStillThereWhenThePhoneTurns() {
        ActivityController<NearActivity> c = Robolectric.buildActivity(NearActivity.class).setup();
        yes(question());
        c.get().onRequestPermissionsResult(1, ASKED, new int[] {PackageManager.PERMISSION_DENIED});
        AlertDialog before = question();
        assertEquals(c.get().getString(R.string.near_denied), words(before));
        c.recreate();
        AlertDialog after = question();
        assertNotSame("the new window asked nothing: nobody saw it, and it took every touch", before, after);
        assertTrue(after.isShowing());
        assertFalse("the old question goes with its window", before.isShowing());
        assertEquals(c.get().getString(R.string.near_denied), words(after));
    }

    @Test public void whileAndroidAsksNothingOfOursIsAskedAgain() {
        ActivityController<NearActivity> c = Robolectric.buildActivity(NearActivity.class).setup();
        yes(question());
        c.recreate();
        assertFalse(question().isShowing());
        c.get().onRequestPermissionsResult(1, ASKED, new int[] {PackageManager.PERMISSION_DENIED});
        assertEquals(c.get().getString(R.string.near_denied), words(question()));
    }
}
