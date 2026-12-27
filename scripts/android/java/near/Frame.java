package org.ledgerchat.app.near;

import java.nio.ByteBuffer;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * What two phones say to each other (docs/protocol/NEARBY_SPEC.md §4). Four kinds, each with one way to write it:
 * anything else is refused. Nothing here names a person, and a note is closed before it reaches this code.
 */
final class Frame {
    static final byte HELLO = 1, HAVE = 2, WANT = 3, CARRY = 4;
    static final int VERSION = 1;
    /** A closed note of Ledger Zero: always this long, starting with its version and kind. */
    static final int NOTE = 362;
    static final int MAX_IDS = 60;
    static final int MAX = 1 + 8 * MAX_IDS;
    static final int CARRY_LEN = 1 + 4 + 8 + NOTE;
    /** Leading zero bits a note has to show: a phone finds them in a moment, and it ties the note to its last minute. */
    static final int STAMP_BITS = 16;

    final byte kind;
    /** HELLO: the number this phone chose for this run. */
    long boot;
    /** HAVE and WANT. */
    long[] ids;
    /** CARRY. */
    Note note;

    private Frame(byte kind) { this.kind = kind; }

    /** A closed note with what the mesh needs to carry it. */
    static final class Note {
        final byte[] sealed;
        /** Minutes since 1970. */
        final int until;
        final long stamp;
        final long id;

        Note(byte[] sealed, int until, long stamp) {
            this.sealed = sealed; this.until = until; this.stamp = stamp;
            this.id = ByteBuffer.wrap(digest(sealed, until, stamp)).getLong(8);
        }
        /** The eight bytes only the person it is for can recognise. */
        long hint() { return ByteBuffer.wrap(sealed, 2, 8).getLong(); }
        boolean stamped() { return zeros(digest(sealed, until, stamp)) >= STAMP_BITS; }
    }

    static byte[] hello(long boot) { return ByteBuffer.allocate(10).put(HELLO).put((byte) VERSION).putLong(boot).array(); }

    static byte[] ids(byte kind, long[] ids, int from, int count) {
        ByteBuffer b = ByteBuffer.allocate(1 + 8 * count).put(kind);
        for (int i = 0; i < count; i++) b.putLong(ids[from + i]);
        return b.array();
    }

    static byte[] carry(Note n) {
        return ByteBuffer.allocate(CARRY_LEN).put(CARRY).putInt(n.until).putLong(n.stamp).put(n.sealed).array();
    }

    /** The frame, or null when it is not exactly one of ours. Never throws. */
    static Frame read(byte[] b) {
        if (b == null || b.length < 1 || b.length > MAX) return null;
        ByteBuffer in = ByteBuffer.wrap(b);
        Frame f = new Frame(in.get());
        switch (f.kind) {
            case HELLO:
                if (b.length != 10 || in.get() != VERSION) return null;
                f.boot = in.getLong();
                return f;
            case HAVE:
            case WANT:
                int n = (b.length - 1) / 8;
                if (n == 0 || (b.length - 1) % 8 != 0) return null;
                f.ids = new long[n];
                for (int i = 0; i < n; i++) f.ids[i] = in.getLong();
                return f;
            case CARRY:
                if (b.length != CARRY_LEN) return null;
                int until = in.getInt();
                long stamp = in.getLong();
                byte[] sealed = new byte[NOTE];
                in.get(sealed);
                if (!isNote(sealed)) return null;
                f.note = new Note(sealed, until, stamp);
                return f;
            default:
                return null;
        }
    }

    static boolean isNote(byte[] sealed) { return sealed != null && sealed.length == NOTE && sealed[0] == 1 && sealed[1] == 3; }

    /** Finds the stamp of a note of ours. */
    static Note stamp(byte[] sealed, int until, long from) {
        byte[] head = ByteBuffer.allocate(NOTE + 4).put(sealed).putInt(until).array();
        byte[] tail = new byte[8];
        MessageDigest begun = sha256();
        begun.update(head);
        for (long s = from; ; s++) {
            MessageDigest d;
            // From where the part that does not change ends: about four times faster, on the phones whose library can copy it.
            try { d = (MessageDigest) begun.clone(); } catch (CloneNotSupportedException e) { d = sha256(); d.update(head); }
            ByteBuffer.wrap(tail).putLong(s);
            if (zeros(d.digest(tail)) >= STAMP_BITS) return new Note(sealed, until, s);
        }
    }

    private static byte[] digest(byte[] sealed, int until, long stamp) {
        MessageDigest d = sha256();
        d.update(sealed);
        return d.digest(ByteBuffer.allocate(12).putInt(until).putLong(stamp).array());
    }

    static int zeros(byte[] hash) {
        int n = 0;
        for (byte b : hash) {
            if (b == 0) { n += 8; continue; }
            return n + Integer.numberOfLeadingZeros(b & 0xff) - 24;
        }
        return n;
    }

    private static MessageDigest sha256() {
        try { return MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
