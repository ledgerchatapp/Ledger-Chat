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
import android.bluetooth.le.AdvertisingSet;
import android.bluetooth.le.AdvertisingSetCallback;
import android.bluetooth.le.AdvertisingSetParameters;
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
import android.util.Log;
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
 * Phones that can are also found and spoken to in the long way of Bluetooth 5, and each link changes its way of sending
 * with the distance ({@link Reach}). Between phones that cannot, all is as it was.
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
    private static final int MAX_OUT = 3, MAX_IN = 4, MAX_QUEUE = 1200;
    private static final long CONNECT_MS = 15_000, CONNECT_LONG_MS = 25_000, STUCK_MS = 10_000, MEASURE_MS = 2_000, RESCAN_MS = 20 * 60_000, TWIN_MS = 14 * 60_000, BAD_MS = 10 * 60_000;

    private static final String LOG = "near";

    private static final class Peer {
        final int link; final boolean central; final BluetoothDevice device; final long since = SystemClock.elapsedRealtime();
        BluetoothGatt gatt; BluetoothGattCharacteristic notes; int room = 20; boolean ready, busy; long busySince;
        final ArrayDeque<byte[]> queue = new ArrayDeque<>(); final Pieces.Joiner joiner = new Pieces.Joiner();
        /** Only for the links this phone opened: one of the two decides, so that they do not contradict each other. */
        Reach.Signal signal; int met = 127; long measured = 0; boolean hurry = false;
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
    /** How many calls to an address failed in a row, and how strong it was heard in the last one. */
    private final LinkedHashMap<String, int[]> fails = new LinkedHashMap<String, int[]>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, int[]> e) { return size() > 300; }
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
    /** Whether this phone has the long way, and whether it can be found by it. */
    private boolean longWay = false, farShown = false;
    private int cannot = 0, scanMode = Reach.NOW_AND_THEN;
    private long scanSince = 0, scanAfter = 0, advertiseAfter = 0, farAfter = 0, lostAt = 0;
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
            longWay = a.isLeCodedPhySupported() && a.isLeExtendedAdvertisingSupported();
            cannot = (a.isLeCodedPhySupported() ? 0 : Reach.mask(Reach.LONG)) | (a.isLe2MPhySupported() ? 0 : Reach.mask(Reach.FAST));
            Log.i(LOG, "on; long way: " + longWay);
            lostAt = SystemClock.elapsedRealtime(); // just turned on: whoever is here is looked for at once
            scan();
            ears.radio("ok");
        } catch (SecurityException e) { shut(); ears.radio("permission"); }
    }

    private void shut() {
        on = false;
        try { if (scanner != null && scanning) scanner.stopScan(found); } catch (RuntimeException e) { /* Bluetooth is going off */ }
        try { if (advertiser != null) advertiser.stopAdvertising(advertised); } catch (RuntimeException e) { /* the same */ }
        try { if (advertiser != null && farShown) advertiser.stopAdvertisingSet(farAdvertised); } catch (RuntimeException e) { /* the same */ }
        for (Peer p : new ArrayList<>(peers.values())) lose(p, 0);
        try { if (server != null) server.close(); } catch (RuntimeException e) { /* the same */ }
        scanning = false; scanner = null; advertiser = null; server = null; ours = null;
        farShown = false; farAfter = 0;
        idle.clear(); rooms.clear(); twins.clear();
    }

    /** The person is looking at it: look for phones more often. */
    void close(boolean yes) { close = yes; if (on) aim(); }

    /** Every second or so. */
    void tick() {
        if (!on) { if (wanted && manager != null && manager.getAdapter() != null && manager.getAdapter().isEnabled()) open(); return; }
        long now = SystemClock.elapsedRealtime();
        for (Peer p : new ArrayList<>(peers.values())) {
            if (!p.ready && now - p.since > (p.signal != null && p.signal.way() == Reach.LONG ? CONNECT_LONG_MS : CONNECT_MS)) lose(p, failed(p));
            else if (p.busy && now - p.busySince > STUCK_MS) lose(p, 5_000);
            else if (p.central && p.ready) measure(p, now);
        }
        for (Iterator<Map.Entry<BluetoothDevice, Long>> it = idle.entrySet().iterator(); it.hasNext(); ) {
            Map.Entry<BluetoothDevice, Long> e = it.next();
            if (now - e.getValue() < CONNECT_MS) continue;
            it.remove();
            if (!called(e.getKey().getAddress())) hangUp(e.getKey());
        }
        // After half an hour Android turns a search into one that only listens when somebody else searches.
        if (scanning ? now - scanSince > RESCAN_MS : now > scanAfter) rescan(); else aim();
        if (advertiseAfter > 0 && now > advertiseAfter) { advertiseAfter = 0; advertise(); }
        if (farAfter > 0 && now > farAfter) { farAfter = 0; advertiseFar(); }
    }

    // ── finding ──────────────────────────────────────────────────────────────

    private int search() {
        int n = 0;
        for (Peer p : peers.values()) if (p.ready) n++;
        return Reach.search(close, n, SystemClock.elapsedRealtime() - lostAt);
    }
    /** Looks as hard as it should now. While Android would not take a new search, the one there is goes on. */
    private void aim() { if (on && scanning && scanMode != search() && SystemClock.elapsedRealtime() >= scanAfter) rescan(); }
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
        int mode = search();
        ScanSettings.Builder how = new ScanSettings.Builder().setScanMode(mode);
        // Without this Android only tells of the phones that are found in the old way.
        if (longWay) how.setLegacy(false).setPhy(ScanSettings.PHY_LE_ALL_SUPPORTED);
        try {
            scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()), how.build(), found);
            scanning = true;
            scanMode = mode;
            scanSince = now;
        } catch (SecurityException e) { ears.radio("permission"); } catch (IllegalStateException e) { /* Bluetooth is going off */ }
    }
    private final ScanCallback found = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult r) { handler.post(() -> meet(r)); }
        @Override public void onScanFailed(int code) {
            handler.post(() -> {
                if (code == SCAN_FAILED_ALREADY_STARTED) return;
                scanning = false;
                // It said that it has the long way and does not: from now on, as the others.
                boolean less = code == SCAN_FAILED_FEATURE_UNSUPPORTED && longWay;
                if (less) longWay = false;
                scanAfter = SystemClock.elapsedRealtime() + (less ? 7_000 : 30_000);
            });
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
    /** The same, in the long way, besides: a phone too far for the first is found by this one. It has another address, and the mesh leaves one of the two links. */
    private void advertiseFar() {
        if (!on || advertiser == null || !longWay || farShown) return;
        try {
            advertiser.startAdvertisingSet(new AdvertisingSetParameters.Builder().setLegacyMode(false).setConnectable(true).setScannable(false)
                            .setPrimaryPhy(BluetoothDevice.PHY_LE_CODED).setSecondaryPhy(BluetoothDevice.PHY_LE_CODED)
                            .setInterval(AdvertisingSetParameters.INTERVAL_MEDIUM).setTxPowerLevel(AdvertisingSetParameters.TX_POWER_HIGH).build(),
                    new AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false).addServiceUuid(new ParcelUuid(SERVICE)).build(),
                    null, null, null, farAdvertised);
            farShown = true;
        } catch (SecurityException e) { ears.radio("permission"); } catch (IllegalArgumentException | IllegalStateException e) { /* it cannot, or Bluetooth is going off */ }
    }
    private final AdvertisingSetCallback farAdvertised = new AdvertisingSetCallback() {
        @Override public void onAdvertisingSetStarted(AdvertisingSet set, int power, int status) {
            handler.post(() -> {
                Log.i(LOG, "found from afar: " + status);
                if (status == ADVERTISE_SUCCESS) return;
                farShown = false;
                if (status != ADVERTISE_FAILED_FEATURE_UNSUPPORTED && status != ADVERTISE_FAILED_DATA_TOO_LARGE) farAfter = SystemClock.elapsedRealtime() + 60_000;
            });
        }
    };

    private void meet(ScanResult r) {
        if (!on || r == null) return;
        int way = r.getPrimaryPhy() == BluetoothDevice.PHY_LE_CODED ? Reach.LONG : Reach.NORMAL, rssi = r.getRssi();
        if (!Reach.heard(rssi, way)) return;
        BluetoothDevice d = r.getDevice();
        long now = SystemClock.elapsedRealtime();
        Long until = quiet.get(d.getAddress());
        // A call that failed from far away is made again as soon as that phone is nearer, not when the wait is over.
        int[] fail = fails.get(d.getAddress());
        if (until != null && now < until && (fail == null || !Reach.nearer(rssi, fail[1]))) return;
        int out = 0;
        for (Peer p : peers.values()) {
            if (p.device.getAddress().equals(d.getAddress())) return;
            if (p.central) { out++; if (!p.ready) return; } // one call at a time: most phones fail two at once
        }
        if (out >= MAX_OUT) return;
        Peer p = new Peer(++links, true, d);
        p.signal = new Reach.Signal(way, cannot);
        p.met = rssi;
        peers.put(p.link, p);
        // In the way it was heard: by the other it may not be understood, and it does not listen there at this address.
        try { p.gatt = d.connectGatt(app, false, new Call(p), BluetoothDevice.TRANSPORT_LE, Reach.mask(way), handler); } catch (SecurityException e) { ears.radio("permission"); }
        if (p.gatt == null) lose(p, failed(p));
    }
    private boolean called(String address) { for (Peer p : peers.values()) if (p.device.getAddress().equals(address)) return true; return false; }
    private long failed(Peer p) {
        int[] last = fails.get(p.device.getAddress());
        int n = last == null ? 0 : last[0];
        fails.put(p.device.getAddress(), new int[] {n + 1, p.met});
        return Math.min(5 * 60_000L, 10_000L << Math.min(5, n));
    }
    /** A link that worked is opened again at once. One that ends as soon as it begins waits a little, so that it does not go on for ever. */
    private long gone(Peer p) { return SystemClock.elapsedRealtime() - p.since > 20_000 ? 1_000 : 5_000; }
    /** Every two seconds: how strong the other phone is heard, and with that the way of sending. */
    private void measure(Peer p, long now) {
        if (p.hurry && !Reach.hurry(p.queue.size(), p.signal.way(), true)) hurry(p, false);
        if (now - p.measured < MEASURE_MS) return;
        p.measured = now;
        try { p.gatt.readRemoteRssi(); } catch (SecurityException e) { ears.radio("permission"); }
    }
    private void hurry(Peer p, boolean yes) {
        p.hurry = yes;
        try { p.gatt.requestConnectionPriority(yes ? BluetoothGatt.CONNECTION_PRIORITY_HIGH : BluetoothGatt.CONNECTION_PRIORITY_BALANCED); } catch (SecurityException e) { ears.radio("permission"); }
    }

    // ── links this phone opened ──────────────────────────────────────────────

    private final class Call extends BluetoothGattCallback {
        private final Peer p;
        Call(Peer p) { this.p = p; }
        private boolean over() { return peers.get(p.link) != p; }
        @Override public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            if (over()) { g.close(); return; }
            if (status == BluetoothGatt.GATT_SUCCESS && state == BluetoothProfile.STATE_CONNECTED) { if (!g.requestMtu(517) && !g.discoverServices()) lose(p, failed(p)); return; }
            if (state != BluetoothProfile.STATE_CONNECTED) lose(p, p.ready ? gone(p) : failed(p));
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
            if (d == null || !g.setCharacteristicNotification(p.notes, true) || !subscribe(g, d)) { fails.remove(p.device.getAddress()); lose(p, BAD_MS); }
        }
        @Override public void onReadRemoteRssi(BluetoothGatt g, int rssi, int status) {
            if (over() || !p.ready || status != BluetoothGatt.GATT_SUCCESS) return;
            int way = p.signal.read(rssi);
            if (way == 0) return;
            if (way == Reach.LONG && p.hurry) hurry(p, false);
            Log.i(LOG, "link " + p.link + ": " + p.signal.level() + " dBm, asks for way " + way);
            try { g.setPreferredPhy(Reach.mask(way), Reach.mask(way), way == Reach.LONG ? BluetoothDevice.PHY_OPTION_S8 : BluetoothDevice.PHY_OPTION_NO_PREFERRED); } catch (SecurityException e) { ears.radio("permission"); }
        }
        @Override public void onPhyUpdate(BluetoothGatt g, int tx, int rx, int status) {
            if (over()) return;
            p.signal.now(tx, status == BluetoothGatt.GATT_SUCCESS);
            Log.i(LOG, "link " + p.link + ": way " + p.signal.way() + ", status " + status);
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
            handler.post(() -> { if (status == BluetoothGatt.GATT_SUCCESS) { advertise(); advertiseFar(); } else advertiseAfter = SystemClock.elapsedRealtime() + 30_000; });
        }
        @Override public void onConnectionStateChange(BluetoothDevice d, int status, int state) {
            handler.post(() -> {
                if (!on) return;
                String a = d.getAddress();
                if (state == BluetoothProfile.STATE_CONNECTED) { if (idle.size() < 50) idle.put(d, SystemClock.elapsedRealtime()); return; }
                idle.remove(d);
                rooms.remove(a);
                Peer p = guest(d);
                if (p != null) lose(p, gone(p));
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
        if (p.central && !p.hurry && Reach.hurry(p.queue.size(), p.signal.way(), false)) hurry(p, true);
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
        lostAt = SystemClock.elapsedRealtime();
        aim();
        // The other link with that phone may be the one that is left out: it can be called again.
        for (String t : twins) quiet.remove(t);
        twins.clear();
        ears.down(p.link);
    }
}
