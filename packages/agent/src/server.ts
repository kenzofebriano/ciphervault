import cors from "cors";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { Address } from "viem";
import { handleAgentChat } from "./agent/intentEngine.js";
import {
  config,
  isZeroAddress,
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
const MAX_PROMPT_LENGTH = 1500;
const AMOUNT_UI_RE = /^\d+(?:\.\d{1,6})?$/;

export interface CreateAppOptions {
  skipRpc?: boolean;
  rateLimitMaxPerMinute?: number;
  forceRateLimitInTests?: boolean;
}

function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (config.allowedCorsOrigins.includes(origin)) return true;
  // Allow any localhost / 127.0.0.1 dev port outside production for seamless local demos
  if (
    process.env.NODE_ENV !== "production" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return true;
  }
  return false;
}

function validateChainId(raw: unknown): string | null {
  if (raw === undefined) return null;
  if (
    typeof raw !== "number" ||
    !Number.isSafeInteger(raw) ||
    raw !== config.chainId
  ) {
    return `Invalid 'chainId': this signer only attests for chainId ${config.chainId}`;
  }
  return null;
}

function validateGovernorAddress(raw: unknown): {
  error?: string;
  address?: Address;
} {
  if (raw !== undefined) {
    if (!safeIsAddress(raw) || isZeroAddress(raw)) {
      return {
        error:
          "Invalid 'governorAddress': must be a valid non-zero EVM contract address",
      };
    }
    return { address: normalizeAddress(raw) };
  }

  const resolved = resolveGovernorAddress();
  if (isZeroAddress(resolved)) {
    return {
      error:
        "No deployed CipherVaultGovernor configured; provide a non-zero 'governorAddress'",
    };
  }
  return { address: resolved };
}

function createRateLimiter(maxPerMinute: number, forceInTests: boolean) {
  const windowMs = 60_000;
  const maxEntries = 2000;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const isTestEnv =
      process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    if (isTestEnv && !forceInTests) {
      next();
      return;
    }

    const now = Date.now();
    // Bounded Map cleanup to prevent memory growth under IP floods
    if (buckets.size >= maxEntries) {
      for (const [key, entry] of buckets) {
        if (entry.resetAt <= now) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= maxEntries) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
    }

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const existing = buckets.get(ip);

    if (!existing || existing.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxPerMinute) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: "Rate limit exceeded. Please retry shortly.",
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.disable("x-powered-by");

  // Hardened security headers on every response
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedCorsOrigin(origin)) {
          callback(null, true);
        } else {
          // Do not throw an Error (which causes 500); cleanly deny CORS headers
          callback(null, false);
        }
      },
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: false,
    })
  );

  app.use(
    createRateLimiter(
      options.rateLimitMaxPerMinute ?? 60,
      Boolean(options.forceRateLimitInTests)
    )
  );

  app.use(express.json({ limit: "32kb" }));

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
  app.post(
    "/api/firewall/scan",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as {
          vaultOwner?: string;
          token?: string;
          recipient?: string;
          governorAddress?: string;
          amountUi?: string;
          chainId?: unknown;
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

        const chainIdErr = validateChainId(body.chainId);
        if (chainIdErr) {
          res.status(400).json({ error: chainIdErr });
          return;
        }

        const govCheck = validateGovernorAddress(body.governorAddress);
        if (govCheck.error) {
          res.status(400).json({ error: govCheck.error });
          return;
        }

        if (body.amountUi !== undefined) {
          if (
            typeof body.amountUi !== "string" ||
            !AMOUNT_UI_RE.test(body.amountUi.trim())
          ) {
            res.status(400).json({
              error:
                "Invalid 'amountUi': must be a non-negative decimal string with up to 6 decimal places",
            });
            return;
          }
        }

        const result = await scanRecipient({
          vaultOwner: normalizeAddress(body.vaultOwner),
          token: normalizeAddress(tokenRaw),
          recipient: normalizeAddress(body.recipient),
          governorAddress: govCheck.address,
          amountUi: body.amountUi?.trim(),
          chainId: config.chainId,
          skipRpc: options.skipRpc,
        });

        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // 3. POST /api/agent/chat
  app.post(
    "/api/agent/chat",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as {
          prompt?: string;
          vaultOwner?: string;
          governorAddress?: string;
          tokenAddress?: string;
          chainId?: unknown;
        };

        if (
          typeof body.prompt !== "string" ||
          body.prompt.trim().length === 0
        ) {
          res.status(400).json({
            error: "Missing or empty 'prompt' string",
          });
          return;
        }

        if (body.prompt.length > MAX_PROMPT_LENGTH) {
          res.status(400).json({
            error: `Prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters`,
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

        const chainIdErr = validateChainId(body.chainId);
        if (chainIdErr) {
          res.status(400).json({ error: chainIdErr });
          return;
        }

        const govCheck = validateGovernorAddress(body.governorAddress);
        if (govCheck.error) {
          res.status(400).json({ error: govCheck.error });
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
          governorAddress: govCheck.address,
          tokenAddress: normalizeAddress(tokenRaw),
          chainId: config.chainId,
          skipRpc: options.skipRpc,
        });

        res.json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  // 4. POST /api/redteam/simulate
  app.post(
    "/api/redteam/simulate",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as {
          scenario?: string;
          vaultOwner?: string;
          governorAddress?: string;
          chainId?: unknown;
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

        const chainIdErr = validateChainId(body.chainId);
        if (chainIdErr) {
          res.status(400).json({ error: chainIdErr });
          return;
        }

        const govCheck = validateGovernorAddress(body.governorAddress);
        if (govCheck.error) {
          res.status(400).json({ error: govCheck.error });
          return;
        }

        const simulation = await runRedTeamSimulation({
          scenario: body.scenario,
          vaultOwner: body.vaultOwner
            ? normalizeAddress(body.vaultOwner)
            : undefined,
          governorAddress: govCheck.address,
          chainId: config.chainId,
          skipRpc: options.skipRpc,
        });

        res.json(simulation);
      } catch (err) {
        next(err);
      }
    }
  );

  // Hardened error handling middleware
  app.use(
    (
      err: Error & { type?: string; status?: number; statusCode?: number },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      if (err.type === "entity.too.large" || err.status === 413) {
        res.status(413).json({
          error: "Request payload too large (max 32kb)",
        });
        return;
      }

      if (
        err instanceof SyntaxError &&
        (err.status === 400 || err.statusCode === 400)
      ) {
        res.status(400).json({
          error: "Malformed JSON request body",
        });
        return;
      }

      console.error("[ciphervault-agent] unhandled error:", err.message);
      res.status(500).json(
        process.env.NODE_ENV === "production"
          ? { error: "Internal server error" }
          : { error: "Internal server error", message: err.message }
      );
    }
  );

  return app;
}
