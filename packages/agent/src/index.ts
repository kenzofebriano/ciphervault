import { config, resolveGovernorAddress } from "./config.js";
import { createApp } from "./server.js";

const app = createApp();

app.listen(config.port, () => {
  console.log(
    `[ciphervault-agent] listening on http://localhost:${config.port} (chainId=${config.chainId})`
  );
  console.log(
    `[ciphervault-agent] firewallSigner=${config.firewallSignerAddress} agent=${config.agentAddress}`
  );
  console.log(
    `[ciphervault-agent] governor=${resolveGovernorAddress()} cUSDCMock=${config.contracts.cUSDCMock}`
  );
  if (config.usingDemoKeys) {
    console.log(
      "[ciphervault-agent] NOTE: Using deterministic DEMO keys (override via .env for custom testnet deployments)"
    );
  }
});
