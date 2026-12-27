package org.ledgerchat.app.near;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import org.ledgerchat.app.LauncherActivity;
import org.ledgerchat.app.R;

/**
 * Turning Nearby on. The page can only open this: here the person reads what it does and says yes, and then Android
 * asks for its own permissions. Any other app or site could open it too, and all it can do is ask.
 */
public final class NearActivity extends Activity {
    private static final int PERMISSIONS = 1, BLUETOOTH = 2;
    private boolean agreed = false;

    private static String[] needed() {
        // Up to Android 11, searching with Bluetooth is a location permission. From 12 on it is not, and the app says it does not use it for that.
        if (Build.VERSION.SDK_INT >= 31) return new String[] {Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT};
        return new String[] {Manifest.permission.ACCESS_FINE_LOCATION};
    }
    static boolean allowed(Context c) {
        for (String p : needed()) if (c.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        agreed = state != null && state.getBoolean("agreed");
        if (NearService.on(this) && allowed(this)) { next(); return; }
        if (!agreed) ask(R.string.near_title, R.string.near_text, R.string.near_yes, () -> { agreed = true; next(); });
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); out.putBoolean("agreed", agreed); }

    private void ask(int title, int text, int yes, Runnable then) {
        boolean night = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        new AlertDialog.Builder(this, night ? android.R.style.Theme_DeviceDefault_Dialog_Alert : android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle(title).setMessage(text).setPositiveButton(yes, (d, w) -> then.run()).setNegativeButton(R.string.near_no, (d, w) -> finish())
                .setOnCancelListener(d -> finish()).show();
    }

    @SuppressLint("MissingPermission") private void next() {
        if (!allowed(this)) { requestPermissions(needed(), PERMISSIONS); return; }
        BluetoothManager m = getSystemService(BluetoothManager.class);
        BluetoothAdapter a = m == null ? null : m.getAdapter();
        if (a == null || !getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) { ask(R.string.near_title, R.string.near_cannot, android.R.string.ok, this::finish); return; }
        if (!a.isEnabled()) { startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), BLUETOOTH); return; }
        if (Build.VERSION.SDK_INT < 31 && !location()) {
            ask(R.string.near_title, R.string.near_location, R.string.near_settings, () -> { startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); finish(); });
            return;
        }
        NearService.turn(this, true);
        // Opened again, now with the channel to the page.
        startActivity(new Intent(this, LauncherActivity.class).setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("https://" + getString(R.string.hostName) + NearService.PATH)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        finish();
    }
    private boolean location() {
        LocationManager m = getSystemService(LocationManager.class);
        if (m == null) return false;
        return Build.VERSION.SDK_INT >= 28 ? m.isLocationEnabled() : m.isProviderEnabled(LocationManager.GPS_PROVIDER) || m.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != PERMISSIONS || results.length == 0) { finish(); return; }
        if (allowed(this)) { next(); return; }
        // Said no, or said no for good: then Android does not ask again, and only its settings can change it.
        ask(R.string.near_title, R.string.near_denied, R.string.near_settings, () -> {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
            finish();
        });
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == BLUETOOTH) { if (result == RESULT_OK) next(); else finish(); }
    }
}
