"use client";
import { createContext, useContext, useState, useCallback, ReactNode } from "react";

// Hardhat demo accounts for easy switching
export const DEMO_ACCOUNTS = [
  { address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266", name: "System Admin", role: "admin" },
  { address: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8", name: "Officer Patel", role: "officer" },
  { address: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc", name: "Alice Johnson", role: "citizen" },
  { address: "0x90f79bf6eb2c4f870365e785982e1f101e93b906", name: "Bob Williams", role: "citizen" },
];

interface WalletContextType {
  address: string | null;
  name: string;
  role: string;
  connected: boolean;
  connectWallet: () => Promise<void>;
  switchAccount: (address: string) => void;
  disconnect: () => void;
}

const WalletContext = createContext<WalletContextType>({
  address: null,
  name: "",
  role: "",
  connected: false,
  connectWallet: async () => {},
  switchAccount: () => {},
  disconnect: () => {},
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");

  const connectWallet = useCallback(async () => {
    // Try MetaMask first
    if (typeof window !== "undefined" && (window as unknown as { ethereum?: { request: (args: { method: string }) => Promise<string[]> } }).ethereum) {
      try {
        const eth = (window as unknown as { ethereum: { request: (args: { method: string }) => Promise<string[]> } }).ethereum;
        const accounts = await eth.request({ method: "eth_requestAccounts" });
        const addr = accounts[0].toLowerCase();
        setAddress(addr);

        const demo = DEMO_ACCOUNTS.find((a) => a.address === addr);
        setName(demo?.name || "Unknown User");
        setRole(demo?.role || "citizen");
        return;
      } catch {
        // Fall through to demo mode
      }
    }

    // Demo mode: use admin account
    const demo = DEMO_ACCOUNTS[0];
    setAddress(demo.address);
    setName(demo.name);
    setRole(demo.role);
  }, []);

  const switchAccount = useCallback((addr: string) => {
    const demo = DEMO_ACCOUNTS.find((a) => a.address === addr.toLowerCase());
    if (demo) {
      setAddress(demo.address);
      setName(demo.name);
      setRole(demo.role);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setName("");
    setRole("");
  }, []);

  return (
    <WalletContext.Provider value={{ address, name, role, connected: !!address, connectWallet, switchAccount, disconnect }}>
      {children}
    </WalletContext.Provider>
  );
}

export const useWallet = () => useContext(WalletContext);
