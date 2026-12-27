package org.ledgerchat.app.near;

import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * The mesh of one phone (docs/protocol/NEARBY_SPEC.md §5): which closed notes it carries, which it asks for and which
 * it gives. It knows no names, no keys and no texts, and nothing of Android, so all of it is tested on its own.
 *
 * Phones say which notes they have, ask for the ones they lack and give the ones they are asked for. Each phone takes a
 * note once, so a note cannot go round, and there is no count of steps: a count tells who wrote it, and a phone that
 * lies about it stops the notes of others. What limits a note is its last minute, at most three days.
 *
 * A note that was not asked for is not taken. Every list has an end, and one link can fill only a part of each.
 * One thread at a time: whoever runs it sees to that.
 */
final class Mesh {
    /** What the mesh asks of whoever has the radio. */
    interface Out {
        void send(int link, byte[] frame);
        /** This link is over: a second one with the same phone, or a phone that does not follow the rules. */
        void drop(int link, boolean misbehaved);
        /** Notes for this person have arrived. */
        void arrived();
    }

    static final int MAX_HOURS = 72;
    static final int SHELF = 2000, OWN = 400, INBOX = 512, SEEN = 20_000;
    /** Of the notes of others, how many may come from one link, and how many are asked of it at a time. */
    static final int PER_LINK = 500, AT_ONCE = 32;
    static final long ASK_AGAIN_MS = 10_000, SILENT_MS = 15_000, TELL_AGAIN_MS = 60_000, AND_THEN_MS = 600_000;
    static final int TRIES = 3, STRIKES = 3;
    private static final int BURST = 300, PER_SECOND = 2, TALK_BURST = 400, TALK_PER_SECOND = 40;
    private static final int FORMAT = 1;

    private static final class Kept {
        final Frame.Note note; final boolean own; int from; int given;
        Kept(Frame.Note note, boolean own, int from) { this.note = note; this.own = own; this.from = from; }
    }
    private static final class Link {
        final boolean central; final long since;
        boolean known; long boot; int strikes, held;
        double notes = BURST, talk = TALK_BURST; long at;
        /** Notes it said it has, or took: they are never offered back. And the ones it was only told about. */
        final Set<Long> has = new HashSet<>(), told = new HashSet<>();
        long tellAgain;
        /** Notes it has and this phone lacks, with how often it was asked. */
        final LinkedHashMap<Long, Integer> lacks = new LinkedHashMap<>();
        final Map<Long, Long> asked = new HashMap<>();
        final Map<Long, Integer> gave = new HashMap<>();
        Link(boolean central, long now) { this.central = central; this.since = now; this.at = now; this.tellAgain = now + TELL_AGAIN_MS; }
        void refill(long now) {
            double s = Math.max(0, now - at) / 1000.0; at = now;
            notes = Math.min(BURST, notes + s * PER_SECOND); talk = Math.min(TALK_BURST, talk + s * TALK_PER_SECOND);
        }
    }

    private final Out out;
    private final long boot;
    private final Map<Integer, Link> links = new LinkedHashMap<>();
    private final LinkedHashMap<Long, Kept> shelf = new LinkedHashMap<>();
    private final LinkedHashMap<Long, Boolean> seen = new LinkedHashMap<Long, Boolean>() {
        @Override protected boolean removeEldestEntry(Map.Entry<Long, Boolean> e) { return size() > SEEN; }
    };
    private final LinkedHashMap<Long, byte[]> inbox = new LinkedHashMap<>();
    /** Notes taken since the last tick, that the links have not been told about. */
    private final Set<Long> news = new LinkedHashSet<>();
    private Set<Long> hints = new HashSet<>();
    private int own = 0;
    /** Something to keep has changed since the last {@link #save}. */
    boolean changed = false;

    Mesh(Out out, Random random) { this.out = out; this.boot = random.nextLong(); }

    // ── the person of this phone ─────────────────────────────────────────────

    /** The marks of the notes that are for this person. Each serves once, and the page renews them. */
    void expect(Set<Long> now) {
        hints = now;
        boolean any = false;
        for (Kept k : shelf.values()) if (!k.own) any |= keepIfOurs(k.note);
        if (any) out.arrived();
    }

    Set<Long> expected() { return hints; }

    /** A stamped note of this person. False when it is not one, or when this phone already holds as many as it may. */
    boolean submit(Frame.Note n, long now) {
        if (!valid(n, now)) return false;
        if (shelf.containsKey(n.id)) return true;
        if (own >= OWN) return false;
        room(now);
        shelf.put(n.id, new Kept(n, true, -1));
        own++;
        seen.put(n.id, true);
        news.add(n.id);
        changed = true;
        return true;
    }
    /** It arrived, or the person deleted it: this phone stops giving it. The others let it go when its time is over. */
    void withdraw(long id) { Kept k = shelf.get(id); if (k != null && k.own) remove(k); }

