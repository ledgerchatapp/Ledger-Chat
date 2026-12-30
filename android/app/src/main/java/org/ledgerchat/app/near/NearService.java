package org.ledgerchat.app.near;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.ledgerchat.app.LauncherActivity;
import org.ledgerchat.app.R;

/**
 * Nearby messages while the person has them on: the radio, the mesh and the closed notes kept on this phone. It says
 * so in a notification for as long as it runs, with a button to turn it off. The page closes and opens the notes; this
 * never has a key (docs/protocol/NEARBY_SPEC.md).
 */
public final class NearService extends Service implements Mesh.Out, Radio.Ears {
    private static final String STOP = "org.ledgerchat.app.near.STOP", RUNNING = "near", ARRIVED = "near_notes";
    private static final int RUNNING_ID = 41, ARRIVED_ID = 42, MAX_HINTS = 60_000;
    static final String PATH = "/nearby";
    private static volatile NearService running;

    private final HandlerThread thread = new HandlerThread("near");
    private final ExecutorService stamper = Executors.newSingleThreadExecutor();
    private Handler handler;
    private Mesh mesh;
    private Radio radio;
    private AtomicFile file;
    private String why = "starting", said = "";
    private Set<Long> coming = null;
    private boolean seen = false, over = false, soon = false;
    private long savedAt = 0;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("near", Context.MODE_PRIVATE); }
    /** Whether the person turned it on. */
    public static boolean on(Context c) { return prefs(c).getBoolean("on", false); }

    /** From an activity on the screen: Android starts nothing like this from behind. */
    public static void start(Context c) {
        if (running != null || !NearActivity.allowed(c)) return;
        try {
            Intent i = new Intent(c, NearService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (RuntimeException e) { /* not now: the next time the app opens */ }
    }
    static void turn(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply();
        if (on) { start(c); return; }
        NearService s = running;
        if (s != null) s.handler.post(s::finish);
    }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager m = getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(RUNNING, getString(R.string.near_channel_on), NotificationManager.IMPORTANCE_LOW));
        m.createNotificationChannel(new NotificationChannel(ARRIVED, getString(R.string.near_channel_notes), NotificationManager.IMPORTANCE_DEFAULT));
        thread.start();
        handler = new Handler(thread.getLooper());
        file = new AtomicFile(new File(getNoBackupFilesDir(), "near.bin"));
        mesh = new Mesh(this, new SecureRandom());
        radio = new Radio(getApplicationContext(), handler, this);
        running = this;
        handler.post(() -> {
            try { mesh.load(file.readFully(), now()); } catch (IOException e) { /* the first time */ }
            radio.start();
            tick();
        });
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && STOP.equals(i.getAction())) { turn(this, false); return START_NOT_STICKY; }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(RUNNING_ID, notice(0), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(RUNNING_ID, notice(0));
        } catch (RuntimeException e) { stopSelf(); return START_NOT_STICKY; } // without the permission, or from behind
        return START_STICKY;
    }
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onDestroy() {
        if (running == this) running = null;
        // On its own thread, after `over`: something the page had just asked for found the stamper gone, and that ended the app.
        handler.post(() -> { over = true; stamper.shutdownNow(); radio.stop(); keep(true); thread.quitSafely(); });
        super.onDestroy();
    }
    private void finish() {
        // Turned off by the person: nothing of others stays, and nothing of theirs waits here.
        over = true;
        radio.stop();
        file.delete();
        Page.IT.say("{\"v\":1,\"op\":\"state\",\"on\":false,\"why\":\"off\",\"near\":0,\"carried\":0,\"waiting\":0}");
        getSystemService(NotificationManager.class).cancel(ARRIVED_ID);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private static long now() { return System.currentTimeMillis(); }

    private void tick() {
        if (over) return;
        radio.tick();
        mesh.tick(now());
        keep(false);
        tellState(false);
        handler.postDelayed(this::tick, mesh.near() > 0 || seen ? 1_000 : 3_000);
    }
    /** What has just come goes on at once, with what comes in the same moment. */
    private void soon() {
        if (soon || !mesh.fresh()) return;
        soon = true;
        handler.postDelayed(() -> { soon = false; if (!over) mesh.tick(now()); }, 60);
    }
    private void keep(boolean atOnce) {
        if (!mesh.changed || !on(this) || (!atOnce && now() - savedAt < 20_000)) return;
        savedAt = now();
        FileOutputStream out = null;
        try { out = file.startWrite(); out.write(mesh.save()); file.finishWrite(out); } catch (IOException e) { if (out != null) file.failWrite(out); mesh.changed = true; }
    }

    // ── the mesh and the radio, to each other ────────────────────────────────

    @Override public void send(int link, byte[] frame) { radio.send(link, frame); }
    @Override public void drop(int link, boolean misbehaved) { radio.drop(link, misbehaved); }
    @Override public void arrived() {
        giveInbox();
        if (!seen) alert();
    }
    @Override public void up(int link, boolean central) { mesh.up(link, central, now()); }
    @Override public void down(int link) { mesh.down(link); }
    @Override public void heard(int link, byte[] frame) { mesh.heard(link, frame, now()); soon(); }
    @Override public void radio(String state) { why = state; if (!over) tellState(true); }

    // ── the page ─────────────────────────────────────────────────────────────

    /** Whether the person is looking at the page. */
    static void looking(boolean yes) {
        NearService s = running;
        if (s != null) s.handler.post(() -> { s.seen = yes; s.radio.close(yes); if (yes) s.getSystemService(NotificationManager.class).cancel(ARRIVED_ID); });
    }
    /** What the page asks. Only ledgerchat.org gets here ({@link Page}). */
    static void asked(Context c, String message) {
        NearService s = running;
        if (s == null) { Page.IT.say("{\"v\":1,\"op\":\"state\",\"on\":false,\"why\":\"off\",\"near\":0,\"carried\":0,\"waiting\":0}"); return; }
        s.handler.post(() -> { if (!s.over) try { s.ask(new JSONObject(message)); } catch (JSONException | IllegalArgumentException e) { /* not one of ours */ } });
    }

    private void ask(JSONObject m) throws JSONException {
        if (m.getInt("v") != 1) return;
        switch (m.getString("op")) {
            case "hello": said = ""; tellState(true); giveInbox(); return;
            case "off": turn(this, false); return;
            case "want": want(m); return;
            case "send": submit(m); return;
            case "got": { JSONArray a = m.getJSONArray("ids"); for (int i = 0; i < a.length() && i < Mesh.INBOX; i++) mesh.got(Long.parseUnsignedLong(a.getString(i), 16)); return; }
            case "drop": { JSONArray a = m.getJSONArray("ids"); for (int i = 0; i < a.length() && i < Mesh.OWN; i++) mesh.withdraw(Long.parseUnsignedLong(a.getString(i), 16)); return; }
            default:
        }
    }
    /** The marks to look for, in one or several messages. */
    private void want(JSONObject m) throws JSONException {
        if (m.getBoolean("first") || coming == null) coming = new HashSet<>();
        ByteBuffer b = ByteBuffer.wrap(Base64.decode(m.getString("marks"), Base64.NO_WRAP));
        while (b.remaining() >= 8 && coming.size() < MAX_HINTS) coming.add(b.getLong());
        if (!m.getBoolean("last")) return;
        // Only the new ones: the others go on being looked for.
        if (m.optBoolean("add")) for (long h : mesh.expected()) { if (coming.size() >= MAX_HINTS) break; coming.add(h); }
        mesh.expect(coming);
        coming = null;
    }
    private void submit(JSONObject m) throws JSONException {
        String id = m.getString("id");
        JSONArray a = m.getJSONArray("notes");
        int hours = Math.max(1, Math.min(Mesh.MAX_HOURS, m.getInt("hours"))), n = a.length();
        if (n < 1 || n > 8 || id.length() > 80) return;
        byte[][] notes = new byte[n][];
        for (int i = 0; i < n; i++) { notes[i] = Base64.decode(a.getString(i), Base64.NO_WRAP); if (!Frame.isNote(notes[i])) return; }
        int until = (int) (now() / 60_000) + hours * 60;
        // The stamps take a moment on a slow phone: apart from the radio.
        stamper.execute(() -> {
            Frame.Note[] out = new Frame.Note[n];
            SecureRandom r = new SecureRandom();
            for (int i = 0; i < n; i++) out[i] = Frame.stamp(notes[i], until, r.nextLong());
            handler.post(() -> {
                if (over) return;
                JSONArray ids = new JSONArray();
                for (Frame.Note x : out) if (mesh.submit(x, now())) ids.put(Long.toHexString(x.id));
                keep(true); // before the page is told that it is here
                soon();
                JSONObject o = new JSONObject();
                try { o.put("v", 1).put("op", "kept").put("id", id).put("ids", ids).put("all", ids.length() == n); } catch (JSONException e) { return; }
                Page.IT.say(o.toString());
            });
        });
    }
    private void giveInbox() {
        try {
            JSONArray items = new JSONArray();
            for (Map.Entry<Long, byte[]> e : mesh.inbox().entrySet()) {
                items.put(new JSONObject().put("id", Long.toHexString(e.getKey())).put("note", Base64.encodeToString(e.getValue(), Base64.NO_WRAP)));
                if (items.length() == 32) { sayNotes(items); items = new JSONArray(); }
            }
            if (items.length() > 0) sayNotes(items);
        } catch (JSONException e) { /* nothing here can fail to be written */ }
    }
    private void sayNotes(JSONArray items) throws JSONException { Page.IT.say(new JSONObject().put("v", 1).put("op", "notes").put("items", items).toString()); }

    private void tellState(boolean always) {
        String s = "{\"v\":1,\"op\":\"state\",\"on\":true,\"why\":\"" + why + "\",\"near\":" + mesh.near() + ",\"carried\":" + mesh.carried() + ",\"waiting\":" + mesh.waiting() + "}";
        if (!always && s.equals(said)) return;
        boolean moved = !s.equals(said);
        said = s;
        Page.IT.say(s);
        if (moved) getSystemService(NotificationManager.class).notify(RUNNING_ID, notice(mesh.near()));
    }

    // ── notifications ────────────────────────────────────────────────────────

    private PendingIntent open() {
        Intent i = new Intent(this, LauncherActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("https://" + getString(R.string.hostName) + PATH)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(this, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private Notification notice(int near) {
        PendingIntent off = PendingIntent.getService(this, 2, new Intent(this, NearService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        int text = "bluetooth".equals(why) ? R.string.near_no_bluetooth : "permission".equals(why) ? R.string.near_no_permission : 0;
        return new Notification.Builder(this, RUNNING).setSmallIcon(R.drawable.ic_notification_icon).setOngoing(true).setShowWhen(false)
                .setContentTitle(getString(R.string.near_on))
                .setContentText(text != 0 ? getString(text) : near == 0 ? getString(R.string.near_nobody) : getResources().getQuantityString(R.plurals.near_phones, near, near))
                .setContentIntent(open())
                .addAction(new Notification.Action.Builder(null, getString(R.string.near_turn_off), off).build()).build();
    }
    /** Says that there is something, and not from whom: this phone does not know. */
    private void alert() {
        getSystemService(NotificationManager.class).notify(ARRIVED_ID, new Notification.Builder(this, ARRIVED).setSmallIcon(R.drawable.ic_notification_icon)
                .setContentTitle(getString(R.string.near_new)).setContentText(getString(R.string.near_new_text)).setAutoCancel(true).setOnlyAlertOnce(true).setContentIntent(open()).build());
    }
}
