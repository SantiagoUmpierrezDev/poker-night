import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useToast } from '../components/toastContext'
import { api, ApiError, errorMessage, send } from './client'
import type {
  CreateGroupRequest, CreatePlayerRequest, CurrencyStats, GroupResponse, PlayerResponse,
  SessionResponse, SessionSummary, SetCashOutsRequest, SettleRequest, StartSessionRequest,
} from './types'

export const useGroup = (id: string) =>
  useQuery({ queryKey: ['group', id], queryFn: () => api<GroupResponse>(`/groups/${id}`), retry: false, enabled: !!id })

export const usePlayers = (groupId: string) =>
  useQuery({ queryKey: ['players', groupId], queryFn: () => api<PlayerResponse[]>(`/groups/${groupId}/players`) })

export const useGroupSessions = (groupId: string) =>
  useQuery({ queryKey: ['groupSessions', groupId], queryFn: () => api<SessionSummary[]>(`/groups/${groupId}/sessions`) })

export const useGroupStats = (groupId: string) =>
  useQuery({ queryKey: ['groupStats', groupId], queryFn: () => api<CurrencyStats[]>(`/groups/${groupId}/stats`) })

export const useSession = (id: string) =>
  useQuery({
    queryKey: ['session', id],
    queryFn: () => api<SessionResponse>(`/sessions/${id}`),
    retry: false,
    refetchInterval: (query) => (query.state.data?.status === 'Open' ? 5000 : false),
    refetchIntervalInBackground: false,
  })

export const useCreateGroup = () =>
  useMutation({ mutationFn: (req: CreateGroupRequest) => send<GroupResponse>('POST', '/groups', req) })

export function useRenameGroup(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => send<GroupResponse>('PATCH', `/groups/${id}`, { name }),
    onSuccess: (group) => qc.setQueryData(['group', id], group),
  })
}

export function useCreatePlayer(groupId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: CreatePlayerRequest) => send<PlayerResponse>('POST', `/groups/${groupId}/players`, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['players', groupId] }),
  })
}

export function useStartSession(groupId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: StartSessionRequest) => send<SessionResponse>('POST', `/groups/${groupId}/sessions`, req),
    onSuccess: (session) => {
      qc.setQueryData(['session', session.id], session)
      return qc.invalidateQueries({ queryKey: ['groupSessions', groupId] })
    },
  })
}

// For session screens: `fn` calls an endpoint that returns the updated session. Failures toast a message translated for `action`.
export function useSessionMutation<TVars = void>(
  sessionId: string,
  action: string,
  fn: (vars: TVars) => Promise<SessionResponse>,
) {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: (session) => qc.setQueryData(['session', sessionId], session),
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) void qc.invalidateQueries({ queryKey: ['session', sessionId] })
      toast(errorMessage(err, t, action))
    },
  })
}

const sessionUrl = (id: string) => `/sessions/${id}`

export const useRefill = (id: string) =>
  useSessionMutation(id, 'refill', (playerId: string) => send<SessionResponse>('POST', `${sessionUrl(id)}/players/${playerId}/refills`))

export const useVoidBuyIn = (id: string) =>
  useSessionMutation(id, 'void', (buyInId: string) => send<SessionResponse>('POST', `${sessionUrl(id)}/buy-ins/${buyInId}/void`))

export const useLateJoin = (id: string) =>
  useSessionMutation(id, 'lateJoin', (playerId: string) => send<SessionResponse>('POST', `${sessionUrl(id)}/players`, { playerId }))

export const useRemovePlayer = (id: string) =>
  useSessionMutation(id, 'removePlayer', (playerId: string) => send<SessionResponse>('DELETE', `${sessionUrl(id)}/players/${playerId}`))

// Saves every cash-out, then settles in one go.
export const useSettle = (id: string) =>
  useSessionMutation(id, 'settle', async (v: SetCashOutsRequest & SettleRequest) => {
    await send<SessionResponse>('PUT', `${sessionUrl(id)}/cash-outs`, { cashOuts: v.cashOuts })
    return send<SessionResponse>('POST', `${sessionUrl(id)}/settle`, { acceptDiscrepancy: v.acceptDiscrepancy })
  })

export const useSetPaid = (id: string) =>
  useSessionMutation(id, 'paid', (v: { transferId: string; paid: boolean }) =>
    send<SessionResponse>('PUT', `${sessionUrl(id)}/transfers/${v.transferId}/paid`, { paid: v.paid }))

export const useCloseSession = (id: string) =>
  useSessionMutation(id, 'close', () => send<SessionResponse>('POST', `${sessionUrl(id)}/close`))

export const useReopenSession = (id: string) =>
  useSessionMutation(id, 'reopen', () => send<SessionResponse>('POST', `${sessionUrl(id)}/reopen`))

export function useDeleteSession(id: string, groupId: string) {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const toast = useToast()
  return useMutation({
    mutationFn: () => send<void>('DELETE', sessionUrl(id)),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['session', id] })
      return qc.invalidateQueries({ queryKey: ['groupSessions', groupId] })
    },
    onError: (err) => toast(errorMessage(err, t, 'delete')),
  })
}
