import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL || "https://libraryos-india.vercel.app";

const config: CapacitorConfig = {
  appId: "in.chapteratoz.app",
  appName: "ChapterAtoZ",
  webDir: "mobile-shell",
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith("http://"),
    errorPath: "index.html",
    allowNavigation: [
      "libraryos-india.vercel.app",
      "*.razorpay.com",
      "checkout.razorpay.com",
      "api.razorpay.com",
      "*.cashfree.com",
    ],
  },
  android: {
    backgroundColor: "#F7F7F5",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: "#F7F7F5",
    contentInset: "automatic",
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: "#F7F7F5",
      androidSplashResourceName: "splash",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#F7F7F5",
    },
  },
};

export default config;
