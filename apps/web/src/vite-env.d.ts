/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOVERNOR_ADDRESS?: string;
  readonly VITE_AGENT_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
