import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { player, renderRoutes, session, stubApi } from '../test/fixtures'
import { CashOut } from './CashOut'

afterEach(() => vi.unstubAllGlobals())

const open = session([player('p1', 'Ana'), player('p2', 'Nico')])

it('blocks Settle up on a difference and "Settle anyway" sends acceptDiscrepancy after the PUT', async () => {
  const fetchMock = stubApi({
    'GET /sessions/s1': () => open,
    'PUT /sessions/s1/cash-outs': () => open,
    'POST /sessions/s1/settle': () => ({ ...open, status: 'Settled' }),
  })
  renderRoutes(
    [{ path: '/sessions/:id/cash-out', element: <CashOut /> }, { path: '/sessions/:id/settle', element: <p>settle page</p> }],
    '/sessions/s1/cash-out',
  )

  await userEvent.type(await screen.findByLabelText('Ana'), '150')
  await userEvent.type(screen.getByLabelText('Nico'), '40')

  expect(screen.getByRole('button', { name: 'Settle up' })).toBeDisabled()
  expect(screen.getByRole('alert')).toHaveTextContent('$10 is missing')

  await userEvent.click(screen.getByRole('button', { name: 'Settle anyway' }))
  expect(await screen.findByText('settle page')).toBeInTheDocument()

  const calls = fetchMock.mock.calls.slice(1).map(([url, init]) => [init?.method, url, init?.body])
  expect(calls).toEqual([
    ['PUT', '/api/sessions/s1/cash-outs', JSON.stringify({ cashOuts: [{ playerId: 'p1', amount: 150 }, { playerId: 'p2', amount: 40 }] })],
    ['POST', '/api/sessions/s1/settle', JSON.stringify({ acceptDiscrepancy: true })],
  ])
})

it('shows an empty input for a player who joins mid-edit and keeps settling blocked', async () => {
  let current = open
  const fetchMock = stubApi({
    'GET /sessions/s1': () => current,
    'PUT /sessions/s1/cash-outs': () => current,
    'POST /sessions/s1/settle': () => current,
  })
  renderRoutes([{ path: '/sessions/:id/cash-out', element: <CashOut /> }], '/sessions/s1/cash-out')

  await userEvent.type(await screen.findByLabelText('Ana'), '100')
  await userEvent.type(screen.getByLabelText('Nico'), '100')
  expect(screen.getByRole('button', { name: 'Settle up' })).toBeEnabled()

  current = session([player('p0', 'Zoe'), player('p1', 'Ana'), player('p2', 'Nico')])
  const zoe = await screen.findByLabelText('Zoe', {}, { timeout: 7000 })
  expect(zoe).toHaveValue('')
  expect(screen.getByLabelText('Ana')).toHaveValue('100')
  expect(screen.getByLabelText('Nico')).toHaveValue('100')
  expect(screen.getByRole('button', { name: 'Settle up' })).toBeDisabled()
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)
}, 10000)
