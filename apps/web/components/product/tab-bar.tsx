"use client";

import { useRef, type KeyboardEvent } from "react";
import type { LucideIcon } from "lucide-react";

export type TabItem<Id extends string> = { id: Id; label: string; Icon: LucideIcon };

/** Segmented tab list shared by /demo and the homepage dashboard preview. Panels use `${idPrefix}-panel-${id}`. */
export function TabBar<Id extends string>({ tabs, active, onSelect, label, idPrefix, className = "", fill = false }: {
  tabs: readonly TabItem<Id>[];
  active: Id;
  onSelect: (id: Id) => void;
  label: string;
  idPrefix: string;
  className?: string;
  /** Below `sm`, spread the tabs across one full-width row with the icon above the label instead of wrapping. */
  fill?: boolean;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    const tab = next === undefined ? undefined : tabs[next];
    if (!tab) return;
    event.preventDefault();
    onSelect(tab.id);
    refs.current[next!]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={`${fill ? "grid w-full sm:flex sm:w-fit" : "flex w-fit max-w-full flex-wrap"} gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 ${className}`} style={fill ? { gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` } : undefined}>
      {tabs.map(({ id, label: tabLabel, Icon }, index) => (
        <button key={id} id={`${idPrefix}-tab-${id}`} ref={(element) => { refs.current[index] = element; }} className={`flex min-h-10 items-center rounded-lg border font-semibold transition-colors ${fill ? "min-w-0 flex-col justify-center gap-1 px-1 py-1.5 text-[11px] sm:flex-row sm:gap-2 sm:px-4 sm:py-0 sm:text-sm" : "gap-1.5 px-2 text-xs sm:gap-2 sm:px-4 sm:text-sm"} ${id === active ? "border-cyan-400/30 bg-cyan-400/15 text-cyan-100" : "border-transparent text-indigo-200 hover:bg-white/5"}`} type="button" role="tab" aria-selected={id === active} aria-controls={`${idPrefix}-panel-${id}`} tabIndex={id === active ? 0 : -1} onClick={() => onSelect(id)} onKeyDown={(event) => navigate(event, index)}><Icon size={16} aria-hidden />{tabLabel}</button>
      ))}
    </div>
  );
}
