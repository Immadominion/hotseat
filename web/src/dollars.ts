/** Dollars on a chain, as both the server and the page know them. What somebody is asked to sign has to be one of these, and nothing else. */
export interface Net {
  /** As x402 writes it. */
  id: string;
  name: string;
  asset: string;
  /** What the coin calls itself in what people sign. */
  coin: string;
  explorer: string;
  /** For a wallet that has never heard of it. */
  rpc: string;
  test: boolean;
}
export const NETS: Record<string, Net> = {
  base: { id: "eip155:8453", name: "Base", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", coin: "USD Coin", explorer: "https://basescan.org/tx/", rpc: "https://mainnet.base.org", test: false },
  "base-sepolia": { id: "eip155:84532", name: "Base Sepolia", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", coin: "USDC", explorer: "https://sepolia.basescan.org/tx/", rpc: "https://sepolia.base.org", test: true },
};
/** The coin has six digits after the dot. */
export const units = (cents: number): string => String(cents * 10_000);
