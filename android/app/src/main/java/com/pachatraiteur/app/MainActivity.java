package com.pachatraiteur.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;
import com.google.firebase.messaging.FirebaseMessaging;

// Diagnostic-only: logs the FCM token via Log.i (this device's logcat
// defaults every unconfigured tag to Info, silently dropping Log.d) so it
// can be read with `adb logcat`, to prove native token retrieval works
// before wiring this into the JS layer (which can't be exercised locally --
// see capacitor.config.ts, the WebView loads the live production site).
public class MainActivity extends BridgeActivity {
    private static final String TAG = "NativePush";
    private static final int NOTIFICATION_PERMISSION_REQUEST_CODE = 4321;

    // Dedicated channel for NEW_ORDER pushes so they ring the SAOVIA chime
    // (res/raw/saovia_new_order.wav) instead of Firebase Messaging's built-in
    // "fcm_fallback_notification_channel" (used when a background FCM
    // notification+data message carries no explicit android.notification.
    // channel_id -- see supabase/functions/send-notification/fcm.ts, which
    // sets this id only for type=NEW_ORDER). Android channels are immutable
    // once created -- sound/importance changes here never retroactively
    // apply to a device that already has this exact channel id; ship a new
    // id (e.g. "saovia_orders_v2") if this ever needs to change post-launch.
    private static final String ORDERS_CHANNEL_ID = "saovia_orders";

    // Read by OrderAlertMessagingService to decide whether a NEW_ORDER data
    // message should start the native alert loop: while the app is visible,
    // Realtime + useOrdersAlert.ts/order-audio.ts already ring the same
    // alert from the open /admin tab, so the native path stays silent here
    // to avoid a double sound. Set from onStart/onStop rather than
    // onResume/onPause -- those fire around transient system dialogs
    // (permission prompts, etc.) which would otherwise flip this
    // unnecessarily.
    static volatile boolean isAppInForeground = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrderAlertPlugin.class);
        super.onCreate(savedInstanceState);

        createOrdersNotificationChannel();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this, new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION_REQUEST_CODE);
        } else {
            Log.i(TAG, "notification permission: granted (pre-13 or already granted)");
            fetchFcmToken();
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        isAppInForeground = true;
        Log.i(TAG, "onStart: isAppInForeground=true");
    }

    @Override
    public void onStop() {
        isAppInForeground = false;
        Log.i(TAG, "onStop: isAppInForeground=false");
        super.onStop();
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST_CODE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            Log.i(TAG, "notification permission: " + (granted ? "granted" : "denied"));
            fetchFcmToken();
        }
    }

    private void fetchFcmToken() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful()) {
                Log.e(TAG, "getToken failed", task.getException());
                return;
            }
            Log.i(TAG, "FCM token retrieved successfully");
        });
    }

    // Idempotent by construction: NotificationManager.createNotificationChannel()
    // is a no-op when a channel with this exact id already exists, so calling
    // this on every app launch is safe and never resets a user's own
    // volume/vibration overrides for the channel. No-op below API 26, where
    // channels don't exist and android.notification.channel_id in the FCM
    // payload is simply ignored by the OS.
    private void createOrdersNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager == null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
                ORDERS_CHANNEL_ID, "Nouvelles commandes Pacha traiteur", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Notifications de nouvelles commandes");
        channel.enableVibration(true);
        Uri soundUri = Uri.parse(
                ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/raw/saovia_new_order");
        AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .build();
        channel.setSound(soundUri, audioAttributes);
        notificationManager.createNotificationChannel(channel);
    }
}
