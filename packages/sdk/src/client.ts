import {
  Account,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { addr, bytesVal, decodeCircle, decodeHistory, decodeQuote, i128, keys, u32, u64 } from "./codec.js";
import { CircleError, parseContractError } from "./errors.js";
import { circleTopicFilter, decodeEvent, type CircleEvent } from "./events.js";
import type { NetworkConfig } from "./network.js";
import { termsHash, termsOf } from "./terms.js";
import type { Circle, PayoutQuote, RoundRecord, TxResult } from "./types.js";

/** Anything that can sign a transaction: a wallet, or a local keypair in scripts. */
export interface Signer {
  address: string;
  signTransaction(txXdr: string, opts: { networkPassphrase: string }): Promise<string>;
}

export function keypairSigner(kp: Keypair): Signer {
  return {
    address: kp.publicKey(),
    async signTransaction(txXdr, { networkPassphrase }) {
      const tx = TransactionBuilder.fromXDR(txXdr, networkPassphrase);
      tx.sign(kp);
      return tx.toXDR();
    },
  };
}

/** Stages of a write, for progress messages in the app. */
export type Stage = "preparing" | "restoring" | "signing" | "sending" | "confirming";

export interface InvokeOptions {
  onStage?: (s: Stage) => void;
  /** Refuse to sign if the total network fee (stroops) would be higher than this. */
  maxFee?: bigint;
}

/** Most a single transaction's fee can be: the fee field is an unsigned 32-bit number of stroops. */
export const MAX_TX_FEE = 4_294_967_295n;

/**
 * The network fee is higher than the caller allowed, or than one transaction can carry.
 * Storage rent on Stellar rises with the network's total state size, so this can change by the hour.
 */
export class FeeTooHighError extends Error {
  readonly fee: bigint;
  readonly limit: bigint;
  constructor(fee: bigint, limit: bigint) {
    super(`network fee ${fee} stroops is above the limit of ${limit}`);
    this.name = "FeeTooHighError";
    this.fee = fee;
    this.limit = limit;
  }
}

/** Throw FeeTooHighError if `fee` is over the caller's cap or the network's per-transaction maximum. */
export function checkFee(fee: bigint, maxFee?: bigint) {
  const limit = maxFee !== undefined && maxFee < MAX_TX_FEE ? maxFee : MAX_TX_FEE;
  if (fee > limit) throw new FeeTooHighError(fee, limit);
}

/** A fixed, valid source account for read-only simulation; it never signs or pays. */
const SIM_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

export interface CircleClientOptions {
  network: NetworkConfig;
  contractId: string;
  /** Inclusion fee in stroops per operation. */
  fee?: string;
}

export class CircleClient {
  readonly server: rpc.Server;
  readonly network: NetworkConfig;
  readonly contractId: string;
  readonly contract: Contract;
  private readonly fee: string;

  constructor(opts: CircleClientOptions) {
    if (!StrKey.isValidContract(opts.contractId)) throw new Error("invalid contract id");
    this.network = opts.network;
    this.contractId = opts.contractId;
    this.contract = new Contract(opts.contractId);
    this.server = new rpc.Server(opts.network.rpcUrl);
    this.fee = opts.fee ?? (Number(BASE_FEE) * 100).toString();
  }

  // ----- Reads (straight from ledger entries: one round trip, no simulation) -----

  private async readPersistent(keyVals: xdr.ScVal[]): Promise<(xdr.ScVal | null)[]> {
    if (keyVals.length === 0) return [];
    const ledgerKeys = keyVals.map((k) =>
      xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: this.contract.address().toScAddress(),
          key: k,
          durability: xdr.ContractDataDurability.persistent,
        }),
      ),
    );
    const out: (xdr.ScVal | null)[] = new Array(keyVals.length).fill(null);
    // RPC accepts up to 200 keys per request.
    for (let start = 0; start < ledgerKeys.length; start += 200) {
      const chunk = ledgerKeys.slice(start, start + 200);
      const res = await this.server.getLedgerEntries(...chunk);
      for (const entry of res.entries) {
        const keyXdr = entry.key.toXDR("base64");
        const idx = chunk.findIndex((k) => k.toXDR("base64") === keyXdr);
        if (idx >= 0 && entry.val.type === "contractData") out[start + idx] = entry.val.contractData.val;
      }
    }
    return out;
  }

  /** Number of circles ever created. */
  async circleCount(): Promise<bigint> {
    const inst = await this.server.getContractInstance(this.contractId);
    const storage = inst.storage ?? [];
    const target = keys.nextId().toXDR("base64");
    for (const e of storage) {
      if (e.key.toXDR("base64") === target) return BigInt(scValToNative(e.val) as bigint) - 1n;
    }
    return 0n;
  }

  /** Returns null if the circle does not exist (or its entry is archived). */
  async getCircle(id: bigint): Promise<Circle | null> {
    const [v] = await this.readPersistent([keys.circle(id)]);
    return v ? decodeCircle(v) : null;
  }

  async getCircles(ids: bigint[]): Promise<(Circle | null)[]> {
    const vals = await this.readPersistent(ids.map(keys.circle));
    return vals.map((v) => (v ? decodeCircle(v) : null));
  }

  async getHistory(id: bigint): Promise<RoundRecord[]> {
    const [v] = await this.readPersistent([keys.history(id)]);
    return v ? decodeHistory(v) : [];
  }

  async getMemberCircles(member: string): Promise<bigint[]> {
    const [v] = await this.readPersistent([keys.memberCircles(member)]);
    return v ? (scValToNative(v) as bigint[]).map((x) => BigInt(x)) : [];
  }

  /** The contract's own quote, by simulation. `quotePayout` in schedule.ts computes the same locally. */
  async quotePayoutOnChain(id: bigint, member: string): Promise<PayoutQuote> {
    return decodeQuote(await this.simulateRead("quote_payout", [u64(id), addr(member)]));
  }

  async termsHashOnChain(id: bigint): Promise<Uint8Array> {
    const v = await this.simulateRead("terms_hash", [u64(id)]);
    return new Uint8Array(scValToNative(v) as Uint8Array);
  }

  private async simulateRead(method: string, args: xdr.ScVal[]): Promise<xdr.ScVal> {
    const tx = new TransactionBuilder(new Account(SIM_SOURCE, "0"), {
      fee: this.fee,
      networkPassphrase: this.network.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(60)
      .build();
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw parseContractError(sim.error) ?? new NetworkError(sim.error);
    if (!sim.result) throw new NetworkError("no result from simulation");
    return sim.result.retval;
  }

  /** Events for one circle that the RPC node still keeps (about 7 days on testnet). */
  async getCircleEvents(id: bigint): Promise<{ events: CircleEvent[]; oldestLedger: number }> {
    const latest = await this.server.getLatestLedger();
    const health = await this.server.getHealth();
    const oldest = Math.max(health.oldestLedger ?? 1, latest.sequence - 120_000);
    const events: CircleEvent[] = [];
    let cursor: string | undefined;
    // The node scans a limited range of ledgers per request, so a page can be short or empty while
    // later ledgers still hold events. Keep following the cursor until it reaches the latest ledger.
    for (let page = 0; page < 50; page++) {
      const filters = [{ type: "contract" as const, contractIds: [this.contractId], topics: circleTopicFilter(id) }];
      const res = cursor
        ? await this.server.getEvents({ filters, cursor, limit: 200 })
        : await this.server.getEvents({ filters, startLedger: oldest, limit: 200 });
      for (const e of res.events) {
        const d = decodeEvent(e);
        if (d) events.push(d);
      }
      if (!res.cursor || res.cursor === cursor) break;
      cursor = res.cursor;
      if (res.events.length < 200 && cursorLedger(cursor) >= res.latestLedger) break;
    }
    return { events, oldestLedger: oldest };
  }

  // ----- Token helpers -----

  /** Whether a classic account exists and can hold the asset (has a trustline, or it is native). */
  async canReceive(account: string, asset: Asset): Promise<"ok" | "no-account" | "no-trustline"> {
    if (StrKey.isValidContract(account)) return "ok";
    try {
      await this.server.getAccount(account);
    } catch {
      return "no-account";
    }
    if (asset.isNative()) return "ok";
    try {
      await this.server.getTrustline(account, asset);
      return "ok";
    } catch {
      return "no-trustline";
    }
  }

  /** Balance in stroops; 0 if the account cannot hold the asset yet. */
  async balance(account: string, asset: Asset): Promise<bigint> {
    if (StrKey.isValidContract(account)) {
      const r = await this.server.getSACBalance(account, asset, this.network.networkPassphrase);
      return r.balanceEntry ? BigInt(r.balanceEntry.amount) : 0n;
    }
    try {
      if (asset.isNative()) {
        const entry = await this.server.getAccountEntry(account);
        return BigInt(entry.balance.toString());
      }
      const r = await this.server.getAssetBalance(account, asset, this.network.networkPassphrase);
      return r.balanceEntry ? BigInt(r.balanceEntry.amount) : 0n;
    } catch {
      return 0n;
    }
  }

  /** Add a trustline so a classic account can receive the asset. */
  async addTrustline(signer: Signer, asset: Asset, opts: InvokeOptions = {}): Promise<TxResult<null>> {
    opts.onStage?.("preparing");
    const account = await this.server.getAccount(signer.address);
    const tx = new TransactionBuilder(account, { fee: this.fee, networkPassphrase: this.network.networkPassphrase })
      .addOperation(Operation.changeTrust({ asset }))
      .setTimeout(300)
      .build();
    return this.signAndSend(signer, tx.toXDR(), opts, () => null);
  }

  // ----- Writes -----

  create(
    signer: Signer,
    a: { token: string; contribution: bigint; roundSecs: bigint; size: number; inviteHash: Uint8Array },
    opts?: InvokeOptions,
  ): Promise<TxResult<bigint>> {
    return this.invoke(
      signer,
      "create",
      [addr(signer.address), addr(a.token), i128(a.contribution), u64(a.roundSecs), u32(a.size), bytesVal(a.inviteHash)],
      opts,
      (v) => BigInt(scValToNative(v) as bigint),
    );
  }

  join(signer: Signer, id: bigint, secret: Uint8Array, collateral: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "join", [addr(signer.address), u64(id), bytesVal(secret), i128(collateral)], opts);
  }

  leave(signer: Signer, id: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "leave", [addr(signer.address), u64(id)], opts);
  }

  setOrder(signer: Signer, id: bigint, order: string[], opts?: InvokeOptions) {
    return this.invoke(signer, "set_order", [u64(id), xdr.ScVal.scvVec(order.map(addr))], opts);
  }

  /** Confirm the terms as computed locally from the circle the member is looking at. */
  confirm(signer: Signer, circle: Circle, opts?: InvokeOptions) {
    const h = termsHash(termsOf(circle));
    return this.invoke(signer, "confirm", [addr(signer.address), u64(circle.id), bytesVal(h)], opts);
  }

  start(signer: Signer, id: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "start", [u64(id)], opts);
  }

  contribute(signer: Signer, id: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "contribute", [addr(signer.address), u64(id)], opts);
  }

  settle(signer: Signer, id: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "settle", [u64(id)], opts);
  }

  addCollateral(signer: Signer, id: bigint, amount: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "add_collateral", [addr(signer.address), u64(id), i128(amount)], opts);
  }

  claim(signer: Signer, id: bigint, opts?: InvokeOptions): Promise<TxResult<bigint>> {
    return this.invoke(signer, "claim", [addr(signer.address), u64(id)], opts, (v) =>
      BigInt(scValToNative(v) as bigint),
    );
  }

  cancel(signer: Signer, id: bigint, opts?: InvokeOptions) {
    return this.invoke(signer, "cancel", [u64(id)], opts);
  }

  /**
   * Simulate, restore archived entries if needed, sign, send and wait.
   * Auth is covered by making the signer the transaction source.
   */
  async invoke<T = null>(
    signer: Signer,
    method: string,
    args: xdr.ScVal[],
    opts: InvokeOptions = {},
    decode: (v: xdr.ScVal) => T = () => null as T,
  ): Promise<TxResult<T>> {
    for (let attempt = 0; attempt < 2; attempt++) {
      opts.onStage?.("preparing");
      const account = await this.server.getAccount(signer.address);
      const tx = new TransactionBuilder(account, { fee: this.fee, networkPassphrase: this.network.networkPassphrase })
        .addOperation(this.contract.call(method, ...args))
        .setTimeout(300)
        .build();
      const sim = await this.server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        throw parseContractError(sim.error) ?? new NetworkError(sim.error);
      }
      if (rpc.Api.isSimulationRestore(sim)) {
        opts.onStage?.("restoring");
        await this.restore(signer, sim.restorePreamble.transactionData.build(), sim.restorePreamble.minResourceFee, opts);
        continue;
      }
      checkFee(BigInt(this.fee) + BigInt(sim.minResourceFee), opts.maxFee);
      const prepared = rpc.assembleTransaction(tx, sim).build();
      return this.signAndSend(signer, prepared.toXDR(), opts, decode);
    }
    throw new NetworkError("could not restore archived data");
  }

  private async restore(signer: Signer, data: xdr.SorobanTransactionData, minFee: string, opts: InvokeOptions) {
    const account = await this.server.getAccount(signer.address);
    const total = BigInt(this.fee) + BigInt(minFee);
    checkFee(total, opts.maxFee);
    const fee = total.toString();
    const tx = new TransactionBuilder(account, { fee, networkPassphrase: this.network.networkPassphrase })
      .setSorobanData(data)
      .addOperation(Operation.restoreFootprint({}))
      .setTimeout(300)
      .build();
    await this.signAndSend(signer, tx.toXDR(), opts, () => null);
  }

  private async signAndSend<T>(
    signer: Signer,
    txXdr: string,
    opts: InvokeOptions,
    decode: (v: xdr.ScVal) => T,
  ): Promise<TxResult<T>> {
    opts.onStage?.("signing");
    const signed = await signer.signTransaction(txXdr, { networkPassphrase: this.network.networkPassphrase });
    const tx = TransactionBuilder.fromXDR(signed, this.network.networkPassphrase);
    opts.onStage?.("sending");
    const sent = await this.server.sendTransaction(tx);
    if (sent.status === "ERROR" || sent.status === "DUPLICATE" || sent.status === "TRY_AGAIN_LATER") {
      const detail = sent.errorResult ? sent.errorResult.result.type : sent.status;
      throw new NetworkError(`network refused the transaction (${detail})`);
    }
    opts.onStage?.("confirming");
    const res = await this.server.pollTransaction(sent.hash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    });
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        hash: sent.hash,
        ledger: res.ledger,
        returnValue: res.returnValue ? decode(res.returnValue) : decode(xdr.ScVal.scvVoid()),
      };
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      const diag = (res.diagnosticEventsXdr ?? [])
        .map((e) => (e.event.body.type === "v0" ? String(scValToNative(e.event.body.v0.data)) : ""))
        .join(" ");
      throw parseContractError(diag) ?? new NetworkError(`transaction failed: ${sent.hash}`);
    }
    throw new NetworkError(`transaction not confirmed in time: ${sent.hash}`);
  }
}

/** The ledger a getEvents paging cursor points at (the cursor is a TOID: ledger in the high 32 bits). */
export function cursorLedger(cursor: string): number {
  const toid = cursor.split("-")[0];
  return /^\d+$/.test(toid) ? Number(BigInt(toid) >> 32n) : Number.MAX_SAFE_INTEGER;
}

export { CircleError };
