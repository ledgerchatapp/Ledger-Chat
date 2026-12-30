package org.ledgerchat.app.call;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Build;
import android.provider.Settings;
import java.lang.ref.WeakReference;
import org.ledgerchat.app.R;

/**
 * A call that arrives with Ledger Chat closed, drawn as a phone call. Chrome wakes our worker (public/wake-sw.js) and hands its
 * alerts over to this app to be shown (DelegationService): the one of a call that rings is drawn here again, with the ring of the
 * phone, over the locked screen, with Answer and Decline. No Firebase and nobody new who knows anything: the words, the name (if
 * the person lets it be shown) and what each button does are the ones the alert already had.
 *
 * Whatever goes wrong here, the alert is drawn as any other: draw() says that it did not.
 */
public final class Ring {
    /** The tag of the worker's alert. Chrome puts words of its own before it. */
    static final String TAG = "ledger-wake-call";
    /** A channel keeps the sound it was made with. Another sound is another channel. */
    static final String CHANNEL = "calls-1";
    /** Somebody calls for 60 s (lib/calls/pending-offer.ts). If the word that it is over never comes, it goes quiet by itself. */
    static final long LONGEST_MS = 65_000;

    /** What is ringing now. */
    static final class Now {
        final String tag; final int id; final long since; final String who; final String what;
        final PendingIntent answer, decline, open;
        Now(String tag, int id, long since, String who, String what, PendingIntent answer, PendingIntent decline, PendingIntent open) {
            this.tag = tag; this.id = id; this.since = since; this.who = who; this.what = what; this.answer = answer; this.decline = decline; this.open = open;
        }
        /** Written in what opens the screen: Android may close this app while it rings, and the alert stays. */
        Intent in(Intent i) { return i.putExtra("tag", tag).putExtra("id", id).putExtra("who", who).putExtra("what", what).putExtra("answer", answer).putExtra("decline", decline).putExtra("open", open); }
        @SuppressWarnings("deprecation") static Now from(Intent i) {
            if (i == null || i.getStringExtra("tag") == null) return null;
            PendingIntent answer = i.getParcelableExtra("answer"), decline = i.getParcelableExtra("decline");
            return answer == null || decline == null ? null : new Now(i.getStringExtra("tag"), i.getIntExtra("id", 0), 0, String.valueOf(i.getStringExtra("who")), String.valueOf(i.getStringExtra("what")), answer, decline, i.getParcelableExtra("open"));
        }
        /** Whether its alert is still there. */
        boolean rings(Context c) {
            NotificationManager m = c.getSystemService(NotificationManager.class);
            if (m != null) for (android.service.notification.StatusBarNotification s : m.getActiveNotifications()) if (s.getId() == id && tag.equals(s.getTag()) && CHANNEL.equals(s.getNotification().getChannelId())) return true;
            return false;
        }
        boolean same(String t, int i, Notification n) { return tag.equals(t) && id == i && who.equals(text(n, Notification.EXTRA_TITLE)) && android.os.SystemClock.elapsedRealtime() - since < LONGEST_MS; }
    }
    private static volatile Now now;
    private static volatile WeakReference<CallActivity> screen = new WeakReference<>(null);
    private Ring() {}

    static Now now() { return now; }
    static void onScreen(CallActivity a) { screen = new WeakReference<>(a); }
    static String text(Notification n, String key) { CharSequence s = n.extras == null ? null : n.extras.getCharSequence(key); return s == null ? "" : s.toString(); }

    /** The alert of a call, whatever it says now. */
    static boolean ofCall(String tag) { return tag != null && tag.contains(TAG); }
    /** It rings: it has Answer and Decline, in that order. The missed call that takes its place has neither. */
    static boolean ringing(String tag, Notification n) { return ofCall(tag) && n != null && n.actions != null && n.actions.length >= 2 && n.actions[0].actionIntent != null && n.actions[1].actionIntent != null; }

    /** Draws it as a call. False: it is not one, or it could not, and it is to be drawn as any other. Called from any thread. */
    public static synchronized boolean draw(Context c, String tag, int id, Notification n) {
        if (!ofCall(tag)) return false;
        if (!ringing(tag, n)) { over(tag); return false; }
        try {
            NotificationManager m = c.getSystemService(NotificationManager.class);
            if (m == null || !m.areNotificationsEnabled()) return false;
            channel(c, m);
            NotificationChannel made = m.getNotificationChannel(CHANNEL);
            // The person silenced the calls of this app in the phone: then no other way either.
            if (made != null && made.getImportance() == NotificationManager.IMPORTANCE_NONE) return true;
            Now was = now;
            // The worker says it again every few seconds, for whoever has no ring like this one. Here it is ringing already.
            if (was != null && was.same(tag, id, n)) return true;
            Now next = new Now(tag, id, android.os.SystemClock.elapsedRealtime(), text(n, Notification.EXTRA_TITLE), text(n, Notification.EXTRA_TEXT), n.actions[0].actionIntent, n.actions[1].actionIntent, n.contentIntent);
            now = next; // before it is shown: its screen may open at once, and asks
            m.notify(tag, id, build(c, n, next));
            return true;
        } catch (RuntimeException e) {
            now = null;
            return false;
        }
    }

    /** It is over: answered, declined, hung up, or taken away. The alert itself is taken away by whoever says so. */
    public static void over(String tag) {
        Now was = now;
        if (was == null || !was.tag.equals(tag)) return;
        now = null;
        CallActivity a = screen.get();
        if (a != null) a.runOnUiThread(a::leave);
    }
    static void takeAway(Context c, Now was) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        if (m != null) m.cancel(was.tag, was.id);
        if (now == was) now = null;
    }

    private static void channel(Context c, NotificationManager m) {
        NotificationChannel ch = new NotificationChannel(CHANNEL, c.getString(R.string.call_channel), NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(Settings.System.DEFAULT_RINGTONE_URI, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] {0, 1000, 1000, 1000, 1000});
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        m.createNotificationChannel(ch);
    }

    private static PendingIntent screen(Context c, Now call, boolean answer) {
        Intent i = call.in(new Intent(c, CallActivity.class).setAction(answer ? CallActivity.ANSWER : Intent.ACTION_VIEW).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION));
        return PendingIntent.getActivity(c, answer ? 1 : 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static Notification build(Context c, Notification n, Now call) {
        PendingIntent full = screen(c, call, false), answer = screen(c, call, true);
        Notification.Builder b = new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_notification_icon)
                .setContentTitle(call.who).setContentText(call.what).setCategory(Notification.CATEGORY_CALL).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setFullScreenIntent(full, true).setContentIntent(full).setOngoing(true).setOnlyAlertOnce(true).setTimeoutAfter(LONGEST_MS);
        if (n.getLargeIcon() != null) b.setLargeIcon(n.getLargeIcon());
        if (Build.VERSION.SDK_INT >= 31) {
            b.setStyle(Notification.CallStyle.forIncomingCall(new Person.Builder().setName(call.who.isEmpty() ? c.getString(R.string.appName) : call.who).setImportant(true).build(), call.decline, answer));
        } else {
            b.addAction(new Notification.Action.Builder(null, n.actions[1].title, call.decline).build());
            b.addAction(new Notification.Action.Builder(null, n.actions[0].title, answer).build());
        }
        Notification out = b.build();
        out.flags |= Notification.FLAG_INSISTENT; // the ring goes round until it is taken away
        return out;
    }
}
