/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOVERNOR_ADDRESS?: string;
  readonly VITE_AGENT_API_URL?: string;
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
