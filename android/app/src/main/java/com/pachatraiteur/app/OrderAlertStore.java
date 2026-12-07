package com.pachatraiteur.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * Persisted set of order ids currently "ringing" (received via NEW_ORDER
 * while backgrounded, not yet resolved by this device). SharedPreferences
 * rather than an in-memory static so the set survives the process being
 * killed and restarted by a fresh FCM delivery -- mirrors the same
 * "pendingCount" concept useOrdersAlert.ts already keeps in React state, just
 * durable instead of in-memory since native code can't rely on the JS/React
 * tree being alive at all.
 */
final class OrderAlertStore {
    private static final String PREFS_NAME = "order_alert_store";
    private static final String KEY_PENDING_ORDER_IDS = "pending_order_ids";

    private OrderAlertStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static synchronized void add(Context context, String orderId) {
        SharedPreferences p = prefs(context);
        Set<String> current = new HashSet<>(p.getStringSet(KEY_PENDING_ORDER_IDS, Collections.emptySet()));
        current.add(orderId);
        p.edit().putStringSet(KEY_PENDING_ORDER_IDS, current).apply();
    }

    /** Returns true if the set is now empty (nothing left to alert for). */
    static synchronized boolean remove(Context context, String orderId) {
        SharedPreferences p = prefs(context);
        Set<String> current = new HashSet<>(p.getStringSet(KEY_PENDING_ORDER_IDS, Collections.emptySet()));
        current.remove(orderId);
        p.edit().putStringSet(KEY_PENDING_ORDER_IDS, current).apply();
        return current.isEmpty();
    }

    static synchronized boolean isEmpty(Context context) {
        return prefs(context).getStringSet(KEY_PENDING_ORDER_IDS, Collections.emptySet()).isEmpty();
    }

    static synchronized void clear(Context context) {
        prefs(context).edit().remove(KEY_PENDING_ORDER_IDS).apply();
    }
}
