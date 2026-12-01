"use client";

import { useSyncExternalStore } from "react";

export type Receipt = {
  id: string;
  label: string;
  delta: number;
  result: string;
  at: number;
};

type Wallet = { balance: number; entries: Receipt[] };

const initialWallet: Wallet = { balance: 450, entries: [] };
const storageKey = "neon-demo-wallet-v1";
let wallet = initialWallet;
let rawSnapshot: string | null | undefined;
const subscribers = new Set<() => void>();

function getWallet() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== rawSnapshot) {
      rawSnapshot = raw;
      wallet = raw ? JSON.parse(raw) as Wallet : initialWallet;
    }
  } catch {
    // Browser storage can be unavailable in private contexts.
  }
  return wallet;
}

function subscribe(callback: () => void) {
  subscribers.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    subscribers.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function useWallet() {
  return useSyncExternalStore(subscribe, getWallet, () => initialWallet);
}

export function transact(id: string, label: string, stake: number, outcome: () => { payout: number; result: string }) {
  const current = getWallet();
  const existing = current.entries.find((entry) => entry.id === id);

  if (existing) return { entry: existing, replay: true };
  if (current.balance < stake) return { entry: null, replay: false };

  const { payout, result } = outcome();
  const entry = { id, label, delta: payout - stake, result, at: Date.now() };
  wallet = { balance: current.balance + entry.delta, entries: [entry, ...current.entries] };

  try {
    const raw = JSON.stringify(wallet);
    localStorage.setItem(storageKey, raw);
    rawSnapshot = raw;
  } catch {
    // Retain the balance in memory if browser storage is unavailable.
  }

  for (const callback of subscribers) callback();
  return { entry, replay: false };
}

export function credits(value: number) {
  return new Intl.NumberFormat("th-TH").format(value);
}