    Map<Long, byte[]> inbox() { return new LinkedHashMap<>(inbox); }
    void got(long id) { changed |= inbox.remove(id) != null; }
    int carried() { return shelf.size() - own; }
    int waiting() { return own; }
    int near() { int n = 0; for (Link l : links.values()) if (l.known) n++; return n; }

    // ── links ────────────────────────────────────────────────────────────────

    void up(int link, boolean central, long now) {
        links.put(link, new Link(central, now));
        out.send(link, Frame.hello(boot));
    }
    void down(int link) {
        if (links.remove(link) == null) return;
        for (Kept k : shelf.values()) if (k.from == link) k.from = -1;
    }
    private void end(int link, boolean misbehaved) { down(link); out.drop(link, misbehaved); }

    void heard(int link, byte[] bytes, long now) {
        Link l = links.get(link);
        if (l == null) return;
        l.refill(now);
        Frame f = Frame.read(bytes);
        if (f == null || (f.kind == Frame.HELLO) == l.known) { strike(link, l); return; }
        if (f.kind == Frame.HELLO) { hello(link, l, f.boot); return; }
        if (f.kind == Frame.CARRY && !seen.containsKey(f.note.id)) { take(link, l, f.note, now); return; }
        if (--l.talk < 0) { l.talk = 0; strike(link, l); return; }
        if (f.kind == Frame.HAVE) have(link, l, f.ids, now);
        else if (f.kind == Frame.WANT) give(link, l, f.ids);
    }

    private void hello(int link, Link l, long theirs) {
        if (theirs == boot) { end(link, false); return; }
        // Two phones can find each other twice at once. Both keep the same link: the one the higher number opened.
        Integer twin = null;
        for (Map.Entry<Integer, Link> e : links.entrySet()) if (e.getValue().known && e.getValue().boot == theirs) twin = e.getKey();
        if (twin != null) {
            boolean stay = l.central != links.get(twin).central && l.central == (boot > theirs);
            end(stay ? twin : link, false);
            if (!stay) return;
        }
        l.known = true;
        l.boot = theirs;
        say(link, l, shelf.keySet(), false);
    }

    private void say(int link, Link l, Iterable<Long> ids, boolean again) {
        List<Long> tell = new ArrayList<>();
        for (Long id : ids) if (shelf.containsKey(id) && !l.has.contains(id) && (l.told.add(id) || again)) tell.add(id);
        talk(link, Frame.HAVE, tell);
    }
    private void talk(int link, byte kind, List<Long> list) {
        long[] a = new long[list.size()];
        for (int i = 0; i < a.length; i++) a[i] = list.get(i);
        for (int i = 0; i < a.length; i += Frame.MAX_IDS) out.send(link, Frame.ids(kind, a, i, Math.min(Frame.MAX_IDS, a.length - i)));
    }

    private void have(int link, Link l, long[] ids, long now) {
        for (long id : ids) {
            if (l.has.size() < SEEN) l.has.add(id);
            if (!seen.containsKey(id) && l.lacks.size() < SHELF && !l.lacks.containsKey(id)) l.lacks.put(id, 0);
        }
        ask(link, l, now);
    }
    /** Asks for what it lacks, a few at a time, and never the same of two phones at once. */
    private void ask(int link, Link l, long now) {
        List<Long> want = new ArrayList<>();
        for (Iterator<Map.Entry<Long, Integer>> it = l.lacks.entrySet().iterator(); it.hasNext() && l.asked.size() < AT_ONCE; ) {
            Map.Entry<Long, Integer> e = it.next();
            long id = e.getKey();
            if (seen.containsKey(id)) { it.remove(); continue; }
            if (asking(id)) continue;
            if (e.getValue() >= TRIES) { it.remove(); continue; }
            if (l.notes < 1 || l.held >= PER_LINK) break;
            l.notes--;
            e.setValue(e.getValue() + 1);
            l.asked.put(id, now);
            want.add(id);
        }
        talk(link, Frame.WANT, want);
    }
    private boolean asking(long id) {
        for (Link l : links.values()) if (l.asked.containsKey(id)) return true;
        return false;
    }

    private void give(int link, Link l, long[] ids) {
        for (long id : ids) {
            Kept k = shelf.get(id);
            int before = l.gave.containsKey(id) ? l.gave.get(id) : 0;
            if (k == null || before >= TRIES) continue;
            l.gave.put(id, before + 1);
            l.has.add(id);
            if (before == 0) k.given++;
            out.send(link, Frame.carry(k.note));
        }
    }

    private void take(int link, Link l, Frame.Note n, long now) {
        l.asked.remove(n.id);
        Integer asked = l.lacks.remove(n.id);
        // Nobody asked for it, or it was changed on the way and is another note.
        if (asked == null || asked == 0 || !valid(n, now)) { strike(link, l); return; }
        seen.put(n.id, true);
        room(now);
        // Carried like any other also when it is for this person: nobody can tell by looking.
        shelf.put(n.id, new Kept(n, false, link));
        l.held++;
        news.add(n.id);
        changed = true;
        if (keepIfOurs(n)) out.arrived();
        ask(link, l, now);
    }

