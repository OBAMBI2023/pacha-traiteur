import { Capacitor, registerPlugin } from "@capacitor/core";

// Local, app-only Capacitor plugin (android/app/src/main/java/com/saovia/food/OrderAlertPlugin.java) --
// not an npm package, just this app's own native bridge. Stops the native
// persistent alert loop (OrderAlertService) for one order id, or the whole
// loop if that was the last one still pending. No-op on web/PWA.
interface OrderAlertPlugin {
  stopAlert(options: { orderId: string }): Promise<void>;
}

const OrderAlert = registerPlugin<OrderAlertPlugin>("OrderAlert");

/**
 * Called after any order status transition succeeds (see
 * updateOrderStatus in orders-db.ts) so a device that started ringing for
 * this order via the native NEW_ORDER path stops immediately -- mirrors
 * useOrdersAlert.ts stopping the foreground chime the moment pendingCount
 * reaches 0, just reaching the native side too. Harmless no-op if this
 * device was never ringing for this order id.
 */
export async function stopNativeOrderAlert(orderId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await OrderAlert.stopAlert({ orderId });
  } catch (error) {
    console.error("[order-alert] stopAlert failed:", error);
  }
}
