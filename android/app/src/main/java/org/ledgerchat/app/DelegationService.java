package org.ledgerchat.app;



import android.annotation.SuppressLint;
import android.app.Notification;
import org.ledgerchat.app.call.Ring;

public class DelegationService extends
        com.google.androidbrowserhelper.trusted.DelegationService {
    @SuppressLint("MissingPermission") // without it the library says that it was not shown
    @Override
    public boolean onNotifyNotificationWithChannel(String platformTag, int platformId, Notification notification, String channelName) {
        return Ring.draw(this, platformTag, platformId, notification) || super.onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName);
    }

    @Override
    public void onCancelNotification(String platformTag, int platformId) {
        Ring.over(platformTag);
        super.onCancelNotification(platformTag, platformId);
    }

    @Override
    public void onCreate() {
        super.onCreate();

        
    }
}

