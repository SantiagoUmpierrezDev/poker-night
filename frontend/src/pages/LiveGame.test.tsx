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

it('late join posts the picked group player and adds them to the table', async () => {
  const zoe = player('p3', 'Zoe')
  const fetchMock = stubApi({
    'GET /sessions/s1': () => open,
    'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }),
    'GET /groups/g1/players': () => [ana, nico, zoe].map((p) => ({ id: p.playerId, groupId: 'g1', displayName: p.displayName, archived: false })),
    'POST /sessions/s1/players': () => session([ana, nico, zoe]),
  })
  renderLive()

  await userEvent.click(await screen.findByRole('button', { name: '+ Add late player' }))
  expect(screen.queryByRole('button', { name: '+ Ana' })).not.toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: '+ Zoe' }))

  expect(await screen.findByTestId('bank-total')).toHaveTextContent('$400')
  const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
  expect(url).toBe('/api/sessions/s1/players')
  expect(init?.body).toBe(JSON.stringify({ playerId: 'p3' }))
})

it('deleting a game asks for confirmation, then returns to the group', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  const fetchMock = stubApi({
    'GET /sessions/s1': () => open,
    'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }),
    'DELETE /sessions/s1': () => null,
  })
  renderRoutes([{ path: '/sessions/:id', element: <Session /> }, { path: '/groups/:groupId', element: <p>group page</p> }], '/sessions/s1')

  const del = await screen.findByRole('button', { name: 'Delete game' })
  await userEvent.click(del)
  expect(fetchMock).not.toHaveBeenCalledWith('/api/sessions/s1', expect.objectContaining({ method: 'DELETE' }))

  await userEvent.click(del)
  expect(await screen.findByText('group page')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s1', expect.objectContaining({ method: 'DELETE' }))
  confirm.mockRestore()
})

it('removes a player added by mistake after confirming, and the pot goes back', async () => {
  const zoe = player('p3', 'Zoe')
  const three = session([ana, nico, zoe])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const fetchMock = stubApi({
    'GET /sessions/s1': () => three,
    'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }),
    'DELETE /sessions/s1/players/p3': () => open,
  })
  renderLive()

  expect(await screen.findByTestId('bank-total')).toHaveTextContent('$400')
  // Nico has a refill: no remove button.
  expect(screen.queryByRole('button', { name: 'Remove Nico from the game' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remove Zoe from the game' }))

  expect(await screen.findByText('$300', { selector: '[data-testid="bank-total"]' })).toBeInTheDocument()
  expect(screen.queryByText('Zoe')).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s1/players/p3', expect.objectContaining({ method: 'DELETE' }))
})

it('does nothing when the remove confirm is declined', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false)
  const fetchMock = stubApi({ 'GET /sessions/s1': () => session([ana, player('p3', 'Zoe'), player('p4', 'Leo')]), 'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }) })
  renderLive()
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Zoe from the game' }))
  expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false)
})

it('does not offer removal when only two players are in the game', async () => {
  stubApi({ 'GET /sessions/s1': () => session([ana, player('p3', 'Zoe')]), 'GET /groups/g1': () => ({ id: 'g1', name: 'Friday' }) })
  renderLive()
  expect(await screen.findByText('Zoe')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Remove .* from the game$/ })).not.toBeInTheDocument()
})
