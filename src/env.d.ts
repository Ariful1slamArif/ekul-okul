/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "1" exposes the app object for browser tests */
  readonly VITE_TEST_HOOK?: string;
  /** "1" when everything is packed into one HTML file (no service worker) */
  readonly VITE_SINGLE?: string;
}
