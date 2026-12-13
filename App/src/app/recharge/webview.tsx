import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Text } from "@/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, View } from "react-native";
import {
  WebView,
  WebViewMessageEvent,
  WebViewNavigation,
} from "react-native-webview";

// Optional native module: targets exact Android package (e.g. Amazon Pay, PhonePe, Paytm)
// instead of letting Android route all `upi://` URIs to the default UPI app (like Google Pay).
// Install via: npx expo install expo-intent-launcher
let IntentLauncher: {
  startActivityAsync: (
    activityAction: string,
    params?: {
      data?: string;
      packageName?: string;
      className?: string;
      flags?: number;
    },
  ) => Promise<unknown>;
} | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  IntentLauncher = require("expo-intent-launcher");
} catch {
  IntentLauncher = null;
}

const ANDROID_CHROME_UA =
  "Mozilla/5.0 (Linux; Android 13; SM-G981B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36";

const IOS_SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

// PayU requires payuHandleIntent=true in sessionStorage so hosted checkout fires UPI intents properly inside WebViews
const PAYU_INIT_JS = `
  try {
    sessionStorage.setItem("payuHandleIntent", "true");
    sessionStorage.setItem("payuCBVersion", "1.0.0");
  } catch (e) {}
  true;
`;

// Map known Android UPI package names to their direct native URI prefixes (fallback if IntentLauncher is unavailable)
const PACKAGE_TO_UPI_PREFIX: Record<string, string> = {
  "com.google.android.apps.nbu.paisa.user": "tez://upi/pay",
  "com.phonepe.app": "phonepe://pay",
  "net.one97.paytm": "paytmmp://pay",
  "in.org.npci.upiapp": "bhim://upi/pay",
  "com.dreamplug.androidapp": "credpay://upi/pay",
  "com.whatsapp": "whatsapp://pay",
  "com.mobikwik_new": "mobikwik://upi/pay",
  "com.freecharge.android": "freecharge://upi/pay",
};

const INTERNAL_WEBVIEW_SCHEMES = ["about:", "data:", "blob:", "javascript:"];

type ParsedIntentUri = {
  pathAndQuery: string;
  queryString: string;
  scheme?: string;
  pkg?: string;
  fallbackUrl?: string;
};

function parseAndroidIntentUri(url: string): ParsedIntentUri {
  const withoutPrefix = url.replace(/^intent:\/\//i, "");
  const [rawPathAndQuery = "", intentMeta = ""] =
    withoutPrefix.split("#Intent;");

  const queryIndex = rawPathAndQuery.indexOf("?");
  const queryString =
    queryIndex >= 0 ? rawPathAndQuery.slice(queryIndex + 1) : "";

  let scheme: string | undefined;
  let pkg: string | undefined;
  let fallbackUrl: string | undefined;

  for (const part of intentMeta.split(";")) {
    if (!part || part === "end") continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx < 0) continue;
    const key = part.slice(0, eqIdx);
    const val = part.slice(eqIdx + 1);

    if (key === "scheme") scheme = val;
    else if (key === "package") pkg = val;
    else if (key === "S.browser_fallback_url") {
      try {
        fallbackUrl = decodeURIComponent(val);
      } catch {
        fallbackUrl = val;
      }
    }
  }

  return {
    pathAndQuery: rawPathAndQuery,
    queryString,
    scheme,
    pkg,
    fallbackUrl,
  };
}

function buildUpiLaunchCandidates(url: string): {
  parsed?: ParsedIntentUri;
  candidates: string[];
  fallbackWebUrl?: string;
} {
  const candidates: string[] = [];
  let fallbackWebUrl: string | undefined;
  let parsed: ParsedIntentUri | undefined;

  if (/^intent:\/\//i.test(url)) {
    parsed = parseAndroidIntentUri(url);
    fallbackWebUrl = parsed.fallbackUrl;

    // 1. If a specific UPI app package has a dedicated scheme, try it
    if (parsed.pkg && PACKAGE_TO_UPI_PREFIX[parsed.pkg] && parsed.queryString) {
      candidates.push(
        `${PACKAGE_TO_UPI_PREFIX[parsed.pkg]}?${parsed.queryString}`,
      );
    }

    // 2. Try the scheme embedded in the intent URI (e.g., tez://, phonepe://, paytmmp://, upi://)
    if (
      parsed.scheme &&
      parsed.scheme !== "http" &&
      parsed.scheme !== "https"
    ) {
      candidates.push(`${parsed.scheme}://${parsed.pathAndQuery}`);
    }

    // 3. Universal UPI fallback
    if (parsed.queryString) {
      candidates.push(`upi://pay?${parsed.queryString}`);
    }
  } else {
    candidates.push(url);

    const qIdx = url.indexOf("?");
    if (qIdx >= 0 && !/^upi:\/\//i.test(url)) {
      const qs = url.slice(qIdx + 1);
      if (qs.includes("pa=")) {
        candidates.push(`upi://pay?${qs}`);
      }
    }
  }

  return {
    parsed,
    candidates: Array.from(new Set(candidates)),
    fallbackWebUrl,
  };
}

