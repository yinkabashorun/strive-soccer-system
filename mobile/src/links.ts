import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { API_BASE } from "./config";

// Our own pages that live on the website (the Terms, the Privacy Policy,
// Support, the password reset) open in a sheet over the app with Done, so
// the person never leaves for Safari (punch list A20).
export function openSite(path: string): Promise<unknown> {
  return openSheet(`${API_BASE}${path}`);
}

// A whole https address the server sent (a lesson's download), in the same
// sheet. Anything that is not https is not opened at all.
export function openLink(url: string): Promise<unknown> {
  if (!isHttps(url)) return Promise.resolve();
  return openSheet(url);
}

// The Strive Elite checkout, and only that: it opens in Safari itself, not
// in the sheet over the app. A purchase made outside the app is what
// Apple's United States rule allows an app to link to (guideline
// 3.1.1(a)), so the checkout runs in the phone's own browser and the
// player comes back to the app when it is done (Coach Yinka, Nov 29 2026:
// "have it open in safari"). Anything that is not https is not opened.
export function openInSafari(url: string): Promise<unknown> {
  if (!isHttps(url)) return Promise.resolve();
  return Linking.openURL(url).catch(() => undefined);
}

// The Sunday live call's Zoom link (lib/elite/live-call.ts): handed to the
// phone, so the Zoom app opens it when it is installed and Safari when it
// is not. The server sends it only inside the join window, only to a
// member. Anything that is not https is not opened.
export function openZoom(url: string): Promise<unknown> {
  if (!isHttps(url)) return Promise.resolve();
  return Linking.openURL(url).catch(() => undefined);
}

export function isHttps(url: string): boolean {
  return /^https:\/\/[^\s/]+(\/\S*)?$/i.test(url);
}

function openSheet(url: string): Promise<unknown> {
  return WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    controlsColor: "#f2efe8",
    toolbarColor: "#000000",
  }).catch(() => undefined);
}
