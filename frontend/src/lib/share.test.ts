import { shareOrCopy } from './share'

afterEach(() => vi.unstubAllGlobals())

it('copies and calls onCopied when share is unavailable', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const onCopied = vi.fn(), onFailed = vi.fn()
  await shareOrCopy({ url: 'u' }, onCopied, onFailed)
  expect(writeText).toHaveBeenCalledWith('u')
  expect(onCopied).toHaveBeenCalled()
  expect(onFailed).not.toHaveBeenCalled()
})

it('calls onFailed when the clipboard is missing', async () => {
  vi.stubGlobal('navigator', {})
  const onCopied = vi.fn(), onFailed = vi.fn()
  await shareOrCopy({ url: 'u' }, onCopied, onFailed)
  expect(onFailed).toHaveBeenCalled()
  expect(onCopied).not.toHaveBeenCalled()
})

it('calls onFailed when writeText rejects', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  const onFailed = vi.fn()
  await shareOrCopy({ url: 'u' }, vi.fn(), onFailed)
  expect(onFailed).toHaveBeenCalled()
})

it('stays silent when the share sheet is dismissed', async () => {
  vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')) })
  const onCopied = vi.fn(), onFailed = vi.fn()
  await shareOrCopy({ url: 'u' }, onCopied, onFailed)
  expect(onCopied).not.toHaveBeenCalled()
  expect(onFailed).not.toHaveBeenCalled()
})
