import { useSyncExternalStore } from 'react'
import Home from './pages/Home'
import Diagnostics from './pages/Diagnostics'
import NowPlaying from './pages/NowPlaying'
import Tv from './pages/Tv'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// Hash routing: a static host needs no rewrite rules, and the Android back button works.
export default function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  if (hash === '#/check') return <Diagnostics />
  if (hash === '#/now') return <NowPlaying />
  if (hash === '#/tv') return <Tv />
  return <Home />
}
