import { createBrowserRouter, Outlet } from 'react-router'
import { CashOut } from './pages/CashOut'
import { Group } from './pages/Group'
import { Home } from './pages/Home'
import { NewGame } from './pages/NewGame'
import { Session } from './pages/Session'
import { SettleRoute } from './pages/Settle'

const routes = [
  {
    element: <main className="app"><Outlet /></main>,
    children: [
      { path: '/', element: <Home /> },
      { path: '/groups/:groupId', element: <Group /> },
      { path: '/groups/:groupId/new', element: <NewGame /> },
      { path: '/sessions/:id', element: <Session /> },
      { path: '/sessions/:id/cash-out', element: <CashOut /> },
      { path: '/sessions/:id/settle', element: <SettleRoute /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
