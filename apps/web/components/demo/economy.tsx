"use client";

import { BadgeCheck, Club, Coins, Diamond, Dices, Gift, Heart, History, Layers3, RotateCcw, Spade, Sparkles, Wallet } from "lucide-react";
import Link from "@/components/i18n/link";
import { useLocale } from "@/components/i18n/locale-provider";
import { localize, type Localized } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { cardPool, cardRarityLabel, drawCard, packOdds, rarityDetails, type CatalogCard } from "../cards/catalog";
import { buildDeck, cardRank, gachaStake, gameStake, handScore, type Round } from "./games";
import { credits, receiptText, transact, useWallet, type Receipt } from "./wallet";

type Game = "slots" | "coin" | "blackjack";
const games = [
  { id: "slots", name: "Slots", rule: { th: "ได้สัญลักษณ์เหมือนกันทั้ง 3 ช่อง รับคืน 4 เท่าของเดิมพัน", en: "Match all three symbols to get four times your stake back." } },
  { id: "coin", name: "Coin Flip", rule: { th: "เลือกหัวหรือก้อย ทายถูกได้รับคืน 2 เท่าของเดิมพัน", en: "Pick heads or tails. A correct guess returns twice your stake." } },
  { id: "blackjack", name: "Blackjack", rule: { th: "ทำแต้มให้ใกล้ 21 มากกว่าเจ้ามือโดยไม่เกิน 21 เจ้ามือจั่วจนถึง 17 แต้ม ชนะรับคืน 2 เท่า เสมอได้เดิมพันคืน", en: "Get closer to 21 than the dealer without going over. The dealer draws to 17. A win returns twice your stake and a draw returns your stake." } },
] as const;
const gameCooldownMs = 3000;
const gachaOdds = packOdds("holo");
const percentOptions = { style: "percent", maximumFractionDigits: 2 } as const;
const percents = { th: new Intl.NumberFormat("th", percentOptions), en: new Intl.NumberFormat("en", percentOptions) };
const slotSymbols = [
  { th: "ดาว", en: "Star" },
  { th: "เพชร", en: "Diamond" },
  { th: "สายฟ้า", en: "Lightning" },
  { th: "มงกุฎ", en: "Crown" },
] as const;
const coinSides = { heads: { th: "หัว", en: "Heads" }, tails: { th: "ก้อย", en: "Tails" } } as const;
const rewards = [
  { id: "daily", label: { th: "รับรายวัน", en: "Daily reward" }, payout: 120, cooldown: 24 * 60 * 60_000 },
  { id: "work", label: { th: "ทำงาน", en: "Work" }, payout: 35, cooldown: 60 * 60_000 },
] as const;

