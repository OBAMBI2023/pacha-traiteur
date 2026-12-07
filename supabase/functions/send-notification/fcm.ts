// Minimal Firebase Cloud Messaging HTTP v1 sender for the Deno edge
// runtime. No firebase-admin dependency (that SDK targets Node, not Deno)
// -- this hand-rolls exactly what's needed: sign a service-account JWT with
// Web Crypto (RS256), exchange it for an OAuth2 access token, then POST one
// FCM v1 message per device token. Mirrors the "inert until secret is set"
// gate index.ts already uses for VAPID/webpush.

type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function parseServiceAccount(json: string): ServiceAccount {
  const parsed = JSON.parse(json);
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields");
  }
  return parsed;
}

function base64url(input: ArrayBuffer | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const contents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binaryDer = Uint8Array.from(atob(contents), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function getAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt > now + 60) {
    return cachedAccessToken.token;
  }

  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const key = await importPrivateKey(account.private_key);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${base64url(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!response.ok) {
    throw new Error(`FCM OAuth2 token exchange failed: ${response.status} ${await response.text()}`);
  }
  const data = await response.json();
  cachedAccessToken = { token: data.access_token, expiresAt: now + data.expires_in };
  return data.access_token;
}

export type FcmSendResult = { token: string; ok: boolean; unregistered: boolean };

/** Sends the same title/body/url/tag/type payload Web Push already carries, one FCM message per token. */
export async function sendFcmNotifications(
  serviceAccountJson: string,
  tokens: string[],
  notification: {
    title: string;
    body: string;
    url: string;
    tag: string;
    type: string;
    orderId?: string | null;
  },
): Promise<FcmSendResult[]> {
  const account = parseServiceAccount(serviceAccountJson);
  const accessToken = await getAccessToken(account);

  // NEW_ORDER and ORDER_ALERT_RESOLVED ship data-only (no top-level
  // `notification` block): a notification+data message never reaches app
  // code while the app is backgrounded -- Android auto-displays it directly
  // and skips onMessageReceived() entirely, which is exactly the hook
  // OrderAlertMessagingService.java needs, both to start the persistent
  // native alert loop for NEW_ORDER and to reliably stop it for
  // ORDER_ALERT_RESOLVED regardless of whether the WebView/JS is alive
  // (android/app/src/main/java/com/saovia/food/). Every other type keeps
  // the original notification+data shape untouched -- FCM still
  // auto-displays those exactly as before.
  const isNativeAlertSignal =
    (notification.type === "NEW_ORDER" || notification.type === "ORDER_ALERT_RESOLVED") &&
    !!notification.orderId;
  const message = isNativeAlertSignal
    ? {
        data: {
          type: notification.type,
          tag: notification.tag,
          url: notification.url,
          orderId: notification.orderId as string,
          title: notification.title,
          body: notification.body,
        },
        android: { priority: "high" },
      }
    : {
        notification: { title: notification.title, body: notification.body },
        data: { url: notification.url, tag: notification.tag, type: notification.type },
        android: { priority: "high" },
      };

  return Promise.all(
    tokens.map(async (token) => {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message: { token, ...message } }),
        },
      );
      if (response.ok) return { token, ok: true, unregistered: false };
      // UNREGISTERED/NOT_FOUND means the token is permanently gone (app
      // uninstalled, token rotated) -- same "drop it" reasoning as the
      // 404/410 handling for Web Push endpoints below in index.ts.
      const errorBody = await response.text();
      const unregistered = /UNREGISTERED|NOT_FOUND/.test(errorBody);
      return { token, ok: false, unregistered };
    }),
  );
}
