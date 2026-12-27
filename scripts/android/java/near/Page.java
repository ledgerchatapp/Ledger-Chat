package org.ledgerchat.app.near;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import com.google.androidbrowserhelper.trusted.QualityEnforcer;
import com.google.androidbrowserhelper.trusted.TwaLauncher;
import org.ledgerchat.app.R;

/**
 * The channel between the app and its page. Chrome opens it after it checks, in /.well-known/assetlinks.json, that this
 * app belongs to ledgerchat.org, and says with each message which page wrote it: only that one is listened to.
 *
 * The launcher closes as soon as the page is open, so the session is kept here for as long as the process lives. It is
 * used only while Nearby is on: with it off, the app opens exactly as it always did.
 */
public final class Page implements TwaLauncher.SessionProvider {
    public static final Page IT = new Page();
    private static final int[] TRIES_MS = {0, 700, 2_000, 5_000, 10_000, 20_000, 40_000};
    private static final String FROM = "androidx.browser.customtabs.POST_MESSAGE_ORIGIN";
    private static final int LONGEST = 400_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Context app;
    private String origin;
    private CustomTabsServiceConnection connection;
    private CustomTabsSession session;
    private boolean open = false, answered = false;
    private int turn = 0;

    private Page() {}

    /** Before the first use, from an activity. */
    public Page of(Context c) {
        app = c.getApplicationContext();
        origin = "https://" + app.getString(R.string.hostName);
        return this;
    }
    public CustomTabsCallback callback() { return says; }

    @Override public void acquireSession(@NonNull String browser, int id, @NonNull Uri uri, @Nullable CustomTabsCallback ignored, @NonNull Callback back) {
        main.post(() -> {
            leave();
            boolean[] told = {false};
            Runnable failed = () -> { if (!told[0]) { told[0] = true; back.onSessionCreationFailed(); } };
            connection = new CustomTabsServiceConnection() {
                @Override public void onCustomTabsServiceConnected(@NonNull ComponentName n, @NonNull CustomTabsClient client) {
                    if (connection != this) return;
                    client.warmup(0);
                    CustomTabsSession s = client.newSession(says, id);
                    session = s;
                    if (s == null) { failed.run(); return; }
                    if (told[0]) return;
                    told[0] = true;
                    back.onSessionCreated(s);
                }
                @Override public void onServiceDisconnected(ComponentName n) { if (connection == this) { session = null; open = false; } }
            };
            boolean bound = false;
            try { bound = CustomTabsClient.bindCustomTabsServicePreservePriority(app, browser, connection); } catch (RuntimeException e) { /* below */ }
            if (!bound) { leave(); failed.run(); return; }
            main.postDelayed(failed, 8_000); // the app always opens, with the channel or without it
        });
    }
    private void leave() {
        turn++;
        open = false; answered = false; session = null;
        if (connection == null) return;
        try { app.unbindService(connection); } catch (RuntimeException e) { /* it was not bound */ }
        connection = null;
    }

    private final CustomTabsCallback says = new QualityEnforcer() {
        @Override public void onNavigationEvent(int event, @Nullable Bundle extras) {
            main.post(() -> {
                if (event == NAVIGATION_FINISHED) { open = false; answered = false; ask(++turn, 0); }
                else if (event == TAB_SHOWN) NearService.looking(true);
                else if (event == TAB_HIDDEN) NearService.looking(false);
            });
        }
        @Override public void onMessageChannelReady(@Nullable Bundle extras) { main.post(() -> { open = true; say("{\"v\":1,\"op\":\"app\"}"); }); }
        @Override public void onPostMessage(@NonNull String message, @Nullable Bundle extras) {
            String from = extras == null ? null : extras.getString(FROM);
            if (message.length() > LONGEST || !isOurs(from)) return;
            main.post(() -> { answered = true; NearService.asked(app, message); });
        }
    };
    /** Without a name it is not known who wrote it, and it is not listened to. */
    private boolean isOurs(String from) { return from != null && (from.equals(origin) || from.equals(origin + "/")); }

    /** Asks Chrome for the channel until the page answers: it may still be loading, or have been changed for another. */
    private void ask(int mine, int n) {
        if (mine != turn || answered || session == null || n >= TRIES_MS.length) return;
        main.postDelayed(() -> {
            if (mine != turn || answered || session == null) return;
            try { session.requestPostMessageChannel(Uri.parse(origin), Uri.parse(origin), new Bundle()); } catch (RuntimeException e) { /* the next try */ }
            ask(mine, n + 1);
        }, TRIES_MS[n]);
    }

    void say(String message) {
        main.post(() -> {
            if (!open || session == null) return; // the page asks for everything again when it comes back
            try { session.postMessage(message, null); } catch (RuntimeException e) { open = false; }
        });
    }
}
