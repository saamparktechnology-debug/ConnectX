const { withAndroidManifest } = require("@expo/config-plugins");

const UPI_SCHEMES = [
  "upi",
  "tez",
  "gpay",
  "phonepe",
  "ppe",
  "paytmmp",
  "paytm",
  "bhim",
  "amazonpay",
  "credpay",
  "mobikwik",
  "freecharge",
  "whatsapp",
  "slice-upi",
  "navipay",
];

const UPI_PACKAGES = [
  "com.google.android.apps.nbu.paisa.user", // Google Pay
  "com.phonepe.app", // PhonePe
  "net.one97.paytm", // Paytm
  "in.org.npci.upiapp", // BHIM
  "in.amazon.mShop.android.shopping", // Amazon Pay
  "com.dreamplug.androidapp", // CRED
  "com.whatsapp", // WhatsApp Pay
  "com.mobikwik_new", // MobiKwik
  "com.freecharge.android", // FreeCharge
  "com.naviapp", // Navi
  "com.csam.icici.bank.imobile", // iMobile Pay
  "com.sbi.lotusintouch", // YONO SBI
];

/**
 * Expo Config Plugin that injects Android 11+ (API 30+) <queries> entries
 * for UPI intent schemes and popular Indian UPI PSP packages into AndroidManifest.xml.
 */
module.exports = function withUpiQueries(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [{}];
    } else if (manifest.queries.length === 0) {
      manifest.queries.push({});
    }

    const queriesNode = manifest.queries[0];
    if (!Array.isArray(queriesNode.intent)) {
      queriesNode.intent = [];
    }
    if (!Array.isArray(queriesNode.package)) {
      queriesNode.package = [];
    }

    const existingSchemes = new Set();
    for (const intent of queriesNode.intent) {
      const dataList = Array.isArray(intent.data) ? intent.data : [];
      for (const d of dataList) {
        if (d?.$?.["android:scheme"]) {
          existingSchemes.add(
            `${d.$["android:scheme"]}:${d.$["android:host"] || ""}`,
          );
        }
      }
    }

    // PayU official generic UPI pay intent
    if (!existingSchemes.has("upi:pay")) {
      queriesNode.intent.push({
        action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
        category: [
          { $: { "android:name": "android.intent.category.BROWSABLE" } },
        ],
        data: [{ $: { "android:scheme": "upi", "android:host": "pay" } }],
      });
      existingSchemes.add("upi:pay");
    }

    // Scheme-level VIEW intents for all major UPI apps
    for (const scheme of UPI_SCHEMES) {
      const key = `${scheme}:`;
      if (existingSchemes.has(key)) continue;
      queriesNode.intent.push({
        action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
        category: [
          { $: { "android:name": "android.intent.category.BROWSABLE" } },
        ],
        data: [{ $: { "android:scheme": scheme } }],
      });
      existingSchemes.add(key);
    }

    const existingPackages = new Set(
      queriesNode.package
        .map((p) => p?.$?.["android:name"])
        .filter(Boolean),
    );

    for (const pkg of UPI_PACKAGES) {
      if (existingPackages.has(pkg)) continue;
      queriesNode.package.push({
        $: { "android:name": pkg },
      });
      existingPackages.add(pkg);
    }

    return config;
  });
};
