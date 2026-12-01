import type { ReactNode } from 'react'

export function DiscordSupportLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer">
    <svg aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52c-.21.38-.47.9-.64 1.3a18.3 18.3 0 0 0-5.58 0c-.17-.4-.43-.92-.65-1.3a19.7 19.7 0 0 0-4.89 1.53C.58 8.94-.25 13.4.17 17.79a19.8 19.8 0 0 0 6 3.02c.48-.65.9-1.35 1.27-2.08-.69-.26-1.35-.58-1.98-.95.17-.12.33-.25.49-.38 3.8 1.77 8.31 1.77 12.11 0 .16.13.33.26.49.38-.63.38-1.29.7-1.98.96.37.73.79 1.42 1.27 2.07a19.7 19.7 0 0 0 6-3.02c.5-5.09-.84-9.5-3.52-13.42ZM8.02 15.12c-1.18 0-2.15-1.08-2.15-2.4s.95-2.4 2.15-2.4c1.19 0 2.16 1.09 2.14 2.4 0 1.32-.95 2.4-2.14 2.4Zm7.95 0c-1.18 0-2.14-1.08-2.14-2.4s.94-2.4 2.14-2.4c1.2 0 2.16 1.09 2.14 2.4 0 1.32-.94 2.4-2.14 2.4Z" />
    </svg>
    {children}
  </a>
}
