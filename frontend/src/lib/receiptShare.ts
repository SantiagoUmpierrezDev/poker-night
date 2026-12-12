// Native share sheet with the PNG when the browser can share files, otherwise a plain download. Returns what happened.
export async function shareReceiptFile(blob: Blob, filename: string, data: { title: string; text: string }): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], ...data })
      return 'shared'
    } catch (e) {
      // AbortError = the user closed the sheet. Anything else (e.g. NotAllowedError when drawing outlasted the tap) → download.
      if (e instanceof DOMException && e.name === 'AbortError') return 'shared'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
