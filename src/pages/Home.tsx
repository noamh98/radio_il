import { radioStations } from '../data'

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-2xl font-bold">רדיו ישראלי</h1>
      <p className="mt-2 text-slate-300">הנגן נמצא בבנייה. קודם בודקים אילו שידורים עובדים במכשיר.</p>
      <a
        href="#/check"
        className="mt-4 flex min-h-13 items-center justify-center rounded-xl bg-sky-500 px-5 font-semibold text-slate-950"
      >
        בדיקת שידורים
      </a>
      <h2 className="mt-8 text-lg font-semibold">התחנות ברשימה</h2>
      <ul className="mt-2 divide-y divide-slate-700">
        {radioStations.map((s) => (
          <li key={s.id} className="py-3">{s.name}</li>
        ))}
      </ul>
    </main>
  )
}
