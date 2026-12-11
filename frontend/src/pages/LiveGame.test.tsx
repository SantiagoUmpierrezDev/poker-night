import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { player, renderRoutes, session, stubApi } from '../test/fixtures'
import { Session } from './Session'

afterEach(() => vi.unstubAllGlobals())

const nico = player('p1', 'Nico', {
  totalBuyIn: 200, refillCount: 1,
  buyIns: [
    { id: 'b-init', kind: 'Initial', amount: 100, createdAt: '2026-12-10T20:00:00Z' },
    { id: 'b-refill', kind: 'Refill', amount: 100, createdAt: new Date().toISOString() },
  ],
})
const ana = player('p2', 'Ana')
const open = session([ana, nico])

const renderLive = () => renderRoutes([{ path: '/sessions/:id', element: <Session /> }], '/sessions/s1')

it('shows players and the bank total, and a refill updates the total from the response', async () => {
  const fetchMock = stubApi({
    'GET /sessions/s1': () => open,
    'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }),
    'POST /sessions/s1/players/p2/refills': () => ({ ...open, totalInBank: 400 }),
  })
  renderLive()

  expect(await screen.findByText('Nico')).toBeInTheDocument()
  expect(screen.getByText('Ana')).toBeInTheDocument()
  expect(screen.getByTestId('bank-total')).toHaveTextContent('$300')

  const anaCard = screen.getByText('Ana').closest('li')!
  await userEvent.click(within(anaCard).getByRole('button', { name: '+ Refill' }))

  expect(await screen.findByText('$400', { selector: '[data-testid="bank-total"]' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s1/players/p2/refills', expect.objectContaining({ method: 'POST' }))
})

it('Undo voids the most recent refill', async () => {
  const fetchMock = stubApi({
    'GET /sessions/s1': () => open,
    'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }),
    'POST /sessions/s1/buy-ins/b-refill/void': () => session([ana, player('p1', 'Nico')]),
  })
  renderLive()

  expect(await screen.findByText(/Last: Nico refilled/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))

  expect(await screen.findByTestId('bank-total')).toHaveTextContent('$200')
  expect(screen.queryByText(/Last:/)).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s1/buy-ins/b-refill/void', expect.objectContaining({ method: 'POST' }))
})
