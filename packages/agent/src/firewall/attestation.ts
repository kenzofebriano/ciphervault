import { randomBytes } from "node:crypto";
import {
  recoverTypedDataAddress,
  verifyTypedData,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { config, normalizeAddress } from "../config.js";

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
  return {
    name: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId,
    verifyingContract: normalizeAddress(verifyingContract),
  } as const;
}

export function generateAttestationNonce(): Hex {
  return `0x${randomBytes(32).toString("hex")}`;
}

export async function signRiskAttestation(
  params: SignRiskAttestationParams
): Promise<SignedRiskAttestation> {
  const riskScore = Math.max(0, Math.min(100, Math.round(params.riskScore)));
  const expiry =
    params.expiry ??
    Math.floor(Date.now() / 1000) + config.attestationTtlSeconds;
  const nonce = params.nonce ?? generateAttestationNonce();

  const message: RiskAttestationMessage = {
    vaultOwner: normalizeAddress(params.vaultOwner),
    token: normalizeAddress(params.token),
    recipient: normalizeAddress(params.recipient),
    riskScore,
    expiry,
    nonce,
  };

  const domain = buildRiskAttestationDomain(
    params.verifyingContract,
    params.chainId ?? config.chainId
  );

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
