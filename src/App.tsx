import { useSyncExternalStore } from 'react'
import Home from './pages/Home'
import Diagnostics from './pages/Diagnostics'
import NowPlaying from './pages/NowPlaying'
import Tv from './pages/Tv'
import { OfflineNotice } from './components/OfflineNotice'
import { UpdateBanner } from './components/UpdateBanner'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// Hash routing: a static host needs no rewrite rules, and the Android back button works.
export default function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const page =
    hash === '#/check' ? <Diagnostics /> : hash === '#/now' ? <NowPlaying /> : hash === '#/tv' ? <Tv /> : <Home />
  return (
    <>
      <UpdateBanner />
      <OfflineNotice />
      {page}
    </>
  )
}
