import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Asset,
  Keypair,
  Operation,
  rpc,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { CircleClient, keypairSigner, TESTNET, type Signer } from "@circlesave/sdk";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEPLOYMENT_FILE = join(ROOT, "deployments", "testnet.json");
const SECRETS_FILE = join(ROOT, ".secrets", "testnet-keys.json");

// Optional local settings (see .env.example). Variables already set in the environment win.
if (existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));

export const net = TESTNET;
export const server = new rpc.Server(net.rpcUrl);
export const USDC = new Asset(net.usdc.code, net.usdc.issuer);

export interface Step {
  /** create | join | confirm | start | contribute | settle | claim */
  kind: string;
  /** Demo member name, or "keeper" for settlement. */
  actor: string;
  round?: number;
  label: string;
  hash: string;
  at: string;
  ledger: number;
}

export interface Deployment {
  network: "testnet";
  rpcUrl: string;
  networkPassphrase: string;
  contractId: string;
  wasmHash: string;
  deployer: string;
  token: { code: string; issuer: string; contract: string };
  deployedAt: string;
  transactions: { upload: string; deploy: string };
  demo?: {
    circleId: string;
    contribution: string;
    roundSecs: number;
    members: { name: string; address: string; collateral: string }[];
    steps: Step[];
    completedAt?: string;
  };
}

export function loadDeployment(): Deployment {
  if (!existsSync(DEPLOYMENT_FILE)) throw new Error("No deployment yet. Run scripts/deploy-testnet.sh first.");
  return JSON.parse(readFileSync(DEPLOYMENT_FILE, "utf8")) as Deployment;
}

export function saveDeployment(d: Deployment) {
  mkdirSync(dirname(DEPLOYMENT_FILE), { recursive: true });
  writeFileSync(DEPLOYMENT_FILE, JSON.stringify(d, null, 2) + "\n");
}

/**
 * Local testnet keys. Never committed (.secrets/ is in .gitignore).
 * CIRCLESAVE_DEPLOYER_SECRET overrides the deployer key (used by CI).
 */
export function loadKey(name: string): Keypair {
  if (name === "deployer" && process.env.CIRCLESAVE_DEPLOYER_SECRET) {
    return Keypair.fromSecret(process.env.CIRCLESAVE_DEPLOYER_SECRET);
  }
  const all: Record<string, string> = existsSync(SECRETS_FILE) ? JSON.parse(readFileSync(SECRETS_FILE, "utf8")) : {};
  if (!all[name]) {
    all[name] = Keypair.random().secret();
    mkdirSync(dirname(SECRETS_FILE), { recursive: true });
    writeFileSync(SECRETS_FILE, JSON.stringify(all, null, 2) + "\n", { mode: 0o600 });
  }
  return Keypair.fromSecret(all[name]);
}

export const signerOf = (kp: Keypair): Signer => keypairSigner(kp);

export function client(contractId: string) {
  return new CircleClient({ network: net, contractId });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function log(msg: string) {
  console.log(`${new Date().toISOString()} ${msg}`);
}

/** Fund with Friendbot if the account does not exist yet. */
export async function ensureFunded(kp: Keypair) {
  try {
    await server.getAccount(kp.publicKey());
  } catch {
    log(`funding ${kp.publicKey()} with Friendbot`);
    await server.fundAddress(kp.publicKey(), net.friendbotUrl);
  }
}

/** Build, prepare (simulate), sign and submit classic or Soroban operations. */
export async function submit(kp: Keypair, ops: xdr.Operation[]): Promise<{ hash: string; ledger: number; result: rpc.Api.GetSuccessfulTransactionResponse }> {
  const account = await server.getAccount(kp.publicKey());
  let builder = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: net.networkPassphrase });
  for (const op of ops) builder = builder.addOperation(op);
  let tx = builder.setTimeout(300).build();
  const isSoroban = ops.some((o) => ["invokeHostFunction", "extendFootprintTtl", "restoreFootprint"].includes(o.body.type));
  if (isSoroban) tx = await server.prepareTransaction(tx);
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`send failed: ${sent.status} ${sent.errorResult?.result.type ?? ""}`);
  const res = await server.pollTransaction(sent.hash, { attempts: 40, sleepStrategy: () => 1000 });
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ${sent.hash} ${res.status}`);
  return { hash: sent.hash, ledger: res.ledger, result: res };
}

/** Give a demo account a USDC trustline and buy USDC with testnet XLM on the testnet DEX. */
export async function ensureUsdc(kp: Keypair, amount: string) {
  const c = new CircleClient({ network: net, contractId: net.usdc.contract });
  if ((await c.canReceive(kp.publicKey(), USDC)) === "no-trustline") {
    log(`adding USDC trustline for ${kp.publicKey()}`);
    await submit(kp, [Operation.changeTrust({ asset: USDC })]);
  }
  const have = await c.balance(kp.publicKey(), USDC);
  const want = BigInt(Math.round(Number(amount) * 1e7));
  if (have >= want) return;
  const missing = (Number(want - have) / 1e7).toFixed(7);
  log(`buying ${missing} USDC for ${kp.publicKey()} on the testnet DEX`);
  await submit(kp, [
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: "2000",
      destination: kp.publicKey(),
      destAsset: USDC,
      destAmount: missing,
      path: [],
    }),
  ]);
}
