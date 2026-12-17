type Tab = 'radio' | 'tv' | 'tvaudio'

export const tabs: { id: Tab; label: string; full?: string; href: string }[] = [
  { id: 'radio', label: 'רדיו', href: '#/' },
  { id: 'tv', label: 'טלוויזיה', href: '#/tv' },
  { id: 'tvaudio', label: 'כשמע', full: 'טלוויזיה כשמע', href: '#/tvaudio' },
]

/** Segmented control that switches between the radio, TV and TV-as-audio screens. */
export function Tabs({ active }: { active: Tab }) {
  return (
    <nav aria-label="מעבר בין המסכים" className="mt-3 flex gap-1 rounded-[14px] border border-line bg-surface p-1">
      {tabs.map((t) => {
        const on = t.id === active
        return (
          <a
            key={t.id}
            href={t.href}
            aria-label={t.full}
            aria-current={on ? 'page' : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-[10px] px-1 text-center text-[15px] ${on ? 'bg-accent font-bold text-on-accent' : 'text-muted'}`}
          >
            {t.label}
          </a>
        )
      })}
    </nav>
  )
}
