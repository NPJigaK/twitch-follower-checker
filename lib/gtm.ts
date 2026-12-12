import { debugLogger } from "./debugLogger";
import { readCallback } from "./oauthTransaction";

declare global {
  interface Window {
    dataLayer: Record<string, any>[];
  }
}

export const GTM_ID = "GTM-NDPCVWBM";

export const pageview = (route: string): void => {
  const url = readCallback(new URL(route, window.location.origin))?.path ?? route;
  debugLogger(`Logging pageview for ${url}`);
  window.dataLayer.push({
    event: "pageview",
    page: url,
  });
};
