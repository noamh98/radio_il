import { useSyncExternalStore } from 'react'
import Home from './pages/Home'
import Diagnostics from './pages/Diagnostics'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// Hash routing: a static host needs no rewrite rules.
export default function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return hash === '#/check' ? <Diagnostics /> : <Home />
}
