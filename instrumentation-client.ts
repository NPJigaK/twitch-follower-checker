import { captureOAuthCallback } from "./lib/oauthTransaction";

// The Pages Router snapshots asPath before hydration and can restore it when
// hydrating a static export with a query. Clean it before that first read.
captureOAuthCallback();