export function Economy({ active = true }: { active?: boolean } = {}) {
  const locale = useLocale();
  const t = (th: string, en: string) => localize(locale, th, en);
  const { balance, entries } = useWallet();
  const [activeGame, setActiveGame] = useState<Game>("slots");
  const [round, setRound] = useState<Round | null>(null);
  const [coin, setCoin] = useState<keyof typeof coinSides>("heads");
  const [gameMessage, setGameMessage] = useState("");
  const [walletMessage, setWalletMessage] = useState("");
  const [gachaMessage, setGachaMessage] = useState("");
  const [drawn, setDrawn] = useState<CatalogCard | null>(null);
  const [retryMessage, setRetryMessage] = useState("");
  const [clock, setClock] = useState(0);

  const lastRound = entries.find((entry) => entry.id.startsWith("game-"));
  const gameWait = lastRound && clock ? Math.max(0, Math.ceil((lastRound.at + gameCooldownMs - clock) / 1000)) : 0;

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    setClock(Date.now());
    return () => clearInterval(timer);
  }, [active]);

  function record(id: string, label: Receipt["label"], stake: number, outcome: () => { payout: number; result: Receipt["result"] }) {
    const result = transact(id, label, stake, outcome);
    setClock(Date.now());
    setRetryMessage("");
    return result.entry;
  }

  function claim(reward: typeof rewards[number]) {
    const previous = entries.find((entry) => entry.id.startsWith(`${reward.id}-`));
    if (previous && Date.now() - previous.at < reward.cooldown) {
      setWalletMessage(t("ยังอยู่ในช่วงพัก", "This reward is still on cooldown."));
      return;
    }
    const entry = record(`${reward.id}-${crypto.randomUUID()}`, reward.label, 0, () => ({ payout: reward.payout, result: { th: `รับ ${reward.payout} เครดิตแล้ว`, en: `Received ${reward.payout} credits` } }));
    setWalletMessage(entry ? receiptText(entry.result, locale) : "");
  }

  function play() {
    if (gameWait || (round && !round.result)) return;
    const id = `game-${crypto.randomUUID()}`;

    if (activeGame === "blackjack") {
      const deck = buildDeck();
      const player = deck.splice(0, 2);
      const dealer = deck.splice(0, 2);
      const entry = record(id, { th: "เปิดรอบ Blackjack", en: "Start Blackjack" }, gameStake, () => ({ payout: 0, result: { th: "เปิดรอบแล้ว", en: "Round started" } }));
      if (!entry) {
        setGameMessage(t("เครดิตไม่พอสำหรับเริ่มรอบ", "You don’t have enough credits to play."));
        return;
      }
      const nextRound = { id, deck, player, dealer, result: null };
      setRound(nextRound);
      setGameMessage("");
      if (handScore(player) === 21 || handScore(dealer) === 21) finishBlackjack(nextRound);
      return;
    }

    const entry = record(id, activeGame === "slots" ? "Slots" : "Coin Flip", gameStake, () => {
      if (activeGame === "coin") {
        const side = Math.random() < 0.5 ? "heads" : "tails";
        const win = side === coin;
        return {
          payout: win ? gameStake * 2 : 0,
          result: {
            th: `ออก${coinSides[side].th} · ${win ? "ทายถูก" : "ทายไม่ถูก"}`,
            en: `${coinSides[side].en} · ${win ? "Correct" : "Incorrect"}`,
          },
        };
      }
      const symbols = Array.from({ length: 3 }, () => slotSymbols[Math.floor(Math.random() * slotSymbols.length)]!);
      const win = symbols.every((symbol) => symbol === symbols[0]);
      return {
        payout: win ? gameStake * 4 : 0,
        result: {
          th: `${symbols.map(symbol => symbol.th).join(" / ")} · ${win ? "ชนะ" : "ลองใหม่รอบหน้า"}`,
          en: `${symbols.map(symbol => symbol.en).join(" / ")} · ${win ? "You win" : "Try again next round"}`,
        },
      };
    });
    setGameMessage(entry ? receiptText(entry.result, locale) : t("เครดิตไม่พอสำหรับเริ่มรอบ", "You don’t have enough credits to play."));
  }

  function finishBlackjack(current: Round) {
    const playerScore = handScore(current.player);
    const deck = [...current.deck];
    const dealer = [...current.dealer];
    const playerNatural = current.player.length === 2 && playerScore === 21;
    const dealerNatural = dealer.length === 2 && handScore(dealer) === 21;
    if (playerScore <= 21 && !playerNatural) {
      while (handScore(dealer) < 17 && deck.length) dealer.push(deck.shift()!);
    }

    const dealerScore = handScore(dealer);
    const tie = playerScore <= 21 && playerScore === dealerScore && playerNatural === dealerNatural;
    const win = playerScore <= 21 && (playerNatural !== dealerNatural ? playerNatural : dealerScore > 21 || playerScore > dealerScore);
    const result: Localized = playerScore > 21 ? { th: "แต้มเกิน 21", en: "Busted" }
      : win ? { th: "ชนะ", en: "You win" }
      : tie ? { th: "เสมอ", en: "Draw" }
      : { th: "เจ้ามือชนะ", en: "Dealer wins" };
    const entry = record(`${current.id}-settle`, { th: "ปิดรอบ Blackjack", en: "Finish Blackjack" }, 0, () => ({ payout: win ? gameStake * 2 : tie ? gameStake : 0, result }));
    setRound({ ...current, deck, dealer, result: receiptText(entry?.result ?? result, locale) });
  }

  function hit() {
    if (!round || round.result || !round.deck.length) return;
    const [card, ...deck] = round.deck;
    if (!card) return;
    const nextRound = { ...round, deck, player: [...round.player, card] };
    if (handScore(nextRound.player) >= 21) finishBlackjack(nextRound);
    else setRound(nextRound);
  }

  function gacha() {
    const entry = record(`gacha-${crypto.randomUUID()}`, { th: "สุ่มการ์ด", en: "Card draw" }, gachaStake, () => {
      const card = drawCard("holo");
      return { payout: 0, result: card.name };
    });
    if (!entry) {
      setGachaMessage(t("เครดิตไม่พอสำหรับสุ่มการ์ด", "You don’t have enough credits to draw a card."));
      return;
    }
    setDrawn(cardPool.find((card) => card.name === entry.result) ?? null);
    const count = entries.filter((previous) => previous.id.startsWith("gacha-") && previous.result === entry.result).length;
    setGachaMessage(count ? t(`ได้รับการ์ดซ้ำ รวม ${count + 1} ใบ`, `Duplicate card. You have ${count + 1} copies.`) : t("เพิ่มการ์ดใบใหม่ในคลังทดลองแล้ว", "A new card was added to your demo collection."));
  }

  function retry(entry: Receipt | undefined) {
    if (!entry) return;
    const repeated = transact(entry.id, entry.label, 0, () => ({ payout: 0, result: entry.result }));
    setRetryMessage(repeated.replay ? t("ได้รับผลเดิม ยอดเครดิตและประวัติยังเท่าเดิม", "The original result was returned. Balance and history are unchanged.") : "");
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[1.45fr_1fr]">
      <div className="grid min-w-0 gap-4">
        <section className="panel min-w-0 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="eyebrow flex items-center gap-2"><Wallet size={15} aria-hidden /> {t("กระเป๋าทดลอง", "Demo wallet")}</h2>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{credits(balance, locale)} <span className="text-sm font-medium text-indigo-200">{t("เครดิต", "credits")}</span></p>
            </div>
            <div className="flex flex-wrap gap-2">
              {rewards.map((reward) => {
                const latest = entries.find((entry) => entry.id.startsWith(`${reward.id}-`));
                const waiting = Boolean(latest && clock && latest.at + reward.cooldown > clock);
                return <button type="button" key={reward.id} disabled={waiting} className="button" onClick={() => claim(reward)}>{reward.label[locale]} <span className="text-emerald-300">+{reward.payout}</span></button>;
              })}
            </div>
          </div>
          <p className="muted mt-3 text-xs">{t("เครดิตเสมือนสำหรับทดลองเล่น · รับรายวันทุก 24 ชม. · ทำงานทุก 1 ชม.", "Demo credits · Daily reward every 24 hours · Work reward every hour")}</p>
          {walletMessage && <p className="mt-2 text-xs text-emerald-200" role="status">{walletMessage}</p>}
        </section>

        <section className="panel min-w-0 p-5 sm:p-7">
          <h2 className="flex items-center gap-2 font-semibold"><Dices size={18} className="text-cyan-300" aria-hidden /> {t("มินิเกม", "Mini games")}</h2>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("เลือกมินิเกม", "Choose a mini game")}>
            {games.map((game) => <button type="button" key={game.id} aria-pressed={activeGame === game.id} disabled={Boolean(round && !round.result) && activeGame !== game.id} onClick={() => { setActiveGame(game.id); setGameMessage(""); }} className={`rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40 ${activeGame === game.id ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-indigo-200 hover:border-cyan-400/50"}`}>{game.name}</button>)}
          </div>
          <p className="muted mt-3 text-sm">{games.find((game) => game.id === activeGame)?.rule[locale]} · {t("พัก 3 วิ. ต่อรอบ", "3-second cooldown between rounds")}</p>
          {activeGame === "coin" && <div className="mt-4 flex gap-2" role="group" aria-label={t("เลือกด้านเหรียญ", "Choose a coin side")}>{(Object.keys(coinSides) as Array<keyof typeof coinSides>).map((side) => <button className="button" type="button" aria-pressed={side === coin} key={side} onClick={() => setCoin(side)}>{side === coin && <BadgeCheck size={16} className="text-cyan-300" aria-hidden />}{coinSides[side][locale]}</button>)}</div>}
          {activeGame === "blackjack" && round && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Hand label={t("ไพ่ของคุณ", "Your hand")} hand={round.player} />
              <Hand label={t("ไพ่เจ้ามือ", "Dealer’s hand")} hand={round.dealer} hide={!round.result} />
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {activeGame === "blackjack" && round && !round.result ? (
              <>
                <button className="button button-primary" type="button" onClick={hit}>{t("จั่วไพ่", "Hit")}</button>
                <button className="button" type="button" onClick={() => finishBlackjack(round)}>{t("พอแล้ว", "Stand")}</button>
              </>
            ) : <button className="button button-primary" type="button" disabled={gameWait > 0} onClick={play}><Coins size={16} aria-hidden />{gameWait ? t(`รอ ${gameWait} วิ.`, `Wait ${gameWait}s`) : t(`เริ่มรอบ · ${gameStake} เครดิต`, `Play round · ${gameStake} credits`)}</button>}
          </div>
          <p className="mt-3 min-h-5 text-sm text-cyan-200" role="status">{activeGame === "blackjack" ? gameMessage || round?.result : gameMessage}</p>
        </section>
      </div>

      <div className="grid min-w-0 content-start gap-4">
        <section className="panel min-w-0 p-5 sm:p-7">
          <h2 className="flex items-center gap-2 font-semibold"><Layers3 size={18} className="text-cyan-300" aria-hidden /> {t("สุ่มการ์ดทดลอง", "Demo card draw")}</h2>
          <Link href="/cards" className="mt-1 inline-block text-xs text-cyan-200 underline underline-offset-4">{t("อัตราของ Holo Pack ใน Card Codex", "Holo Pack odds in the card collection")}</Link>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-2" aria-label={t("อัตราได้รับการ์ด", "Card drop rates")}>
            {gachaOdds.map(({ rarity, chance }) => <li key={rarity} className="flex justify-between gap-2 rounded-md border border-white/10 p-2"><span style={{ color: rarityDetails[rarity].color }}>{cardRarityLabel(rarity, locale)}</span><span className="muted tabular-nums">{percents[locale].format(chance / 100)}</span></li>)}
          </ul>
          {drawn && <div className="mt-4 flex items-center gap-3 rounded-lg border border-cyan-400/25 bg-cyan-400/10 p-3"><Sparkles size={18} style={{ color: rarityDetails[drawn.rarity].color }} aria-hidden /><div><p className="text-sm font-semibold">{drawn.name}</p><p className="text-xs" style={{ color: rarityDetails[drawn.rarity].color }}>{cardRarityLabel(drawn.rarity, locale)}</p></div></div>}
          <button className="button mt-4" type="button" onClick={gacha}><Gift size={16} aria-hidden /> {t(`สุ่มการ์ด · ${gachaStake} เครดิต`, `Draw a card · ${gachaStake} credits`)}</button>
          {gachaMessage && <p className="mt-2 text-sm text-cyan-200" role="status">{gachaMessage}</p>}
        </section>

        <section className="panel min-w-0 p-5 sm:p-7">
          <h2 className="flex items-center gap-2 font-semibold"><History size={18} className="text-cyan-300" aria-hidden /> {t("ประวัติเครดิต", "Credit history")}</h2>
          {entries.length ? (
            <>
              <ul className="mt-3 divide-y divide-white/10">
                {entries.slice(0, 4).map((entry) => <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0"><span className="block">{receiptText(entry.label, locale)}</span><span className="muted block text-xs">{receiptText(entry.result, locale)}</span></span><span className={`shrink-0 font-mono text-xs ${entry.delta >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{entry.delta > 0 ? "+" : ""}{credits(entry.delta, locale)}</span></li>)}
              </ul>
              <button className="button mt-3" type="button" onClick={() => retry(entries[0])}><RotateCcw size={14} aria-hidden /> {t("ส่งรายการล่าสุดซ้ำ", "Replay latest transaction")}</button>
              {retryMessage && <p className="mt-2 text-xs text-emerald-200" role="status">{retryMessage}</p>}
            </>
          ) : <p className="muted mt-3 text-sm">{t("รายการรับและใช้เครดิตจะแสดงที่นี่", "Credits earned and spent will appear here.")}</p>}
        </section>
      </div>
    </div>
  );
}

const suits = [
  { Icon: Spade, name: { th: "โพดำ", en: "Spades" } },
  { Icon: Heart, name: { th: "โพแดง", en: "Hearts" } },
  { Icon: Club, name: { th: "ดอกจิก", en: "Clubs" } },
  { Icon: Diamond, name: { th: "ข้าวหลามตัด", en: "Diamonds" } },
] as const;

function Hand({ label, hand, hide = false }: { label: string; hand: Round["player"]; hide?: boolean }) {
  const locale = useLocale();
  const t = (th: string, en: string) => localize(locale, th, en);
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-3">
      <p className="muted mb-2 text-xs">{label} · {hide ? t("ซ่อนไพ่", "Hidden card") : handScore(hand)}</p>
      <div className="flex flex-wrap gap-1.5">
        {hand.map((card, index) => {
          const suit = suits[card.suit] ?? suits[0];
          const Icon = suit.Icon;
          const concealed = hide && index > 0;
          return (
            <span key={`${card.suit}-${card.rank}`} className="inline-flex min-h-9 min-w-8 items-center justify-center gap-0.5 rounded border border-white/15 px-1 font-mono text-sm">
              {concealed ? <><span aria-hidden>?</span><span className="sr-only">{t("ไพ่คว่ำ", "Face-down card")}</span></> : <>{cardRank(card)}<Icon size={13} aria-hidden /><span className="sr-only">{suit.name[locale]}</span></>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
