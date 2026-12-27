package org.ledgerchat.app.near;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Random;
import org.junit.Test;

/** What the radio decides about distance, with people who walk away, come back and stand still at the border. */
public class ReachTest {
    private static final int ALL = 0;

    /** Reads {@code rssi} until it settles, with a phone that gives what it is asked for. How many times it changed. */
    private static int settle(Reach.Signal s, int rssi) {
        int changes = 0;
        for (int i = 0; i < 40; i++) {
            int way = s.read(rssi);
            if (way != 0) { changes++; s.now(way, true); }
        }
        return changes;
    }

    @Test public void theMasksAreThoseOfAndroid() {
        assertEquals(1, Reach.mask(Reach.NORMAL));
        assertEquals(2, Reach.mask(Reach.FAST));
        assertEquals(4, Reach.mask(Reach.LONG));
    }

    @Test public void aFarPhoneIsCalledAndNoiseIsNot() {
        assertTrue(Reach.heard(-97, Reach.NORMAL));
        assertFalse(Reach.heard(-101, Reach.NORMAL));
        assertTrue(Reach.heard(-106, Reach.LONG));
        assertFalse(Reach.heard(-111, Reach.LONG));
        assertTrue("127 says that it was not measured", Reach.heard(127, Reach.NORMAL));
    }

    @Test public void aPhoneThatComesNearerDoesNotWait() {
        assertTrue(Reach.nearer(-88, -96));
        assertFalse(Reach.nearer(-90, -96));
        assertFalse(Reach.nearer(127, -96));
        assertFalse(Reach.nearer(-60, 127));
    }

    @Test public void walkingAwayAndBack() {
        Reach.Signal s = new Reach.Signal(Reach.NORMAL, ALL);
        assertEquals(1, settle(s, -45));
        assertEquals(Reach.FAST, s.way());
        assertEquals(1, settle(s, -75));
        assertEquals(Reach.NORMAL, s.way());
        assertEquals(1, settle(s, -92));
        assertEquals(Reach.LONG, s.way());
        assertEquals("not yet", 0, settle(s, -80));
        assertEquals(1, settle(s, -70));
        assertEquals(Reach.NORMAL, s.way());
    }

    @Test public void itChangesBeforeTheSignalIsLost() {
        // From next to each other to the edge, 2 dB worse at each reading: LONG has to come while NORMAL is still understood.
        Reach.Signal s = new Reach.Signal(Reach.FAST, ALL);
        for (int rssi = -45; rssi >= -95; rssi -= 2) {
            int way = s.read(rssi);
            if (way != 0) s.now(way, true);
            if (s.way() == Reach.LONG) { assertTrue("at " + rssi, rssi >= -92); return; }
        }
        throw new AssertionError("it never changed");
    }

    @Test public void aWallIsBelievedAtOnce() {
        Reach.Signal s = new Reach.Signal(Reach.FAST, ALL);
        settle(s, -50);
        int readings = 0;
        while (s.way() != Reach.LONG) { int way = s.read(-95); if (way != 0) s.now(way, true); assertTrue(++readings <= 3); }
    }

    @Test public void atTheBorderItDoesNotGoFromOneToTheOther() {
        Random r = new Random(3);
        for (int middle : new int[] {-58, -68, -76, -86}) {
            Reach.Signal s = new Reach.Signal(Reach.NORMAL, ALL);
            int changes = 0;
            for (int i = 0; i < 600; i++) { // twenty minutes standing there, with a signal that moves 3 dB each way
                int way = s.read(middle + r.nextInt(7) - 3);
                if (way != 0) { changes++; s.now(way, true); }
            }
            assertTrue(changes + " changes at " + middle, changes <= 4);
        }
    }

    @Test public void whatAPhoneDoesNotHaveIsNotAskedFor() {
        Reach.Signal s = new Reach.Signal(Reach.NORMAL, Reach.mask(Reach.FAST) | Reach.mask(Reach.LONG));
        assertEquals(0, settle(s, -40) + settle(s, -99));
        assertEquals(Reach.NORMAL, s.way());
    }

    @Test public void whatTheOtherPhoneRefusesIsAskedOnce() {
        Reach.Signal s = new Reach.Signal(Reach.NORMAL, ALL);
        assertEquals(Reach.LONG, s.read(-95));
        s.now(Reach.NORMAL, true); // Android answers with the way it kept
        for (int i = 0; i < 50; i++) assertEquals(0, s.read(-95));
        assertEquals(1, settle(s, -45)); // the others go on
        assertEquals(Reach.FAST, s.way());
    }

    @Test public void aPhoneThatNeverAnswers() {
        Reach.Signal s = new Reach.Signal(Reach.NORMAL, ALL);
        int asked = 0;
        for (int i = 0; i < 100; i++) if (s.read(-95) != 0) asked++;
        assertEquals(1, asked);
    }

    @Test public void backToNormalIsAskedAgain() {
        Reach.Signal s = new Reach.Signal(Reach.LONG, ALL);
        assertEquals(Reach.NORMAL, s.read(-60));
        s.now(Reach.LONG, false);
        assertEquals(Reach.LONG, s.way());
        assertEquals(Reach.NORMAL, s.read(-60));
    }

    @Test public void theOtherPhoneMayChangeItToo() {
        Reach.Signal s = new Reach.Signal(Reach.NORMAL, ALL);
        s.now(Reach.LONG, true);
        assertEquals(Reach.LONG, s.way());
        assertEquals(0, settle(s, -90));
    }

    @Test public void lookingHardIsShort() {
        assertEquals(Reach.ALWAYS, Reach.search(false, 0, 1_000));
        assertEquals("a link still there needs its share of the radio", Reach.OFTEN, Reach.search(false, 1, 1_000));
        assertEquals(Reach.NOW_AND_THEN, Reach.search(false, 0, Reach.HUNT_MS));
        assertEquals(Reach.ALWAYS, Reach.search(true, 0, Reach.HUNT_MS));
        assertEquals(Reach.OFTEN, Reach.search(true, 2, Reach.HUNT_MS));
    }

    @Test public void hurryingLastsUntilAllIsSaid() {
        assertFalse(Reach.hurry(Reach.MUCH, Reach.NORMAL, false));
        assertTrue(Reach.hurry(Reach.MUCH + 1, Reach.NORMAL, false));
        assertTrue(Reach.hurry(1, Reach.FAST, true));
        assertFalse(Reach.hurry(0, Reach.FAST, true));
        assertFalse(Reach.hurry(500, Reach.LONG, true));
    }
}
