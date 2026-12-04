"use client";

import { useSyncExternalStore } from "react";
import type { Locale, Localized } from "@/lib/i18n";

type ReceiptText = string | Localized;

export type Receipt = {
  id: string;
  label: ReceiptText;
  delta: number;
  result: ReceiptText;
  at: number;
};

type Wallet = { balance: number; entries: Receipt[] };

const initialWallet: Wallet = { balance: 450, entries: [] };
const storageKey = "prism-demo-wallet-v1";
// Read wallets saved before the Prism rename; the next transaction moves them to storageKey.
const legacyStorageKey = "neon-demo-wallet-v1";
let wallet = initialWallet;
let rawSnapshot: string | null | undefined;
const subscribers = new Set<() => void>();

function getWallet() {
  try {
    const raw = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey);
    if (raw !== rawSnapshot) {
      rawSnapshot = raw;
      if (!raw) {
        wallet = initialWallet;
      } else {
        wallet = parseWallet(raw);
      }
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

export function transact(id: string, label: ReceiptText, stake: number, outcome: () => { payout: number; result: ReceiptText }) {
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
    localStorage.removeItem(legacyStorageKey);
    rawSnapshot = raw;
  } catch {
    // Retain the balance in memory if browser storage is unavailable.
  }

  for (const callback of subscribers) callback();
  return { entry, replay: false };
}

function isReceiptText(value: unknown): value is ReceiptText {
  if (typeof value === "string") return true;
  return typeof value === "object" && value !== null && "th" in value && "en" in value
    && typeof value.th === "string" && typeof value.en === "string";
}

function parseWallet(raw: string): Wallet {
  try {
    const parsed = JSON.parse(raw) as Wallet | null;
    if (!parsed || !Number.isSafeInteger(parsed.balance) || parsed.balance < 0 || !Array.isArray(parsed.entries)) return initialWallet;
    return {
      balance: parsed.balance,
      entries: parsed.entries.filter(entry => entry && typeof entry.id === "string"
        && Number.isSafeInteger(entry.delta) && Number.isFinite(entry.at)
        && isReceiptText(entry.label) && isReceiptText(entry.result)),
    };
  } catch {
    return initialWallet;
  }
}

// Existing v1 receipts stored Thai strings. Keep the balance and translate these
// known phrases on display so a language change also applies to older receipts.
const legacyWords = {
  "แซงคิวเพลง": "Track priority",
  "ย้ายเพลงไปหน้าคิว": "Moved to the front of the queue",
  "รับรายวัน": "Daily reward",
  "ทำงาน": "Work",
  "เปิดรอบ Blackjack": "Start Blackjack",
  "เปิดรอบแล้ว": "Round started",
  "ปิดรอบ Blackjack": "Finish Blackjack",
  "แต้มเกิน 21": "Busted",
  "เจ้ามือชนะ": "Dealer wins",
  "เสมอ": "Draw",
  "สุ่มการ์ด": "Card draw",
  "ออกหัว": "Heads",
  "ออกก้อย": "Tails",
  "ทายถูก": "Correct",
  "ทายไม่ถูก": "Incorrect",
  "ลองใหม่รอบหน้า": "Try again next round",
  "ชนะ": "You win",
  "ดาว": "Star",
  "เพชร": "Diamond",
  "สายฟ้า": "Lightning",
  "มงกุฎ": "Crown",
};

export function receiptText(value: ReceiptText, locale: Locale): string {
  if (typeof value !== "string") return value[locale];
  if (locale === "th") return value;
  const reward = /^รับ (\d+) เครดิตแล้ว$/.exec(value);
  if (reward) return `Received ${reward[1]} credits`;
  return value.split(/( · | \/ )/).map(token => Object.hasOwn(legacyWords, token) ? legacyWords[token as keyof typeof legacyWords] : token).join("");
}

const numberFormats = { en: new Intl.NumberFormat("en-US"), th: new Intl.NumberFormat("th-TH") };

export function credits(value: number, locale: Locale) {
  return numberFormats[locale].format(value);
}
