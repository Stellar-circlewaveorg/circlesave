"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Signer } from "@circlesave/sdk";
import { NETWORK } from "./config";

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;

interface WalletState {
  address: string | null;
  connecting: boolean;
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  /** A signer for the SDK, or null when no wallet is connected. */
  signer: Signer | null;
}

const Ctx = createContext<WalletState | null>(null);
const STORAGE_KEY = "circlesave.wallet";

let kitPromise: Promise<Kit> | null = null;

/** The wallet kit is browser-only and large, so it is loaded on first use. */
function loadKit(): Promise<Kit> {
  kitPromise ??= (async () => {
    const [{ StellarWalletsKit }, { defaultModules }, { Networks }] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/modules/utils"),
      import("@creit.tech/stellar-wallets-kit/types"),
    ]);
    StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
    return StellarWalletsKit;
  })();
  return kitPromise;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // Reconnect silently if the user connected before.
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    let cancelled = false;
    loadKit()
      .then(async (kit) => {
        const { walletId } = JSON.parse(saved) as { walletId: string };
        kit.setWallet(walletId);
        const { address: a } = await kit.getAddress();
        if (!cancelled && a) setAddress(a);
      })
      .catch(() => localStorage.removeItem(STORAGE_KEY));
    return () => {
      cancelled = true;
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const kit = await loadKit();
      const { address: a } = await kit.authModal();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ walletId: kit.selectedModule.productId }));
      setAddress(a);
      return a;
    } catch {
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    const kit = await loadKit();
    await kit.disconnect();
    localStorage.removeItem(STORAGE_KEY);
    setAddress(null);
  }, []);

  const signer = useMemo<Signer | null>(() => {
    if (!address) return null;
    return {
      address,
      async signTransaction(xdr, { networkPassphrase }) {
        const kit = await loadKit();
        const { signedTxXdr } = await kit.signTransaction(xdr, {
          networkPassphrase: networkPassphrase || NETWORK.networkPassphrase,
          address,
        });
        return signedTxXdr;
      },
    };
  }, [address]);

  const value = useMemo(() => ({ address, connecting, connect, disconnect, signer }), [address, connecting, connect, disconnect, signer]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}
