const KEY = 'ghar-khata-invite'

export function rememberInvite(token: string) {
  if (token) sessionStorage.setItem(KEY, token)
}

export function peekInvite(): string {
  return sessionStorage.getItem(KEY) ?? ''
}

export function clearInvite() {
  sessionStorage.removeItem(KEY)
}

export function nextHouseholdPath(): string {
  const token = peekInvite()
  return token ? `/join?token=${encodeURIComponent(token)}` : '/setup'
}
