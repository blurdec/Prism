"use client";

import { AudioLines, Coins, LayoutGrid } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@/components/i18n/locale-provider";
import { localize } from "@/lib/i18n";
import { Decorator } from "./decorator";
import { Economy } from "./economy";
import { MusicPlayer } from "./music-player";
import { TabBar } from "./tab-bar";

const tabs = [
  { id: "music", label: { th: "เพลง", en: "Music" }, Icon: AudioLines, Content: MusicPlayer },
  { id: "economy", label: { th: "มินิเกมและการ์ด", en: "Games and cards" }, Icon: Coins, Content: Economy },
  { id: "rooms", label: { th: "จัดห้อง", en: "Channel setup" }, Icon: LayoutGrid, Content: Decorator },
] as const;

type DemoTabId = (typeof tabs)[number]["id"];

export function DemoTabs({ initialTab = "music" }: { initialTab?: DemoTabId } = {}) {
  const locale = useLocale();
  const [active, setActive] = useState<DemoTabId>(initialTab);

  function selectTab(id: DemoTabId) {
    setActive(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <TabBar tabs={tabs.map(({ id, label, Icon }) => ({ id, label: label[locale], Icon }))} active={active} onSelect={selectTab} label={localize(locale, "เลือกฟีเจอร์ทดลอง", "Choose a demo")} idPrefix="demo" className="mt-7 mb-5 sm:mt-9" />
      {tabs.map(({ id, Content }) => <div key={id} id={`demo-panel-${id}`} role="tabpanel" aria-labelledby={`demo-tab-${id}`} tabIndex={0} hidden={id !== active}><Content active={id === active} /></div>)}
    </>
  );
}
