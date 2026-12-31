/** Paying for a turn out of a wallet in this browser. The money goes from the viewer straight to the streamer: the wallet signs that it
 *  may, our server has it moved, and we never hold any of it. (x402, the way programs pay each other, and here people too.) */
import { NETS, units } from "./dollars.ts";

interface Wants { scheme: string; network: string; asset: string; amount: string; payTo: string; maxTimeoutSeconds: number; extra: { name: string; version: string } }
interface Bill { x402Version: number; error?: string; resource: unknown; accepts: Wants[]; free?: boolean }
interface Wallet { request(x: { method: string; params?: unknown[] }): Promise<unknown> }

const code = (x: object) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(x))));
export const money = (cents: number) => (cents % 100 ? `$${(cents / 100).toFixed(2)}` : `$${cents / 100}`);
export interface Purse { name: string; icon: string; wallet: Wallet }

/** Every wallet in this browser says who it is when it is asked (EIP-6963). One that does not is found where they all used to be. */
const purses = new Map<string, Purse>();
addEventListener("eip6963:announceProvider", (e) => {
  const d = (e as CustomEvent<{ info?: { uuid?: string; name?: string; icon?: string }; provider?: Wallet }>).detail;
  if (typeof d?.info?.uuid !== "string" || typeof d.provider?.request !== "function") return;
  purses.set(d.info.uuid, { name: String(d.info.name ?? "Wallet").slice(0, 32), icon: /^\s*data:image\//.test(d.info.icon ?? "") ? d.info.icon!.trim() : "", wallet: d.provider });
});
export async function wallets(): Promise<Purse[]> {
  dispatchEvent(new Event("eip6963:requestProvider"));
  await new Promise((ok) => setTimeout(ok, purses.size ? 0 : 150));
  const old = (window as { ethereum?: Wallet }).ethereum;
  return purses.size ? [...purses.values()] : old ? [{ name: "Your wallet", icon: "", wallet: old }] : [];
}
/** This page again, inside the app of a wallet: a phone's own browser has none. */
export const inApp = (): [string, string][] => {
  const at = location.host + location.pathname;
  return [["MetaMask", `https://link.metamask.io/dapp/${at}`], ["Coinbase Wallet", `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`${location.protocol}//${at}`)}`]];
};

/** Answers nothing when it is paid, and why not when it is not. */
export async function pay(w: Wallet, login: string, me: string, cents: number): Promise<string | undefined> {
  const till = `/pay/${login}`;
  const headers = { "x-hotseat": me };
  const bill = (await fetch(till, { headers }).then((r) => r.json())) as Bill;
  if (bill.free) return undefined;
  const want = bill.accepts?.[0];
  if (!want) return bill.error ?? "Turns can't be paid for right now.";
  // Whatever answers, nothing else is ever put before their wallet than the price they pressed on, in dollars we know.
  const net = Object.values(NETS).find((n) => n.id === want.network && n.asset.toLowerCase() === String(want.asset).toLowerCase() && n.coin === want.extra?.name);
  if (!net || want.scheme !== "exact") return "Turns can't be paid for right now.";
  if (!cents || want.amount !== units(cents)) return "The price has just changed. Look at the new one, and press again.";
  const chain = Number(net.id.split(":")[1]);
  try {
    const [from] = (await w.request({ method: "eth_requestAccounts" })) as string[];
    if (!from) return "No wallet was chosen.";
    const hex = `0x${chain.toString(16)}`;
    if (Number(await w.request({ method: "eth_chainId" })) !== chain)
      await w.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }).catch(async (e: { code?: number }) => {
        if (e?.code === 4001) throw e;
        await w.request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: net.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: [net.rpc], blockExplorerUrls: [new URL(net.explorer).origin] }] });
      });
    const now = Math.floor(Date.now() / 1000);
    const nonce = `0x${[...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    // The moment before now, because clocks differ.
    const authorization = { from, to: want.payTo, value: want.amount, validAfter: String(now - 600), validBefore: String(now + want.maxTimeoutSeconds), nonce };
    const field = (name: string, type: string) => ({ name, type });
    const typed = {
      types: {
        EIP712Domain: [field("name", "string"), field("version", "string"), field("chainId", "uint256"), field("verifyingContract", "address")],
        TransferWithAuthorization: [field("from", "address"), field("to", "address"), field("value", "uint256"), field("validAfter", "uint256"), field("validBefore", "uint256"), field("nonce", "bytes32")],
      },
      domain: { name: want.extra.name, version: want.extra.version, chainId: chain, verifyingContract: want.asset },
      primaryType: "TransferWithAuthorization",
      message: authorization,
    };
    const signature = await w.request({ method: "eth_signTypedData_v4", params: [from, JSON.stringify(typed)] });
    const said = await fetch(till, { method: "POST", headers: { ...headers, "payment-signature": code({ x402Version: 2, resource: bill.resource, accepted: want, payload: { signature, authorization } }) } });
    return said.ok ? undefined : (((await said.json()) as Bill).error ?? "That did not go through. Look in your wallet before you try again.");
  } catch (e) {
    // 4001 is somebody who said no.
    return (e as { code?: number }).code === 4001 ? "Nothing was paid." : `Your wallet said: ${String((e as Error).message ?? e).slice(0, 120)}`;
  }
}
