import type { Draft, Line } from './logic.ts'

export type Complaint = { no: number; at: string; id?: string; period: string; kind: string; text: string; status: string; reply: string; replyAt: string | null }
export type Rating = { id?: string; period: string; stars: number; recs: string; feedback: string }
export type Receipt = { id?: string; period: string; date: string; comment: string }
export type Step = { kind: 'preparing' | 'accountant'; period: string; title: string; body: string }
export type Notice = { kind: 'preparing' | 'accountant' | 'ready'; period: string; at: string; phones: number | null; sent: number | null; old: boolean }
export type MustChange = { mustChange: true; username: string; name: string; key: string }
export type Mine = {
  role: 'assistant'; mustChange?: undefined; id: string; name: string; username: string; key: string; current: string; ready: boolean; top: string[]; step: Step | null
  lines: Line[]; receipts: Receipt[]; ratings: Rating[]; messages: { period: string; text: string }[]; complaints: Complaint[]
}
export type Person = { id: string; name: string; active: boolean; deleted: boolean; username: string | null; mustChange: boolean | null; hasPassword: boolean | null; key: string | null; lastLogin: string | null }
export type Note = { no: number; at: string; period: string; id: string; note: string; fixPeriod: string; status: string }
export type RuleGroup = 'fixed' | 'task' | 'monthly' | 'hr' | 'stopped'
export type Rule = { no: number; title: string; grp: RuleGroup; items: { name: string; amount: string; note: string }[]; notes: string; at: string }
export type NewAccount = { id: string; name: string; username: string; password: string; key: string }
export type Admin = {
  role: 'admin'; mustChange?: undefined; username: string; key: string; current: string; ready: boolean; top: string[]; roster: Person[]
  lines: (Line & { no: number; id: string; name: string })[]; receipts: Receipt[]; ratings: Rating[]
  messages: { id: string; period: string; text: string; at: string }[]; complaints: Complaint[]; notes: Note[]; rules: Rule[]; notices: Notice[]; texts: Record<Notice['kind'], { title: string; body: string }>; phones: number; draft: Draft | null; sheetNames: Record<string, string>; newAccount?: NewAccount
}
export type View = Mine | Admin | MustChange
export type Act = (action: string, data?: Record<string, unknown>) => Promise<View>

const KEY = 'daif-salary-session'
let token = ''
// A tab keeps its own sign-in, so opening an assistant's link in another tab does not change it. A new tab starts from the one kept on the device.
try { token = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? '' } catch { /* private mode */ }
export const hasSession = () => token !== ''
export function setToken(t: string, keep = false) {
  const old = token
  token = t
  try {
    if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY)
    if (t && keep) localStorage.setItem(KEY, t); else if (localStorage.getItem(KEY) === old) localStorage.removeItem(KEY)
  } catch { /* private mode */ }
}

export class ApiError extends Error {}

export async function call<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_URL}/rest/v1/rpc/salary_api`, {
      method: 'POST',
      headers: { apikey: import.meta.env.VITE_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p: { ...data, action, token } }),
    })
  } catch { throw new ApiError('No connection. Check your internet and try again.') }
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(body?.message || 'Something went wrong. Try again.')
  return body as T
}

export const personalLink = (key: string) => `${location.origin}${location.pathname}#/me/${key}`