export default function PayUWebViewScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const webViewRef = useRef<WebView<{}>>(null);
  const params = useLocalSearchParams<{
    url: string;
    paramsJson: string;
    rechargeUuid: string;
  }>();

  const [loading, setLoading] = useState(true);

  const baseUrl = useMemo(() => {
    try {
      return new URL(params.url || "https://secure.payu.in").origin;
    } catch {
      return "https://secure.payu.in";
    }
  }, [params.url]);

  const html = useMemo(() => {
    const payuParams = JSON.parse(params.paramsJson || "{}") as Record<
      string,
      string
    >;
    const fields = Object.entries(payuParams)
      .map(
        ([k, v]) =>
          `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(
            String(v),
          )}" />`,
      )
      .join("\n");

    return `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
        </head>
        <body onload="document.forms[0].submit()">
          <form method="POST" action="${escapeHtml(params.url ?? "")}">
            ${fields}
          </form>
        </body>
      </html>
    `;
  }, [params.url, params.paramsJson]);

  const closeWithSuccess = () => {
    router.replace({
      pathname: "/recharge/success",
      params: { rechargeUuid: params.rechargeUuid },
    });
  };

  const openExternalPaymentUrl = async (url: string) => {
    const { parsed, candidates, fallbackWebUrl } =
      buildUpiLaunchCandidates(url);

    console.log("[payu-webview] launching external UPI/intent:", {
      raw: url,
      pkg: parsed?.pkg,
      scheme: parsed?.scheme,
      candidates,
    });

    // On Android, when PayU specifies a target package (e.g. Amazon Pay, PhonePe, Paytm, GPay),
    // launch that exact package via IntentLauncher so Android does NOT route `upi://` to Google Pay by default.
    if (Platform.OS === "android" && IntentLauncher && parsed?.pkg) {
      const targetData =
        parsed.scheme && parsed.scheme !== "http" && parsed.scheme !== "https"
          ? `${parsed.scheme}://${parsed.pathAndQuery}`
          : parsed.queryString
            ? `upi://pay?${parsed.queryString}`
            : undefined;

      if (targetData) {
        try {
          await IntentLauncher.startActivityAsync(
            "android.intent.action.VIEW",
            {
              data: targetData,
              packageName: parsed.pkg,
            },
          );
          return;
        } catch (err) {
          console.log(
            "[payu-webview] targeted package launch failed:",
            parsed.pkg,
            err,
          );
          // If the user explicitly tapped an app that is not installed, tell them instead of silently opening Google Pay
          showToast(
            "Selected UPI app is not installed on this device. Please pick another UPI app or pay using UPI ID.",
            "warning",
          );
          return;
        }
      }
    }

    // Fallback for iOS, generic `upi://pay` links without a package, or builds without expo-intent-launcher
    for (const candidate of candidates) {
      try {
        await Linking.openURL(candidate);
        return;
      } catch (err) {
        console.log("[payu-webview] candidate failed:", candidate, err);
      }
    }

    if (
      fallbackWebUrl &&
      (fallbackWebUrl.startsWith("http://") ||
        fallbackWebUrl.startsWith("https://"))
    ) {
      webViewRef.current?.injectJavaScript(
        `window.location.href = ${JSON.stringify(fallbackWebUrl)}; true;`,
      );
      return;
    }

    showToast(
      "Could not open UPI app. Please check that a UPI app is installed or pay using your UPI ID.",
      "warning",
    );
  };

  const onShouldStartLoadWithRequest = (request: WebViewNavigation) => {
    const url = request.url ?? "";

    // Allow internal WebView URLs (initial HTML form, PayU hidden iframes)
    if (
      !url ||
      INTERNAL_WEBVIEW_SCHEMES.some((prefix) =>
        url.toLowerCase().startsWith(prefix),
      )
    ) {
      return true;
    }

    if (url.startsWith("http://") || url.startsWith("https://")) {
      if (
        url.includes("/recharges/payu/callback") ||
        url.includes("CALLBACK_PROCESSED")
      ) {
        closeWithSuccess();
        return false;
      }
      return true;
    }

    // External UPI / intent:// / PSP deep link
    void openExternalPaymentUrl(url);
    return false;
  };

  const onNavigationStateChange = (navState: WebViewNavigation) => {
    const url = navState.url ?? "";
    if (
      url.includes("/recharges/payu/callback") ||
      url.includes("CALLBACK_PROCESSED")
    ) {
      closeWithSuccess();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {loading ? (
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator color={colors.rose} />
          <Text
            variant="caption"
            color="textSecondary"
            style={{ marginTop: 8 }}
          >
            Loading secure payment…
          </Text>
        </View>
      ) : null}

      <WebView
        ref={webViewRef}
        originWhitelist={["*"]}
        source={{ html, baseUrl }}
        userAgent={
          Platform.OS === "android" ? ANDROID_CHROME_UA : IOS_SAFARI_UA
        }
        injectedJavaScriptBeforeContentLoaded={PAYU_INIT_JS}
        injectedJavaScript={PAYU_INIT_JS}
        setSupportMultipleWindows={false}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onNavigationStateChange={onNavigationStateChange}
        onMessage={(event: WebViewMessageEvent) => {
          const data = event.nativeEvent.data ?? "";
          console.log("[payu-webview] postMessage:", data);
          if (data.includes("CALLBACK_PROCESSED_SUCCESSFULLY")) {
            closeWithSuccess();
          }
        }}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        allowsInlineMediaPlayback
        mixedContentMode="always"
        thirdPartyCookiesEnabled
        {...(Platform.OS === "ios" ? { sharedCookiesEnabled: true } : {})}
      />
    </View>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
