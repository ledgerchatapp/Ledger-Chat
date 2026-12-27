package org.ledgerchat.app.near;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattServer;
import android.bluetooth.BluetoothGattServerCallback;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothStatusCodes;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Handler;
import android.os.ParcelUuid;
import android.os.SystemClock;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Bluetooth Low Energy: finds phones with Ledger Chat, opens a link with a few of them and moves frames. Every phone
 * looks for others and lets itself be found at once. There is no pairing and nothing is written on the air about whose
 * phone it is: only that it runs this.
 *
 * Everything runs on the handler it is given. What Android says on other threads is passed to it first.
 */
@SuppressLint("MissingPermission") // NearService starts it with the permissions given; if they are taken away it stops
final class Radio {
    interface Ears {
        void up(int link, boolean central);
        void down(int link);
        void heard(int link, byte[] frame);
        void radio(String why);
    }

    private static final UUID SERVICE = UUID.fromString("4c53d146-ccfa-4571-ad76-939ae819ca39");
    private static final UUID NOTES = UUID.fromString("01e33c29-277c-40ad-947f-2248a7b760cc");
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final int MAX_OUT = 3, MAX_IN = 4, WEAKEST = -94, MAX_QUEUE = 1200;
    private static final long CONNECT_MS = 15_000, STUCK_MS = 10_000, RESCAN_MS = 20 * 60_000, TWIN_MS = 14 * 60_000, BAD_MS = 10 * 60_000;

    private static final class Peer {
        final int link; final boolean central; final BluetoothDevice device; final long since = SystemClock.elapsedRealtime();
        BluetoothGatt gatt; BluetoothGattCharacteristic notes; int room = 20; boolean ready, busy; long busySince;
        final ArrayDeque<byte[]> queue = new ArrayDeque<>(); final Pieces.Joiner joiner = new Pieces.Joiner();
        Peer(int link, boolean central, BluetoothDevice device) { this.link = link; this.central = central; this.device = device; }
    }

