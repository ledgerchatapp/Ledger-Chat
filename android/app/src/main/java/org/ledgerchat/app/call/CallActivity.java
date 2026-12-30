package org.ledgerchat.app.call;

import android.app.Activity;
import android.app.ActivityOptions;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.ledgerchat.app.R;

/**
 * The call over the locked screen: who, Answer and Decline, and nothing else of the app. Answering needs the phone unlocked,
 * because it is the page that talks, in Chrome, and Chrome is not shown over the lock. Nobody outside this app can open it.
 */
public final class CallActivity extends Activity {
    static final String ANSWER = "org.ledgerchat.app.ANSWER";
    private static final int PAPER = Color.rgb(0xFF, 0xF9, 0xF2), INK = Color.rgb(0x14, 0x19, 0x00), LIME = Color.rgb(0xC8, 0xFA, 0x00);
    private Ring.Now call;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Ring.onScreen(this);
        take(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i); }
    @Override protected void onResume() { super.onResume(); if (call != null && Ring.now() == null && !call.rings(this)) leave(); } // it ended while nobody looked

    private void take(Intent i) {
        call = Ring.now();
        // This app was closed in between: the alert is still there, and says what it was.
        if (call == null) { Ring.Now said = Ring.Now.from(i); call = said != null && said.rings(this) ? said : null; }
        if (call == null) { leave(); return; } // it is over already
        setContentView(face());
        if (i != null && ANSWER.equals(i.getAction())) answer();
    }

    private void answer() {
        KeyguardManager k = getSystemService(KeyguardManager.class);
        if (k == null || !k.isKeyguardLocked()) { go(call.answer); return; }
        k.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
            @Override public void onDismissSucceeded() { go(call.answer); }
            @Override public void onDismissError() { go(call.answer); }
            // Cancelled: it goes on ringing, with the two buttons.
        });
    }
    /** What the button of the alert did: the worker does the rest (opens the call, or tells whoever calls). */
    private void go(PendingIntent what) {
        Ring.Now was = call;
        try {
            ActivityOptions o = ActivityOptions.makeBasic();
            if (Build.VERSION.SDK_INT >= 34) o.setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
            what.send(this, 0, null, null, null, null, o.toBundle());
        } catch (PendingIntent.CanceledException e) { /* the alert was taken away meanwhile */ }
        Ring.takeAway(this, was);
        leave();
    }
    void leave() { if (!isFinishing()) finishAndRemoveTask(); }

    private int dp(int n) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, getResources().getDisplayMetrics())); }
    private View face() {
        LinearLayout all = new LinearLayout(this);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setGravity(Gravity.CENTER_HORIZONTAL);
        all.setBackgroundColor(PAPER);
        all.setPadding(dp(24), dp(96), dp(24), dp(64));
        TextView who = new TextView(this), what = new TextView(this);
        who.setText(call.who.isEmpty() ? getString(R.string.appName) : call.who);
        who.setTextSize(TypedValue.COMPLEX_UNIT_SP, 32); who.setTextColor(INK); who.setGravity(Gravity.CENTER); who.setTypeface(Typeface.DEFAULT_BOLD); who.setMaxLines(3);
        what.setText(call.what);
        what.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18); what.setTextColor(INK); what.setGravity(Gravity.CENTER); what.setPadding(0, dp(12), 0, 0);
        all.addView(who); all.addView(what);
        all.addView(new View(this), new LinearLayout.LayoutParams(0, 0, 1));
        LinearLayout two = new LinearLayout(this);
        two.setGravity(Gravity.CENTER);
        // Decline on the left and Answer on the right, as in the calls of the phone.
        two.addView(button(getString(R.string.call_decline), Color.WHITE, INK, () -> go(call.decline)), side());
        two.addView(button(getString(R.string.call_answer), LIME, INK, this::answer), side());
        all.addView(two, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return all;
    }
    private LinearLayout.LayoutParams side() { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); p.setMargins(dp(8), 0, dp(8), 0); return p; }
    private Button button(String text, int ground, int words, Runnable then) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(ground); g.setCornerRadius(dp(36)); g.setStroke(dp(1), INK);
        Button b = new Button(this);
        b.setText(text); b.setAllCaps(false); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18); b.setTextColor(words); b.setMinHeight(dp(72)); b.setStateListAnimator(null);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33141900), g, null));
        b.setOnClickListener(v -> then.run());
        return b;
    }
}
