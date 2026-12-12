import { shareReceiptFile } from './receiptShare'

afterEach(() => vi.unstubAllGlobals())
const blob = new Blob(['x'], { type: 'image/png' })

it('shares the file when the browser can share files', async () => {
  const share = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { canShare: () => true, share })
  expect(await shareReceiptFile(blob, 'r.png', { title: 'T', text: 'x' })).toBe('shared')
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'T', files: [expect.any(File)] }))
})

it('downloads the png when files cannot be shared', async () => {
  vi.stubGlobal('navigator', {})
  URL.createObjectURL = vi.fn(() => 'blob:x')
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  expect(await shareReceiptFile(blob, 'r.png', { title: 'T', text: 'x' })).toBe('downloaded')
  expect(click).toHaveBeenCalled()
})

it('downloads instead when the share sheet is refused (e.g. the tap expired while drawing)', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('no gesture', 'NotAllowedError'))
  vi.stubGlobal('navigator', { canShare: () => true, share })
  URL.createObjectURL = vi.fn(() => 'blob:x')
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  expect(await shareReceiptFile(blob, 'r.png', { title: 'T', text: 'x' })).toBe('downloaded')
  expect(click).toHaveBeenCalled()
})

it('treats a dismissed share sheet as done', async () => {
  vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('cancel', 'AbortError')) })
  expect(await shareReceiptFile(blob, 'r.png', { title: 'T', text: 'x' })).toBe('shared')
})
