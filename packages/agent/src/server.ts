import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Address } from "viem";
import { handleAgentChat } from "./agent/intentEngine.js";
import {
  config,
  normalizeAddress,
  resolveGovernorAddress,
  safeIsAddress,
} from "./config.js";
import { DEMO_TARGETS, scanRecipient } from "./firewall/scanner.js";
import {
  isRedTeamScenario,
  RED_TEAM_SCENARIOS,
  runRedTeamSimulation,
} from "./redteam/simulator.js";

const DEFAULT_FALLBACK_OWNER: Address = normalizeAddress(
  "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
);

export interface CreateAppOptions {
  skipRpc?: boolean;
}

function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (config.allowedCorsOrigins.includes(origin)) return true;
  // Allow any localhost / 127.0.0.1 dev port for seamless local hackathon demos
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedCorsOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));

  // 1. GET /api/health
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: config.serviceName,
      chainId: config.chainId,
      agentAddress: config.agentAddress,
      firewallSignerAddress: config.firewallSignerAddress,
      governorAddress: resolveGovernorAddress(),
      contracts: {
        cUSDCMock: config.contracts.cUSDCMock,
        usdcMock: config.contracts.usdcMock,
      },
      usingDemoKeys: config.usingDemoKeys,
      geminiEnabled: Boolean(config.geminiApiKey),
    });
  });

  // Bonus endpoint for frontend one-click demo showcase targets
  app.get("/api/demo-targets", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      chainId: config.chainId,
      targets: DEMO_TARGETS,
      redTeamScenarios: RED_TEAM_SCENARIOS,
    });
  });

  // 2. POST /api/firewall/scan
  app.post("/api/firewall/scan", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        vaultOwner?: string;
        token?: string;
        recipient?: string;
        governorAddress?: string;
        amountUi?: string;
        chainId?: number;
      };

      if (!body.recipient || !safeIsAddress(body.recipient)) {
        res.status(400).json({
          error: "Invalid or missing 'recipient' EVM address",
        });
        return;
      }

      if (!body.vaultOwner || !safeIsAddress(body.vaultOwner)) {
        res.status(400).json({
          error: "Invalid or missing 'vaultOwner' EVM address",
        });
        return;
      }

      const tokenRaw = body.token ?? config.contracts.cUSDCMock;
      if (!safeIsAddress(tokenRaw)) {
        res.status(400).json({
          error: "Invalid 'token' EVM address",
        });
        return;
      }

      if (body.governorAddress && !safeIsAddress(body.governorAddress)) {
        res.status(400).json({
          error: "Invalid 'governorAddress' EVM address",
        });
        return;
      }

      const result = await scanRecipient({
        vaultOwner: normalizeAddress(body.vaultOwner),
        token: normalizeAddress(tokenRaw),
        recipient: normalizeAddress(body.recipient),
        governorAddress: body.governorAddress
          ? normalizeAddress(body.governorAddress)
          : undefined,
        amountUi: body.amountUi,
        chainId: typeof body.chainId === "number" ? body.chainId : undefined,
        skipRpc: options.skipRpc,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // 3. POST /api/agent/chat
  app.post("/api/agent/chat", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        vaultOwner?: string;
        governorAddress?: string;
        tokenAddress?: string;
        chainId?: number;
      };

      if (typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
        res.status(400).json({
          error: "Missing or empty 'prompt' string",
        });
        return;
      }

      const vaultOwnerRaw = body.vaultOwner ?? DEFAULT_FALLBACK_OWNER;
      if (!safeIsAddress(vaultOwnerRaw)) {
        res.status(400).json({
          error: "Invalid 'vaultOwner' EVM address",
        });
        return;
      }

      if (body.governorAddress && !safeIsAddress(body.governorAddress)) {
        res.status(400).json({
          error: "Invalid 'governorAddress' EVM address",
        });
        return;
      }

      const tokenRaw = body.tokenAddress ?? config.contracts.cUSDCMock;
      if (!safeIsAddress(tokenRaw)) {
        res.status(400).json({
          error: "Invalid 'tokenAddress' EVM address",
        });
        return;
      }

      const response = await handleAgentChat({
        prompt: body.prompt,
        vaultOwner: normalizeAddress(vaultOwnerRaw),
        governorAddress: body.governorAddress
          ? normalizeAddress(body.governorAddress)
          : undefined,
        tokenAddress: normalizeAddress(tokenRaw),
        chainId: typeof body.chainId === "number" ? body.chainId : undefined,
        skipRpc: options.skipRpc,
      });

      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  // 4. POST /api/redteam/simulate
  app.post("/api/redteam/simulate", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        scenario?: string;
        vaultOwner?: string;
        governorAddress?: string;
        chainId?: number;
      };

      if (!isRedTeamScenario(body.scenario)) {
        res.status(400).json({
          error: `Invalid 'scenario'. Must be one of: ${RED_TEAM_SCENARIOS.join(", ")}`,
        });
        return;
      }

      if (body.vaultOwner && !safeIsAddress(body.vaultOwner)) {
        res.status(400).json({
          error: "Invalid 'vaultOwner' EVM address",
        });
        return;
      }

      if (body.governorAddress && !safeIsAddress(body.governorAddress)) {
        res.status(400).json({
          error: "Invalid 'governorAddress' EVM address",
        });
        return;
      }

      const simulation = await runRedTeamSimulation({
        scenario: body.scenario,
        vaultOwner: body.vaultOwner ? normalizeAddress(body.vaultOwner) : undefined,
        governorAddress: body.governorAddress
          ? normalizeAddress(body.governorAddress)
          : undefined,
        chainId: typeof body.chainId === "number" ? body.chainId : undefined,
        skipRpc: options.skipRpc,
      });

      res.json(simulation);
    } catch (err) {
      next(err);
    }
  });

  // Error handling middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error("[ciphervault-agent] unhandled error:", err.message);
    res.status(500).json({
      error: "Internal server error",
      message: err.message,
    });
  });

  return app;
}
