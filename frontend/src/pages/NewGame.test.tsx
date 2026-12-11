import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { player, renderRoutes, session, stubApi } from '../test/fixtures'
import { NewGame } from './NewGame'

afterEach(() => vi.unstubAllGlobals())

const group = { id: 'g1', name: 'Friday', defaultBuyIn: 100, defaultMaxRefills: 3, defaultCurrency: 'UYU', createdAt: '' }
const members = [
  { id: 'p1', groupId: 'g1', displayName: 'Ana', archived: false },
  { id: 'p2', groupId: 'g1', displayName: 'Nico', archived: false },
]

const setup = () => {
  const fetchMock = stubApi({
    'GET /groups/g1': () => group,
    'GET /groups/g1/players': () => members,
    'POST /groups/g1/sessions': () => session([player('p1', 'Ana'), player('p2', 'Nico')]),
  })
  renderRoutes(
    [{ path: '/groups/:groupId/new', element: <NewGame /> }, { path: '/sessions/:id', element: <p>live page</p> }],
    '/groups/g1/new',
  )
  return fetchMock
}

it('blocks starting until two players are selected', async () => {
  setup()
  await userEvent.click(await screen.findByRole('button', { name: '+ Ana' }))
  expect(screen.getByRole('button', { name: /Start game/ })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: '+ Nico' }))
  expect(screen.getByRole('button', { name: /Start game/ })).toBeEnabled()
})

it('posts the chosen players, buy-in, currency and refill limit, then opens the session', async () => {
  const fetchMock = setup()
  await userEvent.click(await screen.findByRole('button', { name: '+ Ana' }))
  await userEvent.click(screen.getByRole('button', { name: '+ Nico' }))
  const buyIn = screen.getByLabelText('Buy-in')
  await userEvent.clear(buyIn)
  await userEvent.type(buyIn, '250')
  await userEvent.selectOptions(screen.getByLabelText('Currency'), 'USD')
  await userEvent.click(screen.getByRole('button', { name: 'More refills' }))
  await userEvent.type(screen.getByLabelText('Game name'), '!')
  await userEvent.click(screen.getByRole('button', { name: /Start game/ }))

  expect(await screen.findByText('live page')).toBeInTheDocument()
  const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
  expect(JSON.parse(init!.body as string)).toEqual({
    playerIds: ['p1', 'p2'], name: expect.stringMatching(/^Game .*!$/), buyInAmount: 250, currency: 'USD', maxRefills: 4,
  })
})

it('sends unlimitedRefills when Unlimited is checked', async () => {
  const fetchMock = setup()
  await userEvent.click(await screen.findByRole('button', { name: '+ Ana' }))
  await userEvent.click(screen.getByRole('button', { name: '+ Nico' }))
  await userEvent.click(screen.getByLabelText('Unlimited'))
  await userEvent.click(screen.getByRole('button', { name: /Start game/ }))

  await screen.findByText('live page')
  const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
  expect(JSON.parse(init!.body as string)).toMatchObject({ unlimitedRefills: true })
  expect(JSON.parse(init!.body as string)).not.toHaveProperty('maxRefills')
})
