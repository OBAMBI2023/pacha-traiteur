package com.pachatraiteur.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Foreground service that repeats the SAOVIA new-order chime
 * (res/raw/saovia_new_order.wav, ~0.5s) natively -- independent of the
 * WebView/JS runtime, so it keeps ringing backgrounded or screen-locked.
 * Started only when OrderAlertStore has at least one pending order id,
 * stopped as soon as it's empty (never runs idle). No wake lock is
 * requested: MediaPlayer/AudioTrack already acquires whatever the platform
 * needs to keep audio flowing while the screen sleeps -- this service only
 * needs to keep making sound, never keep the screen on.
 *
 * Plays once, waits REPEAT_GAP_MS in silence, plays again -- a gapless
 * setLooping(true) on a 0.5s clip reads as one continuous drone rather than
 * a recognizable repeated chime, which real-device testing confirmed felt
 * relentless/too aggressive; this cadence gives the same "won't let up until
 * you act" urgency with an actual gap to breathe.
 *
 * AudioAttributes usage=USAGE_NOTIFICATION_EVENT plays through the
 * notification volume stream (same one the channel/DND settings already
 * govern for a one-shot notification sound) so this respects the user's
 * notification volume, silent mode and Do Not Disturb exactly like any
 * other notification sound would -- it does not bypass them.
 */
public class OrderAlertService extends Service {
    private static final String TAG = "OrderAlertService";
    private static final int SERVICE_NOTIFICATION_ID = 778899;
    private static final String SERVICE_CHANNEL_ID = "saovia_orders_service";
    private static final long REPEAT_GAP_MS = 1600;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer mediaPlayer;
    private boolean looping = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createServiceChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(SERVICE_NOTIFICATION_ID, buildServiceNotification());
        startLoopIfNeeded();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopLoop();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void startLoopIfNeeded() {
        if (looping) {
            return;
        }
        looping = true;
        playOnceThenScheduleNext();
    }

    private void playOnceThenScheduleNext() {
        if (!looping) {
            return;
        }
        try {
            releasePlayer();
            mediaPlayer = MediaPlayer.create(this, R.raw.saovia_new_order);
            if (mediaPlayer == null) {
                Log.e(TAG, "MediaPlayer.create returned null for saovia_new_order");
                return;
            }
            mediaPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                            .build());
            mediaPlayer.setOnCompletionListener(
                    mp -> handler.postDelayed(this::playOnceThenScheduleNext, REPEAT_GAP_MS));
            mediaPlayer.start();
        } catch (Exception exception) {
            Log.e(TAG, "Failed to play alert chime", exception);
        }
    }

    private void stopLoop() {
        looping = false;
        handler.removeCallbacksAndMessages(null);
        releasePlayer();
    }

    private void releasePlayer() {
        if (mediaPlayer == null) {
            return;
        }
        try {
            if (mediaPlayer.isPlaying()) {
                mediaPlayer.stop();
            }
        } catch (IllegalStateException ignored) {
            // Already stopped/released -- nothing to do.
        }
        mediaPlayer.release();
        mediaPlayer = null;
    }

    private void createServiceChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager == null) {
            return;
        }
        android.app.NotificationChannel channel = new android.app.NotificationChannel(
                SERVICE_CHANNEL_ID, "Alerte commandes en cours", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Indique qu'une alerte sonore de nouvelle commande est active");
        // Silent on purpose: the actual chime is the looping MediaPlayer
        // above, not this service's own required status notification --
        // giving this channel a sound too would double it.
        channel.setSound(null, null);
        notificationManager.createNotificationChannel(channel);
    }

    private Notification buildServiceNotification() {
        Intent openApp = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = openApp == null
                ? null
                : PendingIntent.getActivity(
                        this,
                        0,
                        openApp,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(this, SERVICE_CHANNEL_ID)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle("Commande(s) Pacha traiteur en attente")
                        .setContentText("Ouvrez l'application pour accepter ou refuser")
                        .setOngoing(true)
                        .setPriority(NotificationCompat.PRIORITY_LOW);
        if (contentIntent != null) {
            builder.setContentIntent(contentIntent);
        }
        return builder.build();
    }
}
