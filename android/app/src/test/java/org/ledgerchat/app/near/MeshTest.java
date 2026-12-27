package org.ledgerchat.app.near;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import org.junit.Test;

/** The mesh of docs/protocol/NEARBY_SPEC.md, with whole phones that talk through links that lose, cut and lie. */
public class MeshTest {
    static final long T0 = 1_800_000_000_000L;
    final Random random = new Random(7);
    long now = T0;

    byte[] sealed(long mark) {
        byte[] b = new byte[Frame.NOTE];
        random.nextBytes(b);
        b[0] = 1; b[1] = 3;
        for (int i = 0; i < 8; i++) b[2 + i] = (byte) (mark >>> (56 - 8 * i));
        return b;
    }
    Frame.Note note(long mark) { return Frame.stamp(sealed(mark), (int) (now / 60_000) + 24 * 60, random.nextLong()); }

    /** Phones, and air between them. */
    final class Air {
        final List<Phone> phones = new ArrayList<>();
        final ArrayDeque<Runnable> flying = new ArrayDeque<>();
        final Map<Integer, int[]> ends = new HashMap<>(); // link -> phone, link at the other side
        int links = 0;
        double lost = 0;
        long carried = 0;

        final class Phone implements Mesh.Out {
            final int n = phones.size();
            final Mesh mesh = new Mesh(this, new Random(1000 + n));
            int arrivals = 0; final List<Integer> bad = new ArrayList<>();
            Phone() { phones.add(this); }
            @Override public void send(int link, byte[] frame) {
                int[] other = ends.get(link);
                if (other == null) return;
                if (frame[0] == Frame.CARRY) carried++;
                for (byte[] piece : Pieces.cut(frame, 182)) assertTrue(piece.length <= 182);
                if (frame[0] != Frame.HELLO && random.nextDouble() < lost) return;
                flying.add(() -> { if (ends.containsKey(other[1])) phones.get(other[0]).mesh.heard(other[1], frame, now); });
            }
            @Override public void drop(int link, boolean misbehaved) { if (misbehaved) bad.add(link); cut(link); }
            @Override public void arrived() { arrivals++; }
        }
        int join(Phone a, Phone b) {
            int x = ++links, y = ++links;
            ends.put(x, new int[] {b.n, y});
            ends.put(y, new int[] {a.n, x});
            a.mesh.up(x, true, now);
            b.mesh.up(y, false, now);
            return x;
        }
        void cut(int link) {
            int[] o = ends.remove(link);
            if (o == null) return;
            int[] me = ends.remove(o[1]);
            phones.get(o[0]).mesh.down(o[1]);
            if (me != null) phones.get(me[0]).mesh.down(link);
        }
        void run(int seconds) {
            for (int i = 0; i < seconds * 4; i++) {
                for (Phone p : phones) p.mesh.tick(now);
                while (!flying.isEmpty()) flying.poll().run();
                now += 250;
            }
        }
    }
    static Set<Long> only(long mark) { return new HashSet<>(Collections.singleton(mark)); }

    @Test public void framesAreReadOneWayOnly() {
        Frame.Note n = note(5);
        byte[] whole = Frame.carry(n);
        assertEquals(375, whole.length);
        Frame f = Frame.read(whole);
        assertNotNull(f);
        assertEquals(n.id, f.note.id);
        assertEquals(5, f.note.hint());
        assertTrue(f.note.stamped());
        for (int len = 0; len < whole.length; len++) assertNull(Frame.read(java.util.Arrays.copyOf(whole, len)));
        assertNull(Frame.read(java.util.Arrays.copyOf(whole, whole.length + 1)));
        assertNull(Frame.read(new byte[] {Frame.HAVE}));
        assertNull(Frame.read(new byte[] {Frame.HAVE, 1, 2, 3}));
        assertNull(Frame.read(new byte[Frame.MAX + 8]));
        assertNull(Frame.read(null));
        for (int kind = 5; kind < 256; kind++) assertNull(Frame.read(new byte[] {(byte) kind, 0, 0, 0, 0, 0, 0, 0, 0}));
    }