    private final Context app;
    private final Handler handler;
    private final Ears ears;
    private final BluetoothManager manager;
    private final Map<Integer, Peer> peers = new LinkedHashMap<>();
    /** Addresses not to call for now, and until when. Phones change theirs about every quarter of an hour. */
    private final LinkedHashMap<String, Long> quiet = new LinkedHashMap<String, Long>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Long> e) { return size() > 300; }
    };
    private final LinkedHashMap<String, Integer> fails = new LinkedHashMap<String, Integer>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Integer> e) { return size() > 300; }
    };
    private final List<String> twins = new ArrayList<>();
    /** Addresses that did not follow the rules: their calls are not taken either, until then. */
    private final LinkedHashMap<String, Long> bad = new LinkedHashMap<String, Long>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Long> e) { return size() > 300; }
    };
    /** Phones connected to our server that have not asked for notes: they may be links of ours, or take a place for nothing. */
    private final Map<BluetoothDevice, Long> idle = new HashMap<>();
    private final Map<String, Integer> rooms = new HashMap<>();
    private BluetoothGattServer server;
    private BluetoothGattCharacteristic ours;
    private BluetoothLeScanner scanner;
    private BluetoothLeAdvertiser advertiser;
    private boolean on = false, scanning = false, close = false, wanted = false;
    private long scanSince = 0, scanAfter = 0, advertiseAfter = 0;
    private int links = 0;

    Radio(Context app, Handler handler, Ears ears) {
        this.app = app; this.handler = handler; this.ears = ears;
        this.manager = (BluetoothManager) app.getSystemService(Context.BLUETOOTH_SERVICE);
    }

    private final BroadcastReceiver power = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            int state = i.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR);
            if (state == BluetoothAdapter.STATE_ON) open();
            else if (state == BluetoothAdapter.STATE_TURNING_OFF || state == BluetoothAdapter.STATE_OFF) { shut(); ears.radio("bluetooth"); }
        }
    };

    void start() {
        if (wanted) return;
        wanted = true;
        IntentFilter f = new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED);
        // A message of the system. Handled on our thread, like everything else.
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(power, f, null, handler, Context.RECEIVER_NOT_EXPORTED);
        else app.registerReceiver(power, f, null, handler);
        open();
    }
    void stop() {
        if (!wanted) return;
        wanted = false;
        try { app.unregisterReceiver(power); } catch (IllegalArgumentException e) { /* it was not registered */ }
        shut();
    }

    private void open() {
        if (on || !wanted) return;
        try {
            BluetoothAdapter a = manager == null ? null : manager.getAdapter();
            if (a == null || !app.getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_BLUETOOTH_LE)) { ears.radio("none"); return; }
            if (!a.isEnabled()) { ears.radio("bluetooth"); return; }
            server = manager.openGattServer(app, serverSays);
            if (server == null) { ears.radio("busy"); return; }
            ours = new BluetoothGattCharacteristic(NOTES,
                    BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE | BluetoothGattCharacteristic.PROPERTY_NOTIFY,
                    BluetoothGattCharacteristic.PERMISSION_WRITE);
            ours.addDescriptor(new BluetoothGattDescriptor(CCCD, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
            BluetoothGattService s = new BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY);
            s.addCharacteristic(ours);
            on = true;
            server.addService(s); // advertised once it is there: onServiceAdded
            scanner = a.getBluetoothLeScanner();
            advertiser = a.getBluetoothLeAdvertiser();
            scan();
            ears.radio("ok");
        } catch (SecurityException e) { shut(); ears.radio("permission"); }
    }

    private void shut() {
        on = false;
        try { if (scanner != null && scanning) scanner.stopScan(found); } catch (RuntimeException e) { /* Bluetooth is going off */ }
        try { if (advertiser != null) advertiser.stopAdvertising(advertised); } catch (RuntimeException e) { /* the same */ }
        for (Peer p : new ArrayList<>(peers.values())) lose(p, 0);
        try { if (server != null) server.close(); } catch (RuntimeException e) { /* the same */ }
        scanning = false; scanner = null; advertiser = null; server = null; ours = null;
        idle.clear(); rooms.clear(); twins.clear();
    }

    /** The person is looking at it: look for phones more often. */
    void close(boolean yes) { if (close != yes) { close = yes; if (scanning) rescan(); } }

    /** Every second or so. */
    void tick() {
        if (!on) { if (wanted && manager != null && manager.getAdapter() != null && manager.getAdapter().isEnabled()) open(); return; }
        long now = SystemClock.elapsedRealtime();
        for (Peer p : new ArrayList<>(peers.values())) {
            if (!p.ready && now - p.since > CONNECT_MS) lose(p, failed(p));
            else if (p.busy && now - p.busySince > STUCK_MS) lose(p, 5_000);
        }
        for (Iterator<Map.Entry<BluetoothDevice, Long>> it = idle.entrySet().iterator(); it.hasNext(); ) {
            Map.Entry<BluetoothDevice, Long> e = it.next();
            if (now - e.getValue() < CONNECT_MS) continue;
            it.remove();
            if (!called(e.getKey().getAddress())) hangUp(e.getKey());
        }
        // After half an hour Android turns a search into one that only listens when somebody else searches.
        if (scanning ? now - scanSince > RESCAN_MS : now > scanAfter) rescan();
        if (advertiseAfter > 0 && now > advertiseAfter) { advertiseAfter = 0; advertise(); }
    }

    // ── finding ──────────────────────────────────────────────────────────────

    private void rescan() {
        try { if (scanning && scanner != null) scanner.stopScan(found); } catch (RuntimeException e) { /* it was over */ }
        scanning = false;
        scan();
    }
    private void scan() {
        long now = SystemClock.elapsedRealtime();
        // More than five starts in half a minute and Android stops answering, without a word.
        if (!on || scanner == null || scanning || now < scanAfter) return;
        scanAfter = now + 7_000;
        try {
            scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()),
                    new ScanSettings.Builder().setScanMode(close ? ScanSettings.SCAN_MODE_BALANCED : ScanSettings.SCAN_MODE_LOW_POWER).build(), found);
            scanning = true;
            scanSince = now;
        } catch (SecurityException e) { ears.radio("permission"); } catch (IllegalStateException e) { /* Bluetooth is going off */ }
    }
    private final ScanCallback found = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult r) { handler.post(() -> meet(r)); }
        @Override public void onScanFailed(int code) {
            handler.post(() -> { if (code == SCAN_FAILED_ALREADY_STARTED) return; scanning = false; scanAfter = SystemClock.elapsedRealtime() + 30_000; });
        }
    };
    private final AdvertiseCallback advertised = new AdvertiseCallback() {
        @Override public void onStartFailure(int code) {
            // Some phones cannot be found. They still find others.
            if (code == ADVERTISE_FAILED_ALREADY_STARTED || code == ADVERTISE_FAILED_FEATURE_UNSUPPORTED) return;
            handler.post(() -> advertiseAfter = SystemClock.elapsedRealtime() + 30_000);
        }
    };
    private void advertise() {
        if (!on || advertiser == null) return;
        try {
            advertiser.startAdvertising(new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
                            .setConnectable(true).setTimeout(0).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH).build(),
                    new AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false).addServiceUuid(new ParcelUuid(SERVICE)).build(), advertised);
        } catch (SecurityException e) { ears.radio("permission"); } catch (IllegalStateException e) { /* Bluetooth is going off */ }
    }

    private void meet(ScanResult r) {
        if (!on || r == null || r.getRssi() < WEAKEST) return;
        BluetoothDevice d = r.getDevice();
        long now = SystemClock.elapsedRealtime();
        Long until = quiet.get(d.getAddress());
        if (until != null && now < until) return;
        int out = 0;
        for (Peer p : peers.values()) {
            if (p.device.getAddress().equals(d.getAddress())) return;
            if (p.central) { out++; if (!p.ready) return; } // one call at a time: most phones fail two at once
        }
        if (out >= MAX_OUT) return;
        Peer p = new Peer(++links, true, d);
        peers.put(p.link, p);
        try { p.gatt = d.connectGatt(app, false, new Call(p), BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, handler); } catch (SecurityException e) { ears.radio("permission"); }
        if (p.gatt == null) lose(p, failed(p));
    }
    private boolean called(String address) { for (Peer p : peers.values()) if (p.device.getAddress().equals(address)) return true; return false; }
    private long failed(Peer p) {
        Integer n = fails.get(p.device.getAddress());
        fails.put(p.device.getAddress(), n == null ? 1 : n + 1);
        return Math.min(5 * 60_000L, 10_000L << Math.min(5, n == null ? 0 : n));
    }

    // ── links this phone opened ──────────────────────────────────────────────

    private final class Call extends BluetoothGattCallback {
        private final Peer p;
        Call(Peer p) { this.p = p; }
        private boolean over() { return peers.get(p.link) != p; }
        @Override public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            if (over()) { g.close(); return; }
            if (status == BluetoothGatt.GATT_SUCCESS && state == BluetoothProfile.STATE_CONNECTED) { if (!g.requestMtu(517) && !g.discoverServices()) lose(p, failed(p)); return; }
            if (state != BluetoothProfile.STATE_CONNECTED) lose(p, p.ready ? 3_000 : failed(p));
        }
        @Override public void onMtuChanged(BluetoothGatt g, int mtu, int status) {
            if (over()) return;
            if (status == BluetoothGatt.GATT_SUCCESS) p.room = mtu - 3;
            if (p.notes == null && !g.discoverServices()) lose(p, failed(p));
        }
        @Override public void onServicesDiscovered(BluetoothGatt g, int status) {
            if (over()) return;
            BluetoothGattService s = g.getService(SERVICE);
            p.notes = s == null ? null : s.getCharacteristic(NOTES);
            BluetoothGattDescriptor d = p.notes == null ? null : p.notes.getDescriptor(CCCD);
            if (d == null || !g.setCharacteristicNotification(p.notes, true) || !subscribe(g, d)) lose(p, BAD_MS);
        }
        @SuppressWarnings("deprecation") private boolean subscribe(BluetoothGatt g, BluetoothGattDescriptor d) {
            if (Build.VERSION.SDK_INT >= 33) return g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothStatusCodes.SUCCESS;
            d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            return g.writeDescriptor(d);
        }
        @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            if (over() || p.ready) return;
            if (status != BluetoothGatt.GATT_SUCCESS) { lose(p, failed(p)); return; }
            fails.remove(p.device.getAddress());
            p.ready = true;
            ears.up(p.link, true);
        }
        @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) { if (!over()) sent(p); }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) { if (!over()) piece(p, value); }
        @SuppressWarnings("deprecation") @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            if (Build.VERSION.SDK_INT < 33 && !over()) piece(p, c.getValue());
        }
    }

    // ── links other phones opened ────────────────────────────────────────────

    private Peer guest(BluetoothDevice d) { for (Peer p : peers.values()) if (!p.central && p.device.getAddress().equals(d.getAddress())) return p; return null; }
    private void hangUp(BluetoothDevice d) {
        try { if (server != null) server.cancelConnection(d); } catch (RuntimeException e) { /* it is gone */ }
    }

    private final BluetoothGattServerCallback serverSays = new BluetoothGattServerCallback() {
        @Override public void onServiceAdded(int status, BluetoothGattService s) {
            handler.post(() -> { if (status == BluetoothGatt.GATT_SUCCESS) advertise(); else advertiseAfter = SystemClock.elapsedRealtime() + 30_000; });
        }
        @Override public void onConnectionStateChange(BluetoothDevice d, int status, int state) {
            handler.post(() -> {
                if (!on) return;
                String a = d.getAddress();
                if (state == BluetoothProfile.STATE_CONNECTED) { if (idle.size() < 50) idle.put(d, SystemClock.elapsedRealtime()); return; }
                idle.remove(d);
                rooms.remove(a);
                Peer p = guest(d);
                if (p != null) lose(p, 3_000);
            });
        }
        @Override public void onMtuChanged(BluetoothDevice d, int mtu) {
            handler.post(() -> { if (rooms.size() < 50) rooms.put(d.getAddress(), mtu - 3); Peer p = guest(d); if (p != null) p.room = mtu - 3; });
        }
        @Override public void onDescriptorWriteRequest(BluetoothDevice d, int id, BluetoothGattDescriptor desc, boolean prepared, boolean answer, int offset, byte[] value) {
            byte[] v = value == null ? null : value.clone();
            handler.post(() -> {
                if (!on || server == null) return;
                boolean yes = !prepared && offset == 0 && CCCD.equals(desc.getUuid()) && Arrays.equals(v, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                Long until = bad.get(d.getAddress());
                int in = 0;
                for (Peer p : peers.values()) if (!p.central) in++;
                boolean take = yes && guest(d) == null && in < MAX_IN && (until == null || SystemClock.elapsedRealtime() > until);
                if (answer) server.sendResponse(d, id, take ? BluetoothGatt.GATT_SUCCESS : BluetoothGatt.GATT_FAILURE, 0, null);
                if (!take) return;
                idle.remove(d);
                Peer p = new Peer(++links, false, d);
                Integer room = rooms.get(d.getAddress());
                if (room != null) p.room = room;
                p.ready = true;
                peers.put(p.link, p);
                ears.up(p.link, false);
            });
        }
        @Override public void onCharacteristicWriteRequest(BluetoothDevice d, int id, BluetoothGattCharacteristic c, boolean prepared, boolean answer, int offset, byte[] value) {
            byte[] v = value == null ? null : value.clone();
            handler.post(() -> {
                if (!on || server == null) return;
                Peer p = guest(d);
                boolean ok = p != null && !prepared && offset == 0 && NOTES.equals(c.getUuid());
                if (answer) server.sendResponse(d, id, ok ? BluetoothGatt.GATT_SUCCESS : BluetoothGatt.GATT_FAILURE, 0, null);
                if (ok) piece(p, v);
            });
        }
        @Override public void onCharacteristicReadRequest(BluetoothDevice d, int id, int offset, BluetoothGattCharacteristic c) { refuse(d, id); }
        @Override public void onDescriptorReadRequest(BluetoothDevice d, int id, int offset, BluetoothGattDescriptor c) { refuse(d, id); }
        @Override public void onExecuteWrite(BluetoothDevice d, int id, boolean execute) { refuse(d, id); }
        private void refuse(BluetoothDevice d, int id) { handler.post(() -> { if (server != null) server.sendResponse(d, id, BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED, 0, null); }); }
        @Override public void onNotificationSent(BluetoothDevice d, int status) { handler.post(() -> { Peer p = guest(d); if (p != null) sent(p); }); }
    };

    // ── moving frames ────────────────────────────────────────────────────────

    void send(int link, byte[] frame) {
        Peer p = peers.get(link);
        if (p == null || !p.ready) return;
        if (p.queue.size() > MAX_QUEUE) { lose(p, 5_000); return; } // it does not take what it asks for
        Collections.addAll(p.queue, Pieces.cut(frame, p.room));
        pump(p);
    }
    /** {@code misbehaved}: it is not called again for a while, and not listened to. Otherwise it was one link too many. */
    void drop(int link, boolean misbehaved) {
        Peer p = peers.get(link);
        if (p == null) return;
        if (misbehaved) bad.put(p.device.getAddress(), SystemClock.elapsedRealtime() + BAD_MS); else twins.add(p.device.getAddress());
        p.ready = false; // the mesh already knows
        lose(p, misbehaved ? BAD_MS : TWIN_MS);
    }

    private void piece(Peer p, byte[] value) {
        byte[] frame = p.joiner.add(value);
        if (frame != null) ears.heard(p.link, frame);
    }
    private void sent(Peer p) { p.busy = false; pump(p); }

    private void pump(Peer p) {
        if (p.busy || p.queue.isEmpty() || peers.get(p.link) != p) return;
        p.busy = true;
        p.busySince = SystemClock.elapsedRealtime();
        boolean gone;
        try { gone = write(p, p.queue.peek()); } catch (SecurityException e) { lose(p, 5_000); ears.radio("permission"); return; }
        if (gone) { p.queue.poll(); return; }
        // Android was still busy with the one before: the same one again in a moment. If it never can, tick() ends the link.
        long since = p.busySince;
        handler.postDelayed(() -> { if (peers.get(p.link) == p && p.busy && p.busySince == since) again(p, since); }, 40);
    }
    private void again(Peer p, long since) {
        boolean gone;
        try { gone = write(p, p.queue.peek()); } catch (SecurityException e) { lose(p, 5_000); return; }
        if (gone) { p.queue.poll(); return; }
        handler.postDelayed(() -> { if (peers.get(p.link) == p && p.busy && p.busySince == since) again(p, since); }, 80);
    }
    @SuppressWarnings("deprecation") private boolean write(Peer p, byte[] v) {
        if (v == null) return true;
        if (p.central) {
            if (Build.VERSION.SDK_INT >= 33) return p.gatt.writeCharacteristic(p.notes, v, BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE) == BluetoothStatusCodes.SUCCESS;
            p.notes.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
            return p.notes.setValue(v) && p.gatt.writeCharacteristic(p.notes);
        }
        if (server == null) return false;
        if (Build.VERSION.SDK_INT >= 33) return server.notifyCharacteristicChanged(p.device, ours, false, v) == BluetoothStatusCodes.SUCCESS;
        return ours.setValue(v) && server.notifyCharacteristicChanged(p.device, ours, false);
    }

    /** Ends a link and leaves nothing of it. {@code rest}: how long its address is not called again. */
    private void lose(Peer p, long rest) {
        if (peers.remove(p.link) == null) return;
        String a = p.device.getAddress();
        p.queue.clear();
        try {
            if (p.gatt != null) { p.gatt.disconnect(); p.gatt.close(); }
            else if (!p.central && server != null) server.cancelConnection(p.device);
        } catch (RuntimeException e) { /* Bluetooth is going off */ }
        if (rest > 0) quiet.put(a, SystemClock.elapsedRealtime() + rest);
        if (!p.ready) return;
        // The other link with that phone may be the one that is left out: it can be called again.
        for (String t : twins) quiet.remove(t);
        twins.clear();
        ears.down(p.link);
    }
}
