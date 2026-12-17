import { useSyncExternalStore } from 'react'
import Home from './pages/Home'
import Diagnostics from './pages/Diagnostics'
import NowPlaying from './pages/NowPlaying'
import { isCheckRoute } from './diagnostics/sets'
import Tv from './pages/Tv'
import TvAudio from './pages/TvAudio'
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
    isCheckRoute(hash) ? <Diagnostics /> : hash === '#/now' ? <NowPlaying /> : hash === '#/tv' ? (
      <Tv />
    ) : hash === '#/tvaudio' ? (
      <TvAudio />
    ) : (
      <Home />
    )
  return (
    <>
      <UpdateBanner />
      <OfflineNotice />
      {page}
    </>
  )
}