    @Test public void anyChangedBitIsAnotherNoteWithoutStamp() {
        byte[] whole = Frame.carry(note(5));
        int passed = 0;
        for (int i = 1; i < whole.length; i++) for (int bit = 0; bit < 8; bit++) {
            byte[] w = whole.clone();
            w[i] ^= 1 << bit;
            Frame f = Frame.read(w);
            if (f != null && f.note.stamped()) passed++;
        }
        assertEquals(0, passed);
    }

    @Test public void piecesGoBackTogether() {
        for (int len : new int[] {1, 10, 19, 20, 21, 375, Frame.MAX}) for (int room : new int[] {20, 182, 244, 512, 600}) {
            byte[] frame = new byte[len];
            random.nextBytes(frame);
            Pieces.Joiner j = new Pieces.Joiner();
            j.add(new byte[] {(byte) 0x80, 9, 9}); // one that was left unfinished
            byte[] back = null;
            for (byte[] p : Pieces.cut(frame, room)) { assertNull(back); assertTrue(p.length <= room); back = j.add(p); }
            assertArrayEquals(frame, back);
        }
    }

    @Test public void piecesOutOfOrderGiveNothingAndHarmNothing() {
        byte[] frame = new byte[375];
        random.nextBytes(frame);
        byte[][] p = Pieces.cut(frame, 100);
        Pieces.Joiner j = new Pieces.Joiner();
        assertNull(j.add(p[0])); assertNull(j.add(p[2])); assertNull(j.add(p[3]));
        for (int i = 0; i < 20_000; i++) { byte[] junk = new byte[random.nextInt(600)]; random.nextBytes(junk); byte[] got = j.add(junk); if (got != null) Frame.read(got); }
        byte[] back = null;
        for (byte[] x : p) back = j.add(x);
        assertArrayEquals(frame, back);
    }

    @Test public void aNoteCrossesPhonesThatCannotSeeEachOther() {
        Air air = new Air();
        for (int i = 0; i < 10; i++) air.new Phone();
        for (int i = 0; i < 9; i++) air.join(air.phones.get(i), air.phones.get(i + 1));
        air.phones.get(9).mesh.expect(only(77));
        air.run(1);
        assertTrue(air.phones.get(0).mesh.submit(note(77), now));
        air.run(5);
        assertEquals(1, air.phones.get(9).arrivals);
        assertEquals(1, air.phones.get(9).mesh.inbox().size());
        for (int i = 1; i < 9; i++) assertEquals("nobody in between keeps it as theirs", 0, air.phones.get(i).mesh.inbox().size());
        assertEquals("each phone took it once", 9, air.carried);
    }

    @Test public void somebodyWalksWithIt() {
        Air air = new Air();
        Air.Phone ana = air.new Phone(), walker = air.new Phone(), bruno = air.new Phone();
        bruno.mesh.expect(only(5));
        ana.mesh.submit(note(5), now);
        int l = air.join(ana, walker);
        air.run(2);
        air.cut(l);
        now += 5 * 3600_000L;
        byte[] kept = walker.mesh.save(); // and the phone is turned off on the way
        Mesh again = new Mesh(walker, new Random(99));
        again.load(kept, now);
        assertEquals(1, again.carried());
        air.join(walker, bruno);
        air.run(2);
        assertEquals(1, bruno.arrivals);
    }

    @Test public void everythingArrivesWhenAThirdIsLost() {
        Air air = new Air();
        for (int i = 0; i < 12; i++) air.new Phone();
        for (int i = 0; i < 12; i++) { air.join(air.phones.get(i), air.phones.get((i + 1) % 12)); air.join(air.phones.get(i), air.phones.get((i + 5) % 12)); }
        air.run(1);
        air.lost = 0.33;
        Set<Long> marks = new HashSet<>();
        for (long m = 1; m <= 100; m++) marks.add(m);
        air.phones.get(6).mesh.expect(marks);
        for (long m = 1; m <= 100; m++) assertTrue(air.phones.get(0).mesh.submit(note(m), now));
        air.run(30 * 60);
        assertEquals(100, air.phones.get(6).mesh.inbox().size());
        for (Air.Phone p : air.phones) assertEquals("nobody honest is thrown out", Collections.emptyList(), p.bad);
    }

