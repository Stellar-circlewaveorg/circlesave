export interface NetworkConfig {
  name: "testnet";
  rpcUrl: string;
  networkPassphrase: string;
  /** Stellar Expert base URL for links. */
  explorer: string;
  friendbotUrl: string;
  usdc: { code: string; issuer: string; contract: string };
  xlm: { contract: string };
}

/** Checked 22 December 2026. */
export const TESTNET: NetworkConfig = {
  name: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  explorer: "https://stellar.expert/explorer/testnet",
  friendbotUrl: "https://friendbot.stellar.org",
  usdc: {
    code: "USDC",
    issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    contract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  },
  xlm: { contract: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC" },
};

export const explorerTx = (net: NetworkConfig, hash: string) => `${net.explorer}/tx/${hash}`;
export const explorerContract = (net: NetworkConfig, id: string) => `${net.explorer}/contract/${id}`;
export const explorerAccount = (net: NetworkConfig, id: string) => `${net.explorer}/account/${id}`;
