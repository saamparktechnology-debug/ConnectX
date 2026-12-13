import { requireOptionalNativeModule } from "expo-modules-core";
import { Alert, Linking, PermissionsAndroid, Platform } from "react-native";

export async function requestAppPermissions(): Promise<void> {
  try {
    let micGranted = true;
    let notifGranted = true;

    if (Platform.OS === "android") {
      const permissionsToRequest: (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS][] =
        [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];

      // Android 13 (API 33)+ requires runtime POST_NOTIFICATIONS permission
      if (Number(Platform.Version) >= 33) {
        permissionsToRequest.push(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
      }

      const results =
        await PermissionsAndroid.requestMultiple(permissionsToRequest);

      micGranted =
        results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
        PermissionsAndroid.RESULTS.GRANTED;

      if (Number(Platform.Version) >= 33) {
        notifGranted =
          results[PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS] ===
          PermissionsAndroid.RESULTS.GRANTED;
      }
    } else if (Platform.OS === "ios") {
      const hasIosPushModule = Boolean(
        requireOptionalNativeModule("ExpoPushTokenManager"),
      );
      if (hasIosPushModule) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Notifications = require("expo-notifications");
        const { status } = await Notifications.requestPermissionsAsync();
        notifGranted = status === "granted";
      }
    }

    if (!micGranted || !notifGranted) {
      Alert.alert(
        "Permissions Required",
        "ConnectX needs Microphone and Notification access so you can place and receive calls.",
        [
          { text: "Later", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ],
      );
    }
  } catch (err: unknown) {
    console.warn("[permissions] Startup permission check failed:", err);
  }
}