    @Test public void twoLinksWithTheSamePhoneBecomeOne() {
        for (int i = 0; i < 20; i++) {
            Air air = new Air();
            for (int k = 0; k <= i; k++) air.new Phone();
            Air.Phone a = air.new Phone(), b = air.new Phone();
            air.join(a, b); air.join(b, a);
            air.run(1);
            assertEquals(1, a.mesh.near());
            assertEquals(1, b.mesh.near());
            assertEquals(2, air.ends.size());
        }
    }

    /** A phone with the long way of Bluetooth 5 is found at two addresses: up to four links between the same two phones, in any order. */
    @Test public void aPhoneFoundAtTwoAddressesIsOnePhone() {
        for (int order = 0; order < 16; order++) {
            Air air = new Air();
            Air.Phone a = air.new Phone(), b = air.new Phone();
            for (int i = 0; i < 4; i++) {
                if ((order >> i & 1) == 0) air.join(a, b); else air.join(b, a);
                air.run(1);
                assertEquals("order " + order + ", link " + i, 1, a.mesh.near());
                assertEquals(1, b.mesh.near());
                assertEquals("one link and its other end", 2, air.ends.size());
            }
            assertTrue("it is not a phone that breaks the rules", a.bad.isEmpty() && b.bad.isEmpty());
            b.mesh.expect(only(5));
            assertTrue(a.mesh.submit(note(5), now));
            air.run(3);
            assertEquals(1, b.arrivals);
        }
    }

    @Test public void aPhoneThatPushesOrLiesIsThrownOut() {
        Air air = new Air();
        Air.Phone good = air.new Phone(), evil = air.new Phone();
        int x = air.join(evil, good);
        air.run(1);
        for (int i = 0; i < 3; i++) evil.send(x, Frame.carry(note(i))); // nobody asked
        air.run(1);
        assertEquals(1, good.bad.size());
        assertEquals(0, good.mesh.carried());
        x = air.join(evil, good);
        air.run(1);
        Frame.Note n = note(9);
        byte[] w = Frame.carry(n);
        for (int i = 0; i < 3; i++) { evil.send(x, Frame.ids(Frame.HAVE, new long[] {n.id + i}, 0, 1)); w[200 + i]++; evil.send(x, w.clone()); }
        air.run(1);
        assertEquals(2, good.bad.size());
        assertEquals(0, good.mesh.carried());
    }

    @Test public void aPhoneThatSaysNothingLosesItsPlace() {
        Air air = new Air();
        Air.Phone good = air.new Phone();
        good.mesh.up(500, false, now);
        air.run(10);
        assertEquals(0, good.bad.size());
        air.run(10);
        assertEquals(1, good.bad.size());
    }

    @Test public void whatNobodyAskedForIsNotTakenEvenIfItWasAnnounced() {
        Air.Phone good = new Air().new Phone();
        good.mesh.up(1, false, now);
        good.mesh.heard(1, Frame.hello(1), now);
        long[] many = new long[Frame.MAX_IDS];
        Frame.Note last = note(3);
        for (int i = 0; i < many.length; i++) many[i] = i == many.length - 1 ? last.id : random.nextLong();
        good.mesh.heard(1, Frame.ids(Frame.HAVE, many, 0, many.length), now); // more than are asked for at once
        good.mesh.heard(1, Frame.carry(last), now);
        assertEquals(0, good.mesh.carried());
    }

    @Test public void oneLinkCannotFillThePhone() {
        Air air = new Air();
        Air.Phone good = air.new Phone();
        good.mesh.up(1, false, now);
        good.mesh.heard(1, Frame.hello(1), now);
        Frame.Note mine = note(1);
        good.mesh.submit(mine, now);
        int gave = 0;
        for (int i = 0; i < 900; i++) {
            Frame.Note n = note(1000 + i);
            good.mesh.heard(1, Frame.ids(Frame.HAVE, new long[] {n.id}, 0, 1), now);
            good.mesh.heard(1, Frame.carry(n), now);
            gave++;
            now += 1000;
            good.mesh.tick(now);
        }
        assertEquals(900, gave);
        assertTrue("it held " + good.mesh.carried(), good.mesh.carried() <= Mesh.PER_LINK);
        assertEquals("and ours is still here", 1, good.mesh.waiting());
    }

