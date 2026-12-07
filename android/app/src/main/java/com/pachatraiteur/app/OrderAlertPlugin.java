package com.pachatraiteur.app;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Local, app-only Capacitor plugin (not an npm package) -- the JS-side stop
 * signal for the native order alert loop. Called from
 * src/lib/orders-db.ts's updateOrderStatus() right after any status
 * transition succeeds, mirroring exactly how useOrdersAlert.ts already stops
 * the foreground chime the moment pendingCount reaches 0: same event
 * (a status transition away from "pending"), just also reaching the native
 * side so the alert keeps working when no JS is running to see it.
 */
@CapacitorPlugin(name = "OrderAlert")
public class OrderAlertPlugin extends Plugin {

    @PluginMethod
    public void stopAlert(PluginCall call) {
        String orderId = call.getString("orderId");
        if (orderId == null || orderId.isEmpty()) {
            call.reject("orderId is required");
            return;
        }
        boolean empty = OrderAlertStore.remove(getContext(), orderId);
        if (empty) {
            getContext().stopService(new Intent(getContext(), OrderAlertService.class));
        }
        call.resolve();
    }
}
