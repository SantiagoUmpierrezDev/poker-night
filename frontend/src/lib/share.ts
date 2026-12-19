// Native share sheet when available, otherwise copy to the clipboard and let the caller toast success or failure.
export async function shareOrCopy(data: { title?: string; text?: string; url?: string }, onCopied: () => void, onFailed: () => void) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data)
    } catch {
      // user dismissed the share sheet
    }
    return
  }
  try {
    await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join(' '))
    onCopied()
  } catch {
    onFailed()
  }
}
