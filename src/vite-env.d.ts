/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OWNER_EMAIL_HASH?: string;
  readonly VITE_OWNER_PASS_HASH?: string;
  readonly VITE_AUTH_SALT?: string;
  readonly VITE_ADMIN_GATE_HASH?: string;
  readonly VITE_ADMIN_GATE_SALT?: string;
  readonly VITE_API_PROXY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
