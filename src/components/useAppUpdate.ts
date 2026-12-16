import { useEffect, useState } from 'react'

/**
 * True once a new version of the app has taken over in the background.
 * The service worker activates new versions at once (autoUpdate), but the open
 * page keeps the old code until it reloads. Also asks for an update check each
 * time the app comes back to the screen, because an installed app is rarely reloaded.
 */
export function useAppUpdate(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const sw = navigator.serviceWorker
    const hadController = !!sw.controller // the first install is not an update
    const onChange = () => {
      if (hadController) setReady(true)
    }
    const check = () => {
      if (document.visibilityState === 'visible') void sw.getRegistration().then((r) => r?.update()).catch(() => undefined)
    }
    sw.addEventListener('controllerchange', onChange)
    document.addEventListener('visibilitychange', check)
    return () => {
      sw.removeEventListener('controllerchange', onChange)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return ready
}
