import { useEffect, useState } from 'react'
import { useLayout } from '../../lib/useLayout'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Desktop install affordance (Desktop 09). Renders only when the browser
 * offers installation and the window is desktop/wide, so phone UI is
 * unchanged. The captured event is single-use.
 */
export function InstallButton() {
  const layout = useLayout()
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setDeferred(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!deferred || (layout !== 'desktop' && layout !== 'wide')) return null
  return (
    <button
      type="button"
      className="ghost-btn install-button"
      onClick={async () => {
        const event = deferred
        setDeferred(null)
        await event.prompt()
        await event.userChoice.catch(() => undefined)
      }}
    >
      Install app
    </button>
  )
}
