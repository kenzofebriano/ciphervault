import { randomBytes } from "node:crypto";
import {
  recoverTypedDataAddress,
  verifyTypedData,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { config, isZeroAddress, normalizeAddress } from "../config.js";

/**
 * Exact EIP-712 RiskAttestation typed data definition.
 * Must match CipherVaultGovernor.sol byte-for-byte (docs/INTERFACE_SPEC.md Section 2).
 */
export const RISK_ATTESTATION_TYPES = {
  RiskAttestation: [
    { name: "vaultOwner", type: "address" },
    { name: "token", type: "address" },
    { name: "recipient", type: "address" },
    { name: "riskScore", type: "uint8" },
    { name: "expiry", type: "uint48" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export const EIP712_DOMAIN_NAME = "CipherVaultGovernor" as const;
export const EIP712_DOMAIN_VERSION = "1" as const;

const MAX_UINT48 = 0xffffffffffff; // 2^48 - 1
const BYTES32_HEX_RE = /^0x[0-9a-fA-F]{64}$/;

export interface RiskAttestationMessage {
  vaultOwner: Address;
  token: Address;
  recipient: Address;
  riskScore: number;
  expiry: number;
  nonce: Hex;
}

export interface SignedRiskAttestation extends RiskAttestationMessage {
  signature: Hex;
}

export interface SignRiskAttestationParams {
  vaultOwner: Address;
  token: Address;
  recipient: Address;
  riskScore: number;
  verifyingContract: Address;
  chainId?: number;
  expiry?: number;
  nonce?: Hex;
  privateKey?: Hex;
}

export function buildRiskAttestationDomain(
  verifyingContract: Address,
  chainId: number = config.chainId
) {
  const normalizedVerifyingContract = normalizeAddress(verifyingContract);
  if (isZeroAddress(normalizedVerifyingContract)) {
    throw new Error(
      "Invalid verifyingContract: zero address is not allowed for EIP-712 RiskAttestation"
    );
  }
  if (!Number.isSafeInteger(chainId) || chainId <= 0) {
    throw new Error(`Invalid EIP-712 chainId: ${String(chainId)}`);
  }

  return {
    name: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId,
    verifyingContract: normalizedVerifyingContract,
  } as const;
}

export function generateAttestationNonce(): Hex {
  return `0x${randomBytes(32).toString("hex")}`;
}

export async function signRiskAttestation(
  params: SignRiskAttestationParams
): Promise<SignedRiskAttestation> {
  if (!Number.isFinite(params.riskScore)) {
    throw new Error(
      `Invalid riskScore: expected finite number, received ${String(params.riskScore)}`
    );
  }
  if (params.riskScore < 0 || params.riskScore > 100) {
    throw new Error(
      `Invalid riskScore: must be within 0..100, received ${params.riskScore}`
    );
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiry = params.expiry ?? nowSeconds + config.attestationTtlSeconds;
  if (
    !Number.isSafeInteger(expiry) ||
    expiry <= nowSeconds ||
    expiry > MAX_UINT48
  ) {
    throw new Error(
      `Invalid expiry: must be a future uint48 unix timestamp, received ${String(expiry)}`
    );
  }

  const nonce = params.nonce ?? generateAttestationNonce();
  if (typeof nonce !== "string" || !BYTES32_HEX_RE.test(nonce)) {
    throw new Error(
      `Invalid nonce: must be a 32-byte 0x-prefixed hex string`
    );
  }

  const riskScore = Math.round(params.riskScore);
  const chainId = params.chainId ?? config.chainId;
  const domain = buildRiskAttestationDomain(params.verifyingContract, chainId);

  const message: RiskAttestationMessage = {
    vaultOwner: normalizeAddress(params.vaultOwner),
    token: normalizeAddress(params.token),
    recipient: normalizeAddress(params.recipient),
    riskScore,
    expiry,
    nonce,
  };

  const account = privateKeyToAccount(
    params.privateKey ?? config.firewallSignerPrivateKey
  );

  const signature = await account.signTypedData({
    domain,
    types: RISK_ATTESTATION_TYPES,
    primaryType: "RiskAttestation",
    message,
  });

  return {
    ...message,
    signature,
  };
}

export async function verifyRiskAttestation(params: {
  attestation: SignedRiskAttestation;
  verifyingContract: Address;
  expectedSigner?: Address;
  chainId?: number;
}): Promise<boolean> {
  const domain = buildRiskAttestationDomain(
    params.verifyingContract,
    params.chainId ?? config.chainId
  );

  const { signature, ...message } = params.attestation;

  return verifyTypedData({
    address: normalizeAddress(params.expectedSigner ?? config.firewallSignerAddress),
    domain,
    types: RISK_ATTESTATION_TYPES,
    primaryType: "RiskAttestation",
    message: {
      vaultOwner: normalizeAddress(message.vaultOwner),
      token: normalizeAddress(message.token),
      recipient: normalizeAddress(message.recipient),
      riskScore: message.riskScore,
      expiry: message.expiry,
      nonce: message.nonce,
    },
    signature,
  });
}

export async function recoverRiskAttestationSigner(params: {
  attestation: SignedRiskAttestation;
  verifyingContract: Address;
  chainId?: number;
}): Promise<Address> {
  const domain = buildRiskAttestationDomain(
    params.verifyingContract,
    params.chainId ?? config.chainId
  );

  const { signature, ...message } = params.attestation;

  return recoverTypedDataAddress({
    domain,
    types: RISK_ATTESTATION_TYPES,
    primaryType: "RiskAttestation",
    message: {
      vaultOwner: normalizeAddress(message.vaultOwner),
      token: normalizeAddress(message.token),
      recipient: normalizeAddress(message.recipient),
      riskScore: message.riskScore,
      expiry: message.expiry,
      nonce: message.nonce,
    },
    signature,
  });
}
