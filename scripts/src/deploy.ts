// Upload and deploy the contract to testnet; record everything in deployments/testnet.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { Address, Operation, scValToNative, StrKey } from "@stellar/stellar-sdk";
import { toHex } from "@circlesave/sdk";
import { ensureFunded, loadKey, log, net, ROOT, saveDeployment, submit } from "./lib.js";

const WASM = join(ROOT, "target", "wasm32v1-none", "release", "circlesave_circle.wasm");

async function main() {
  const wasm = readFileSync(WASM);
  const deployer = loadKey("deployer");
  await ensureFunded(deployer);
  log(`deployer ${deployer.publicKey()}`);

  log("uploading wasm");
  const upload = await submit(deployer, [Operation.uploadContractWasm({ wasm })]);
  const wasmHash = new Uint8Array(scValToNative(upload.result.returnValue!) as Uint8Array);
  log(`wasm hash ${toHex(wasmHash)} (tx ${upload.hash})`);

  log("deploying contract");
  const deploy = await submit(deployer, [
    Operation.createCustomContract({
      address: new Address(deployer.publicKey()),
      wasmHash,
      salt: randomBytes(32),
    }),
  ]);
  const contractId = Address.fromScVal(deploy.result.returnValue!).toString();
  if (!StrKey.isValidContract(contractId)) throw new Error(`unexpected contract id ${contractId}`);
  log(`contract ${contractId} (tx ${deploy.hash})`);

  saveDeployment({
    network: "testnet",
    rpcUrl: net.rpcUrl,
    networkPassphrase: net.networkPassphrase,
    contractId,
    wasmHash: toHex(wasmHash),
    deployer: deployer.publicKey(),
    token: net.usdc,
    deployedAt: new Date().toISOString(),
    transactions: { upload: upload.hash, deploy: deploy.hash },
  });
  log("saved deployments/testnet.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