    @Test public void oldNotesAndNotesOfTheFarFutureAreRefused() {
        Mesh m = new Air().new Phone().mesh;
        int minute = (int) (now / 60_000);
        assertFalse(m.submit(Frame.stamp(sealed(1), minute, 0), now));
        assertFalse(m.submit(Frame.stamp(sealed(1), minute + 74 * 60, 0), now));
        assertTrue(m.submit(Frame.stamp(sealed(1), minute + 72 * 60, 0), now));
        assertFalse("without a stamp", m.submit(new Frame.Note(sealed(1), minute + 60, 1), now));
        m.tick(now + 73 * 3600_000L);
        assertEquals(0, m.waiting());
    }

    @Test public void theShelfHasAnEndAndOursStay() {
        Mesh m = new Air().new Phone().mesh;
        int ours = 0;
        for (int i = 0; i < Mesh.OWN + 5; i++) if (m.submit(note(i), now)) ours++;
        assertEquals(Mesh.OWN, ours);
        int link = 0;
        for (int i = 0; i < Mesh.SHELF; i++) {
            if (i % 200 == 0) { m.up(++link, false, now); m.heard(link, Frame.hello(link), now); }
            Frame.Note n = note(9_000_000 + i);
            m.heard(link, Frame.ids(Frame.HAVE, new long[] {n.id}, 0, 1), now);
            m.heard(link, Frame.carry(n), now);
        }
        assertEquals(Mesh.SHELF, m.carried() + m.waiting());
        assertEquals(Mesh.OWN, m.waiting());
        byte[] kept = m.save();
        Mesh again = new Air().new Phone().mesh;
        again.load(kept, now);
        assertEquals(Mesh.SHELF, again.carried() + again.waiting());
        assertArrayEquals(kept, again.save());
    }

    @Test public void aDamagedCopyIsNotRead() {
        Mesh m = new Air().new Phone().mesh;
        for (int i = 0; i < 3; i++) m.submit(note(i), now);
        byte[] kept = m.save();
        for (int cut = 0; cut < kept.length; cut += 37) { Mesh n = new Air().new Phone().mesh; n.load(java.util.Arrays.copyOf(kept, cut), now); assertEquals(0, n.waiting()); }
        for (int i = 0; i < 3000; i++) { byte[] junk = new byte[random.nextInt(1200)]; random.nextBytes(junk); if (junk.length > 0) junk[0] = 1; Mesh n = new Air().new Phone().mesh; n.load(junk, now); assertEquals(0, n.waiting() + n.carried() + n.inbox().size()); }
    }

    @Test public void noiseNeverBreaksIt() {
        Air air = new Air();
        Air.Phone good = air.new Phone();
        for (int link = 1; link <= 400; link++) {
            good.mesh.up(link, false, now);
            if (link % 2 == 0) good.mesh.heard(link, Frame.hello(link), now);
            for (int i = 0; i < 50; i++) { byte[] junk = new byte[random.nextInt(500)]; random.nextBytes(junk); if (junk.length > 0) junk[0] = (byte) (1 + random.nextInt(4)); good.mesh.heard(link, junk, now); now += 20; }
            good.mesh.tick(now);
            if (random.nextBoolean()) good.mesh.down(link);
        }
        assertEquals(0, good.mesh.carried());
    }

    @Test public void aNoteThatArrivedBeforeItsMarkIsFound() {
        Air air = new Air();
        Air.Phone a = air.new Phone(), b = air.new Phone();
        air.join(a, b);
        a.mesh.submit(note(42), now);
        air.run(2);
        assertEquals(0, b.arrivals);
        b.mesh.expect(only(42));
        assertEquals(1, b.arrivals);
        long id = b.mesh.inbox().keySet().iterator().next();
        b.mesh.got(id);
        b.mesh.expect(only(43));
        assertEquals(0, b.mesh.inbox().size());
        a.mesh.withdraw(id);
        assertEquals(0, a.mesh.waiting());
    }
}
