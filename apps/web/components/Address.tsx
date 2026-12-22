"use client";

import { explorerAccount, explorerContract } from "@circlesave/sdk";
import { NETWORK } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";

/** A short address that links to the explorer; shows "(you)" for the connected wallet. */
export function Address({ address, name, link = true }: { address: string; name?: string; link?: boolean }) {
  const { t } = useI18n();
  const { address: me } = useWallet();
  const label = name ?? shortAddress(address);
  const you = me === address ? ` (${t("common.you")})` : "";
  if (!link) return <span title={address}>{label}{you}</span>;
  const href = address.startsWith("C") ? explorerContract(NETWORK, address) : explorerAccount(NETWORK, address);
  return (
    <a href={href} target="_blank" rel="noreferrer" title={address} className="font-mono text-emerald-800 underline-offset-2 hover:underline">
      {label}
      {you}
    </a>
  );
}
