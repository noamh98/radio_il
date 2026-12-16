type Tab = 'radio' | 'tv'

const tabs: { id: Tab; label: string; href: string }[] = [
  { id: 'radio', label: 'רדיו', href: '#/' },
  { id: 'tv', label: 'טלוויזיה', href: '#/tv' },
]

/** Segmented control that switches between the radio and TV screens. */
export function Tabs({ active }: { active: Tab }) {
  return (
    <nav aria-label="מעבר בין רדיו לטלוויזיה" className="mt-3 flex gap-1 rounded-[14px] border border-line bg-surface p-1">
      {tabs.map((t) => {
        const on = t.id === active
        return (
          <a
            key={t.id}
            href={t.href}
            aria-current={on ? 'page' : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-[10px] text-[15px] ${on ? 'bg-accent font-bold text-on-accent' : 'text-muted'}`}
          >
            {t.label}
          </a>
        )
      })}
    </nav>
  )
}
