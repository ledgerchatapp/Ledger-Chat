package org.ledgerchat.app.near;

/**
 * What the radio decides about distance: how weak a phone is still called, which way of sending a link uses, how hard to
 * look for others and when to talk as often as it can. Nothing of Android is here, so all of it is tested on its own.
 *
 * Bluetooth LE has three ways of sending. FAST takes half the time and reaches less. LONG says every bit eight times: it
 * carries much less and is still understood where the others are lost. A link changes from one to another as people walk.
 */
final class Reach {
    private Reach() {}

    /** The numbers Android gives them: BluetoothDevice.PHY_LE_1M, PHY_LE_2M and PHY_LE_CODED. */
    static final int NORMAL = 1, FAST = 2, LONG = 3;
    /** How hard to look, with the numbers of ScanSettings: SCAN_MODE_LOW_POWER, _BALANCED and _LOW_LATENCY. */
    static final int NOW_AND_THEN = 0, OFTEN = 1, ALWAYS = 2;

    /** Below these a call almost never gets through, in dBm. LONG is understood from further away. */
    static final int WEAKEST = -100, WEAKEST_LONG = -110;
    /** So much stronger than when a call failed, it is worth calling again without waiting. */
    static final int NEARER = 8;
    /** After a link is lost, how long to look for that phone with all it has. */
    static final long HUNT_MS = 45_000;
    static final int MUCH = 8;

    /** The bit of a way in the masks of Android: 1, 2 and 4. */
    static int mask(int way) { return 1 << (way - 1); }

    static boolean known(int rssi) { return rssi < 20 && rssi > -128; }
    static boolean heard(int rssi, int way) { return !known(rssi) || rssi >= (way == LONG ? WEAKEST_LONG : WEAKEST); }
    static boolean nearer(int rssi, int failedAt) { return known(rssi) && known(failedAt) && rssi >= failedAt + NEARER; }

    /** Looking costs battery: all of it is only for when somebody has just gone, or when the person is waiting for the first one. */
    static int search(boolean looking, int links, long sinceLost) {
        if (sinceLost < HUNT_MS || looking) return links == 0 ? ALWAYS : OFTEN;
        return NOW_AND_THEN;
    }

    /** Talk as often as it can: only with much to say, until all is said, and never on LONG, where one write lasts longer than the pause. */
    static boolean hurry(int queued, int way, boolean now) { return way != LONG && queued > (now ? 0 : MUCH); }

    /**
     * The signal of one link and the way it should be using. It believes at once that a phone goes away and slowly that it
     * comes back, and the changes have room between them, so that a link at the border does not go from one to the other.
     */
    static final class Signal {
        private static final double LOSES = 0.6, GAINS = 0.2;
        private static final double TO_LONG = -86, FROM_LONG = -76, TO_FAST = -58, FROM_FAST = -68;
        /** Readings to wait for an answer. Some phones never give one when nothing changed. */
        private static final int PATIENCE = 4;

        private int way, cannot, asked = 0, waited = 0;
        private double level = 0;
        private boolean any = false;

        /** {@code cannot}: the ways this phone does not have, as a mask. */
        Signal(int way, int cannot) { this.way = way; this.cannot = cannot & ~mask(NORMAL); }

        int way() { return way; }
        /** Rounded, for the log. 0 when nothing has been read. */
        int level() { return any ? (int) Math.round(level) : 0; }

        /** A reading. Answers the way to ask Android for, or 0 to go on as it is. */
        int read(int rssi) {
            if (!known(rssi)) return 0;
            level = any ? level + (rssi - level) * (rssi < level ? LOSES : GAINS) : rssi;
            any = true;
            if (asked != 0) {
                if (++waited < PATIENCE) return 0;
                refuse(asked);
            }
            int want = wanted();
            if ((cannot & mask(want)) != 0) want = NORMAL;
            if (want == way) return 0;
            asked = want;
            waited = 0;
            return want;
        }
        private int wanted() {
            if (level <= TO_LONG) return LONG;
            if (way == LONG) return level >= FROM_LONG ? NORMAL : LONG;
            if (level >= TO_FAST) return FAST;
            return way == FAST && level > FROM_FAST ? FAST : NORMAL;
        }
        /** The way the link has now. What was asked and is not this is not asked again: the other phone does not have it. */
        void now(int way, boolean worked) {
            if (asked != 0 && (!worked || way != asked)) refuse(asked);
            asked = 0;
            if (worked && way >= NORMAL && way <= LONG) this.way = way;
        }
        /** All phones have NORMAL: that one is asked for again. */
        private void refuse(int what) { cannot |= mask(what) & ~mask(NORMAL); asked = 0; }
    }
}
