package com.pachatraiteur.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import io.capawesome.capacitorjs.plugins.firebase.messaging.FirebaseMessagingPlugin;
import java.util.Map;

/**
 * Replaces the plugin's own MessagingService (removed via tools:node="remove"
 * in AndroidManifest.xml) so NEW_ORDER pushes can be handled natively even
 * when the app is backgrounded/locked/killed.
 *
 * Why this class has to exist at all: a "notification"+"data" FCM message
 * (what every other notification type still uses, see fcm.ts) never reaches
 * onMessageReceived() while the app is backgrounded -- Android auto-displays
 * the notification and skips app code entirely. NEW_ORDER now sends a
 * data-only message instead (fcm.ts, gated to type=NEW_ORDER only) precisely
 * so onMessageReceived() always fires here, foreground or not, giving this
 * class the chance to start the persistent alert loop (OrderAlertService).
 *
 * Every call still forwards to FirebaseMessagingPlugin's own static handlers
 * so the plugin's existing JS-facing behavior (tokenReceived listener in
 * nativePush.ts, any future notificationReceived listener) keeps working
 * exactly as before -- this class only adds behavior, never removes any.
 */
public class OrderAlertMessagingService extends FirebaseMessagingService {
    private static final String TAG = "OrderAlert";
    private static final String CHANNEL_ID = "saovia_orders";

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        FirebaseMessagingPlugin.onNewToken(token);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        FirebaseMessagingPlugin.onMessageReceived(remoteMessage);

        Map<String, String> data = remoteMessage.getData();
        String type = data.get("type");
        Log.i(TAG, "onMessageReceived type=" + type + " isAppInForeground=" + MainActivity.isAppInForeground);

        // Server-driven stop signal (orders.status leaving 'pending' -- see
        // notify_restaurant_order_alert_resolved() migration): unlike
        // NEW_ORDER below, this must always run regardless of foreground
        // state or which device sent it -- it's what makes stopping the
        // alert reliable when the fire-and-forget JS call from
        // stopNativeOrderAlert() (orders-db.ts) never reaches this device
        // because the process was frozen (HiOS) when the user accepted on
        // this exact device, and it's also what stops every OTHER signed-in
        // device's own alert for the same order.
        if ("ORDER_ALERT_RESOLVED".equals(type)) {
            resolveOrderAlert(data.get("orderId"));
            return;
        }

        if (!"NEW_ORDER".equals(type)) {
            return;
        }
        // Foreground: Realtime + order-audio.ts (useOrdersAlert.ts) already
        // ring the same alert from the open /admin tab -- starting the
        // native loop too would double the sound, so this is the one place
        // that intentionally does nothing when the app is visible.
        if (MainActivity.isAppInForeground) {
            Log.i(TAG, "skipping native alert: app is in foreground");
            return;
        }

        String orderId = data.get("orderId");
        if (orderId == null || orderId.isEmpty()) {
            Log.i(TAG, "skipping native alert: no orderId in payload");
            return;
        }

        Log.i(TAG, "starting native alert for orderId=" + orderId);
        showOrderNotification(orderId, data.get("title"), data.get("body"));
        OrderAlertStore.add(getApplicationContext(), orderId);
        ContextCompat.startForegroundService(this, new Intent(this, OrderAlertService.class));
    }

    private void resolveOrderAlert(String orderId) {
        if (orderId == null || orderId.isEmpty()) {
            Log.i(TAG, "ORDER_ALERT_RESOLVED: no orderId in payload");
            return;
        }
        Log.i(TAG, "resolving native alert for orderId=" + orderId);
        boolean empty = OrderAlertStore.remove(getApplicationContext(), orderId);

        NotificationManager notificationManager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (notificationManager != null) {
            notificationManager.cancel("order-" + orderId, 0);
        }

        if (empty) {
            Log.i(TAG, "no pending orders left -- stopping OrderAlertService");
            stopService(new Intent(this, OrderAlertService.class));
        }
    }

    private void showOrderNotification(String orderId, String title, String body) {
        Intent openApp = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = openApp == null
                ? null
                : PendingIntent.getActivity(
                        this,
                        orderId.hashCode(),
                        openApp,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(this, CHANNEL_ID)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title != null ? title : "Nouvelle commande")
                        .setContentText(body != null ? body : "")
                        .setAutoCancel(true)
                        .setPriority(NotificationCompat.PRIORITY_HIGH);
        if (contentIntent != null) {
            builder.setContentIntent(contentIntent);
        }

        NotificationManager notificationManager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (notificationManager != null) {
            // tag = per-order, so a token/message retry for the same order
            // updates this one entry instead of stacking duplicates -- same
            // coalescing intent as the web push tag=event.id already uses.
            notificationManager.notify("order-" + orderId, 0, builder.build());
        }
    }
}
