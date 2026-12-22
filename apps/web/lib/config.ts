import { CircleClient, TESTNET } from "@circlesave/sdk";
import deployment from "../../../deployments/testnet.json";

/** What deploy-testnet.sh records. The demo section appears once the demo circle has started. */
export interface DemoStep {
  kind: string;
  actor: string;
  round?: number;
  label: string;
  hash: string;
  at: string;
  ledger: number;
}

export interface Deployment {
  contractId: string;
  wasmHash: string;
  deployedAt: string;
  token: { code: string; issuer: string; contract: string };
  transactions: { upload: string; deploy: string };
  demo?: {
    circleId: string;
    contribution: string;
    roundSecs: number;
    members: { name: string; address: string; collateral: string }[];
    steps: DemoStep[];
    completedAt?: string;
  };
}

export const DEPLOYMENT = deployment as Deployment;
export const NETWORK = TESTNET;

/** A different deployment can be used without rebuilding the JSON, e.g. for local testing. */
export const CONTRACT_ID = process.env.NEXT_PUBLIC_CONTRACT_ID || DEPLOYMENT.contractId;
export const TOKEN = DEPLOYMENT.token;
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || "";

let client: CircleClient | null = null;
export function circleClient(): CircleClient {
  client ??= new CircleClient({ network: NETWORK, contractId: CONTRACT_ID });
  return client;
}

export const FREQUENCIES = [
  { key: "hour", secs: 3_600 },
  { key: "day", secs: 86_400 },
  { key: "week", secs: 7 * 86_400 },
  { key: "2week", secs: 14 * 86_400 },
  { key: "4week", secs: 28 * 86_400 },
  { key: "30day", secs: 30 * 86_400 },
] as const;

export type FrequencyKey = (typeof FREQUENCIES)[number]["key"];

export function frequencyKey(secs: number): FrequencyKey | null {
  return FREQUENCIES.find((f) => f.secs === secs)?.key ?? null;
}
