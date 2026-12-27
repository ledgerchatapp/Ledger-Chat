package org.ledgerchat.app.near;

import android.app.Activity;
import androidx.annotation.Nullable;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.Token;
import androidx.browser.trusted.TokenStore;
import androidx.browser.trusted.TrustedWebActivityIntent;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import com.google.androidbrowserhelper.trusted.FocusActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;
import com.google.androidbrowserhelper.trusted.splashscreens.SplashScreenStrategy;

/**
 * Opens the page as the library does, with one difference: the session is the one of {@link Page}, which lasts after this
 * screen closes. The library ends its own with the screen, and the channel would end with it. Used only while Nearby is
 * on; and if that session cannot be had, the library opens the page its own way.
 */
public final class NearLauncher extends TwaLauncher {
    private final Activity activity;
    private final int id;
    private final TokenStore tokens;
    private boolean gone = false;

    public NearLauncher(Activity activity, @Nullable String browser, int id, TokenStore tokens, @Nullable Token expected) {
        super(activity, browser, id, tokens, expected);
        this.activity = activity; this.id = id; this.tokens = tokens;
    }

    @Override public void launch(TrustedWebActivityIntentBuilder builder, CustomTabsCallback callback, @Nullable SplashScreenStrategy splash,
            @Nullable Runnable done, FallbackStrategy fallback) {
        String browser = getProviderPackage();
        TwaProviderPicker.Action pick = TwaProviderPicker.pickProvider(activity.getPackageManager());
        Token token = browser == null ? null : Token.create(browser, activity.getPackageManager());
        if (token == null || pick.launchMode != TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY || !browser.equals(pick.provider)
                || activity.getPackageManager().hasSystemFeature("org.chromium.arc")) {
            super.launch(builder, callback, splash, done, fallback);
            return;
        }
        Page.IT.session(browser, id, session -> {
            if (gone) return;
            if (session == null) { super.launch(builder, callback, splash, done, fallback); return; }
            tokens.store(token); // who may show our notifications: the browser that gave the session
            if (splash == null) { open(builder, session, done); return; }
            splash.onTwaLaunchInitiated(browser, builder);
            splash.configureTwaBuilder(builder, session, () -> open(builder, session, done));
        });
    }
    private void open(TrustedWebActivityIntentBuilder builder, CustomTabsSession session, @Nullable Runnable done) {
        if (gone) return;
        TrustedWebActivityIntent intent = builder.build(session);
        FocusActivity.addToIntent(intent.getIntent(), activity);
        intent.launchTrustedWebActivity(activity);
        if (done != null) done.run();
    }
    @Override public void destroy() { gone = true; super.destroy(); }
}
