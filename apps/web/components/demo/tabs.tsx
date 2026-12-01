"use client";

import { AudioLines, Coins, LayoutGrid } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { useLocale } from "@/components/i18n/locale-provider";
import { localize } from "@/lib/i18n";
import { Decorator } from "./decorator";
import { Economy } from "./economy";
import { MusicPlayer } from "./music-player";

const tabs = [
  { id: "music", label: { th: "เพลง", en: "Music" }, Icon: AudioLines, Content: MusicPlayer },
  { id: "economy", label: { th: "มินิเกมและการ์ด", en: "Games and cards" }, Icon: Coins, Content: Economy },
  { id: "rooms", label: { th: "จัดห้อง", en: "Channel setup" }, Icon: LayoutGrid, Content: Decorator },
] as const;

type DemoTabId = (typeof tabs)[number]["id"];

export function DemoTabs({ initialTab = "music" }: { initialTab?: DemoTabId } = {}) {
  const locale = useLocale();
  const [active, setActive] = useState(() => tabs.findIndex((tab) => tab.id === initialTab));
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectTab(index: number) {
    setActive(index);
    const tab = tabs[index];
    if (!tab) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab.id);
    window.history.replaceState(null, "", url);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(next);
    refs.current[next]?.focus();
  }

  return (
    <>
      <div role="tablist" aria-label={localize(locale, "เลือกฟีเจอร์ทดลอง", "Choose a demo")} className="mt-7 mb-5 flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 sm:mt-9">
        {tabs.map(({ id, label, Icon }, index) => (
          <button key={id} id={`demo-tab-${id}`} ref={(element) => { refs.current[index] = element; }} className={`flex min-h-10 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold sm:gap-2 sm:px-4 sm:text-sm ${index === active ? "border-cyan-400/30 bg-cyan-400/15 text-cyan-100" : "border-transparent text-indigo-200 hover:bg-white/5"}`} type="button" role="tab" aria-selected={index === active} aria-controls={`demo-panel-${id}`} tabIndex={index === active ? 0 : -1} onClick={() => selectTab(index)} onKeyDown={(event) => navigate(event, index)}><Icon size={16} aria-hidden />{label[locale]}</button>
        ))}
      </div>
      {tabs.map(({ id, Content }, index) => <div key={id} id={`demo-panel-${id}`} role="tabpanel" aria-labelledby={`demo-tab-${id}`} tabIndex={0} hidden={index !== active}><Content active={index === active} /></div>)}
    </>
  );
}
