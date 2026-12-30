import { usersApi } from "@/api/users";
import { useAuthStore } from "@/auth/authStore";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineBanner } from "@/components/OfflineBanner";
import { IncomingCallOverlay } from "@/features/calls/IncomingCallOverlay";
import { useCallSocket } from "@/features/calls/useCallSocket";
import {
  addNotificationResponseListener,
  registerForPush,
} from "@/features/notifications/pushService";
import { requestAppPermissions } from "@/lib/permissions";
import { ThemeProvider, useTheme } from "@/theme";
import { LoadingOverlay, ToastProvider } from "@/ui";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { Stack, router, useRootNavigationState } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * Mounted only after <Stack /> has initialized the NavigationContainer,
 * preventing "Couldn't find a navigation object" crashes inside useCallSocket.
 */
function NavigationRuntimeBridge() {
  const status = useAuthStore((s) => s.status);

  useCallSocket();

  // Notification tap → route
  useEffect(() => {
    const unsub = addNotificationResponseListener((response) => {
      const data = response?.notification?.request?.content?.data;
      if (
        data?.type === "call:incoming" ||
        data?.type === "call:random-incoming"
      ) {
        router.push("/(tabs)/home");
      }
    });
    return unsub;
  }, []);

  // Deep link handling
  useEffect(() => {
    const handleUrl = async (url: string) => {
      if (useAuthStore.getState().status !== "authenticated") return;
      try {
        const parsed = Linking.parse(url);
        const { hostname, path, queryParams } = parsed;

        if (
          hostname === "call" &&
          typeof path === "string" &&
          path.length > 1
        ) {
          const sessionUuid = path.replace(/^\//, "");
          if (sessionUuid) {
            router.push({ pathname: "/call/active", params: { sessionUuid } });
            return;
          }
        }
        if (hostname === "verification") {
          router.push("/verification/status" as never);
          return;
        }
        if (hostname === "settings") {
          router.push("/settings" as never);
          return;
        }
        if (hostname === "recharge" && path === "/success") {
          const rechargeUuid =
            typeof queryParams?.rechargeUuid === "string"
              ? queryParams.rechargeUuid
              : "";
          router.push({
            pathname: "/recharge/success",
            params: { rechargeUuid },
          });
          return;
        }
        if (hostname === "profile") {
          router.push("/(tabs)/profile" as never);
          return;
        }
        console.log("[deeplink] unhandled:", { hostname, path });
      } catch (err: unknown) {
        console.log("[deeplink] parse error:", err);
      }
    };

    const t = setTimeout(() => {
      Linking.getInitialURL()
        .then((url) => {
          if (url) handleUrl(url);
        })
        .catch(() => {});
    }, 800);

    const sub = Linking.addEventListener("url", (event) =>
      handleUrl(event.url),
    );

    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [status]);

  return <IncomingCallOverlay />;
}

function BootGate() {
  const { activeScheme } = useTheme();
  const status = useAuthStore((s) => s.status);
  const hydrate = useAuthStore((s) => s.hydrate);
  const rootNavigationState = useRootNavigationState();
  const isNavReady = Boolean(rootNavigationState?.key);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Register push token when authenticated
  useEffect(() => {
    if (status === "authenticated") {
      registerForPush().catch((err: unknown) => {
        console.log("[push] register failed", err);
      });
    }
  }, [status]);

  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: () => usersApi.getMe(),
    enabled: status === "authenticated",
    staleTime: 60_000,
    refetchOnMount: "always",
  });

  useEffect(() => {
    if (!me) return;
    const current = useAuthStore.getState().user;
    if (!current) return;

    const changed =
      current.publicId !== me.publicId ||
      current.verificationStatus !== me.verificationStatus ||
      current.verificationRejectionReason !== me.verificationRejectionReason ||
      current.verificationRejectionNote !== me.verificationRejectionNote ||
      current.walletBalance !== me.walletBalance ||
      current.isOnline !== me.isOnline ||
      current.avatarUrl !== me.avatarUrl ||
      current.nickname !== me.nickname;

    if (!changed) return;

    useAuthStore.getState().updateUser({
      publicId: me.publicId,
      verificationStatus: me.verificationStatus,
      verificationRejectionReason: me.verificationRejectionReason,
      verificationRejectionNote: me.verificationRejectionNote,
      walletBalance: me.walletBalance,
      isOnline: me.isOnline,
      avatarUrl: me.avatarUrl ?? current.avatarUrl ?? null,
      nickname: me.nickname,
    });
  }, [me]);

  return (
    <>
      <StatusBar style={activeScheme === "dark" ? "light" : "dark"} />
      {/* Keep <Stack /> always mounted so NavigationContainer is never unmounted during boot */}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: "transparent" },
        }}
      />
      {isNavReady && <NavigationRuntimeBridge />}
      <LoadingOverlay visible={status === "boot"} message="Loading ConnectX24…" />
    </>
  );
}

export default function RootLayout() {
  const hasRequestedPermissions = useRef(false);

  useEffect(() => {
    if (hasRequestedPermissions.current) return;
    hasRequestedPermissions.current = true;

    requestAppPermissions();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ErrorBoundary>
              <ToastProvider>
                <BootGate />
                <OfflineBanner />
              </ToastProvider>
            </ErrorBoundary>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
