import i18n from 'i18next'
import '../i18n'
import { ApiError, errorMessage } from './client'

const t = i18n.getFixedT('en')

it('uses the action-specific message when the key exists', () => {
  expect(errorMessage(new ApiError(400, null), t, 'start')).toBe('Check the game details and the players, then try again.')
})

it('falls back to the validation text on a 400 without a specific key', () => {
  expect(errorMessage(new ApiError(400, null), t, 'refill')).toBe("Some values aren't valid. Check and try again.")
})

it('falls back to the concurrent text on a 409 without a specific key', () => {
  expect(errorMessage(new ApiError(409, null), t, 'start')).toBe('The game was changed by someone else. We reloaded it, please try again.')
})

it('explains rate limiting on a 429', () => {
  expect(errorMessage(new ApiError(429, null), t, 'start')).toBe('Too many requests in a row. Wait a moment and try again.')
})
