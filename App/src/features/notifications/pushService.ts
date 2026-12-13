import { getOrCreateDeviceId, getPlatform } from "@/lib/device";
import * as Device from "expo-device";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export interface NotificationResponsePayload {
  notification?: {
    request?: {
      content?: {
        data?: Record<string, unknown>;
      };
    };
  };
  [key: string]: unknown;
}

const hasNotificationNativeModule =
  Platform.OS === "android"
    ? Boolean(requireOptionalNativeModule("ExpoTopicSubscriptionModule"))
    : Boolean(requireOptionalNativeModule("ExpoPushTokenManager"));

let Notifications: typeof import("expo-notifications") | null = null;

if (hasNotificationNativeModule) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require("expo-notifications");
    Notifications?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (err: unknown) {
    console.warn("[push] expo-notifications initialization failed:", err);
  }
}

export function addNotificationResponseListener(
  listener: (response: NotificationResponsePayload) => void,
): () => void {
  if (!Notifications?.addNotificationResponseReceivedListener) {
    return () => {};
  }
  try {
    const sub = Notifications.addNotificationResponseReceivedListener(
      listener as (response: unknown) => void,
    );
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

export async function registerForPush(): Promise<string | null> {
  if (!Notifications || !Device.isDevice) return null;

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("incoming_call", {
        name: "Incoming Calls",
        importance: Notifications.AndroidImportance.MAX,
        sound: "ringtone.wav",
        vibrationPattern: [0, 500, 500, 500],
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
      });
      await Notifications.setNotificationChannelAsync("default", {
        name: "Notifications",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") return null;

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: undefined,
    }).catch(() => null);

    const token = tokenData?.data ?? null;
    if (!token) return null;

    const deviceId = await getOrCreateDeviceId();
    const platform = getPlatform();

    const { api } = await import("@/api/client");
    await api.post("/users/devices/push-token", {
      deviceId,
      platform,
      pushToken: token,
    });

    return token;
  } catch (err: unknown) {
    console.warn("[push] registerForPush skipped:", err);
    return null;
  }
}
