const ROOT_PATHS = new Set(['/', '/auth'])

function closeOpenOverlay() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    void (document.exitFullscreen?.() || document.webkitExitFullscreen?.())
    return true
  }

  const dialogs = [...document.querySelectorAll('[aria-modal="true"], [role="dialog"]')]
  const dialog = dialogs.at(-1)
  if (dialog) {
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    if (!dialog.isConnected) return true
    const close = dialog.querySelector('button[aria-label], [data-close]')
    if (close) {
      close.click()
      return true
    }
    const scrim = dialog.previousElementSibling
    if (scrim && (scrim.getAttribute('aria-hidden') === 'true' || /scrim|backdrop|dialog/i.test(scrim.className))) {
      scrim.click()
      return true
    }
    return true
  }

  const expanded = document.querySelector('[aria-expanded="true"][aria-haspopup], [aria-expanded="true"][aria-controls]')
  if (expanded) {
    expanded.click()
    return true
  }
  return false
}

export function installNativeBackButton({ getPath, goBack, goHome } = {}) {
  window.__abidingAnchorHandleBack = () => {
    if (closeOpenOverlay()) return 'handled'
    const path = typeof getPath === 'function' ? getPath() : window.location.pathname
    if (!ROOT_PATHS.has(path)) {
      if (typeof goBack === 'function') goBack()
      else window.history.back()
      window.setTimeout(() => {
        const next = typeof getPath === 'function' ? getPath() : window.location.pathname
        if (next === path && typeof goHome === 'function') goHome()
      }, 40)
      return 'handled'
    }
    return 'exit'
  }
}
