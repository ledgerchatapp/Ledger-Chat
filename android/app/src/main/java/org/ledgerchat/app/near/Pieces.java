package org.ledgerchat.app.near;

import java.util.Arrays;

/**
 * Cuts a frame into writes that fit the link, and puts them back. The first byte of each write says whether it is the
 * first (0x80), whether it is the last (0x40) and its number, so a write that is lost ends that frame and no other.
 */
final class Pieces {
    private Pieces() {}

    /** {@code room}: bytes that fit in one write, its first byte included. */
    static byte[][] cut(byte[] frame, int room) {
        int body = Math.min(room, 512) - 1;
        int n = (frame.length + body - 1) / body;
        if (body < 1 || n < 1 || n > 64) throw new IllegalArgumentException("room");
        byte[][] out = new byte[n][];
        for (int i = 0; i < n; i++) {
            int from = i * body, len = Math.min(body, frame.length - from);
            out[i] = new byte[1 + len];
            out[i][0] = (byte) ((i == 0 ? 0x80 : 0) | (i == n - 1 ? 0x40 : 0) | i);
            System.arraycopy(frame, from, out[i], 1, len);
        }
        return out;
    }

    /** One for each direction of each link. */
    static final class Joiner {
        private final byte[] held = new byte[Frame.MAX];
        private int size = 0, next = -1;

        /** A whole frame when {@code piece} completes it, or null. Never holds more than one frame. */
        byte[] add(byte[] piece) {
            if (piece == null || piece.length < 2) { next = -1; return null; }
            boolean first = (piece[0] & 0x80) != 0, last = (piece[0] & 0x40) != 0;
            int number = piece[0] & 0x3f, len = piece.length - 1;
            if (first) { size = 0; next = 0; }
            if (next < 0 || number != next || size + len > held.length) { next = -1; return null; }
            System.arraycopy(piece, 1, held, size, len);
            size += len;
            next++;
            if (!last) return null;
            next = -1;
            return Arrays.copyOf(held, size);
        }
    }
}
