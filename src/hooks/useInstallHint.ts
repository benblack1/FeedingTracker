import { useState } from 'react'

const DISMISS_KEY = 'nuzzle:installHintDismissed'

function isIosBrowserNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }
  const ua = navigator.userAgent || ''
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!isIos) return false

  const isStandalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)

  return !isStandalone
}

export function useInstallHint() {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(DISMISS_KEY) === '1') {
        return false
      }
    } catch {
      // ignore storage access issues
    }
    return isIosBrowserNonStandalone()
  })

  const dismiss = () => {
    setVisible(false)
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DISMISS_KEY, '1')
      }
    } catch {
      // ignore
    }
  }

  return { showInstallHint: visible, dismissInstallHint: dismiss }
}
