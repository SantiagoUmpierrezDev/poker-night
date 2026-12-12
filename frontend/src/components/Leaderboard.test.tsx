import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes, stubApi } from '../test/fixtures'
import { Leaderboard } from './Leaderboard'

afterEach(() => vi.unstubAllGlobals())

const render = () => renderRoutes([{ path: '/', element: <Leaderboard groupId="g1" /> }], '/')
const stat = (playerId: string, displayName: string, net: number) => ({ playerId, displayName, games: 2, net, wins: 1, biggestWin: 10 })

it('ranks players with signed amounts and switches currency', async () => {
  stubApi({
    'GET /groups/g1/stats': () => [
      { currency: 'UYU', games: 2, players: [stat('a', 'Ana', 50), stat('b', 'Bob', -50)] },
      { currency: 'USD', games: 1, players: [stat('b', 'Bob', 20), stat('a', 'Ana', -20)] },
    ],
  })
  render()

  const rows = await screen.findAllByRole('listitem')
  expect(within(rows[0]).getByText('Ana')).toBeInTheDocument()
  expect(within(rows[0]).getByText(/^\+/)).toHaveClass('win')
  expect(within(rows[1]).getByText(/^−/)).toHaveClass('loss')

  await userEvent.click(screen.getByRole('button', { name: 'USD' }))
  expect(within(screen.getAllByRole('listitem')[0]).getByText('Bob')).toBeInTheDocument()
})

it('renders nothing without finished games', async () => {
  const fetchMock = stubApi({ 'GET /groups/g1/stats': () => [] })
  render()
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
  expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
