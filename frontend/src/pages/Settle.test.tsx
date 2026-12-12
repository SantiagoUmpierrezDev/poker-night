import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { player, renderRoutes, session, stubApi } from '../test/fixtures'
import { SettleRoute } from './Settle'

vi.mock('../lib/receiptCanvas', () => ({ renderReceipt: vi.fn().mockRejectedValue(new Error('no canvas')) }))

afterEach(() => vi.unstubAllGlobals())

const transfer = { id: 't1', fromPlayerId: 'p2', fromDisplayName: 'Nico', toPlayerId: 'p1', toDisplayName: 'Ana', amount: 50, paidAt: null }
const settled = session(
  [player('p1', 'Ana', { net: 50 }), player('p2', 'Nico', { net: -50 })],
  { status: 'Settled', transfers: [transfer] },
)

const renderSettle = () => renderRoutes([{ path: '/sessions/:id/settle', element: <SettleRoute /> }], '/sessions/s1/settle')

it('shows each net with its sign', async () => {
  stubApi({ 'GET /sessions/s1': () => settled })
  renderSettle()

  expect(await screen.findByText('+$50')).toBeInTheDocument()
  expect(screen.getByText('−$50')).toBeInTheDocument()
})

it('marking a transfer paid sends the request and updates the paid count', async () => {
  const fetchMock = stubApi({
    'GET /sessions/s1': () => settled,
    'PUT /sessions/s1/transfers/t1/paid': () => ({ ...settled, transfers: [{ ...transfer, paidAt: '2026-12-10T23:00:00Z' }] }),
  })
  renderSettle()

  expect(await screen.findByText('1 transfer, 0 paid')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox'))

  expect(await screen.findByText('1 transfer, 1 paid')).toBeInTheDocument()
  const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PUT')!
  expect(init?.body).toBe(JSON.stringify({ paid: true }))
})

it('falls back to copying the text summary when the receipt image cannot be drawn', async () => {
  stubApi({ 'GET /sessions/s1': () => settled })
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  renderSettle()

  await userEvent.click(await screen.findByRole('button', { name: 'Share summary' }))

  expect(await screen.findByText('Summary copied')).toBeInTheDocument()
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Nico → Ana: $50'))
})