    private boolean keepIfOurs(Frame.Note n) {
        if (!hints.contains(n.hint()) || inbox.containsKey(n.id) || inbox.size() >= INBOX) return false;
        inbox.put(n.id, n.sealed);
        changed = true;
        return true;
    }

    private static boolean valid(Frame.Note n, long now) {
        long minute = now / 60_000;
        // An hour more, for clocks that differ.
        return n.until > minute && n.until <= minute + MAX_HOURS * 60 + 60 && n.stamped();
    }

    private void strike(int link, Link l) { if (++l.strikes >= STRIKES) end(link, true); }

    // ── the shelf ────────────────────────────────────────────────────────────

    /** Leaves room for one more: what is over goes first, then the one that most phones already took, then the oldest. */
    private void room(long now) {
        if (shelf.size() < SHELF) return;
        clean(now);
        if (shelf.size() < SHELF) return;
        Kept worst = null;
        for (Kept k : shelf.values()) if (!k.own && (worst == null || k.given > worst.given)) worst = k;
        if (worst != null) remove(worst);
    }
    private void clean(long now) {
        List<Kept> over = new ArrayList<>();
        for (Kept k : shelf.values()) if (k.note.until <= now / 60_000) over.add(k);
        for (Kept k : over) remove(k);
    }
    private void remove(Kept k) {
        shelf.remove(k.note.id);
        news.remove(k.note.id);
        if (k.own) own--;
        Link l = links.get(k.from);
        if (l != null) l.held--;
        changed = true;
    }

    /** There is something to tell the links: do not wait for the next tick. */
    boolean fresh() { return !news.isEmpty(); }

    /** Every second or so while there are links, and now and then without them. */
    void tick(long now) {
        clean(now);
        List<Long> fresh = new ArrayList<>(news);
        news.clear();
        for (Map.Entry<Integer, Link> e : new ArrayList<>(links.entrySet())) {
            int link = e.getKey();
            Link l = e.getValue();
            if (!l.known) { if (now - l.since > SILENT_MS) end(link, true); continue; } // it takes a place and says nothing
            l.refill(now);
            for (Iterator<Long> it = l.asked.values().iterator(); it.hasNext(); ) if (now - it.next() >= ASK_AGAIN_MS) it.remove();
            say(link, l, fresh, false);
            // What was said may have been lost: once more after a minute, and then now and then.
            if (now >= l.tellAgain) { l.tellAgain = now + AND_THEN_MS; say(link, l, shelf.keySet(), true); }
        }
        // After all of them let go of what they did not bring, so that another phone is asked for it.
        for (Map.Entry<Integer, Link> e : new ArrayList<>(links.entrySet())) if (e.getValue().known) ask(e.getKey(), e.getValue(), now);
    }

    // ── keeping it ───────────────────────────────────────────────────────────

    /** The closed notes, to go on after the phone is turned off. Without the marks: those come from the page. */
    byte[] save() {
        ByteBuffer b = ByteBuffer.allocate(9 + shelf.size() * (13 + Frame.NOTE) + inbox.size() * (8 + Frame.NOTE));
        b.put((byte) FORMAT).putInt(shelf.size()).putInt(inbox.size());
        for (Kept k : shelf.values()) b.put((byte) (k.own ? 1 : 0)).putInt(k.note.until).putLong(k.note.stamp).put(k.note.sealed);
        for (Map.Entry<Long, byte[]> e : inbox.entrySet()) b.putLong(e.getKey()).put(e.getValue());
        changed = false;
        return b.array();
    }
    /** What {@link #save} wrote. A damaged copy leaves an empty mesh, never half of one. */
    void load(byte[] saved, long now) {
        List<Kept> s = new ArrayList<>();
        LinkedHashMap<Long, byte[]> in = new LinkedHashMap<>();
        try {
            ByteBuffer b = ByteBuffer.wrap(saved);
            if (b.get() != FORMAT) return;
            int n = b.getInt(), m = b.getInt();
            if (n < 0 || n > SHELF || m < 0 || m > INBOX || b.remaining() != n * (13 + Frame.NOTE) + m * (8 + Frame.NOTE)) return;
            for (int i = 0; i < n; i++) {
                boolean mine = b.get() == 1;
                int until = b.getInt();
                long stamp = b.getLong();
                Frame.Note note = new Frame.Note(sealed(b), until, stamp);
                if (!Frame.isNote(note.sealed)) return;
                if (valid(note, now)) s.add(new Kept(note, mine, -1));
            }
            for (int i = 0; i < m; i++) { long id = b.getLong(); byte[] a = sealed(b); if (!Frame.isNote(a)) return; in.put(id, a); }
        } catch (BufferUnderflowException e) { return; }
        for (Kept k : s) if (shelf.put(k.note.id, k) == null && k.own) own++;
        inbox.putAll(in);
        for (Long id : shelf.keySet()) seen.put(id, true);
        for (Long id : inbox.keySet()) seen.put(id, true);
    }
    private static byte[] sealed(ByteBuffer b) { byte[] a = new byte[Frame.NOTE]; b.get(a); return a; }
}
