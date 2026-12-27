// Sends the salary app's phone notifications (Web Push). Only the database calls it, with the key in salary.push_secret.
//  { notice: no }  one of the three steps of a period, to everyone it is for
//  { phone: no }   a test, to one phone
//  { keys: true }  makes the key pair once; the private key never leaves the server
import postgres from 'npm:postgres@3.4.7'
import webpush from 'npm:web-push@3.6.7'

const SITE = 'https://planningandhrdda-code.github.io/salary-app/'
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 5 })
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })
type Phone = { no: string; endpoint: string; p256dh: string; auth: string }

async function send(phones: Phone[], message: Record<string, unknown>) {
  const [k] = await sql`select vapid_public, vapid_private from salary.push_secret where only_row`
  webpush.setVapidDetails(SITE, k.vapid_public, k.vapid_private)
  const done = await Promise.all(phones.map(async (f) => {
    try {
      await webpush.sendNotification({ endpoint: f.endpoint, keys: { p256dh: f.p256dh, auth: f.auth } }, JSON.stringify(message), { TTL: 3 * 86400, urgency: 'high', timeout: 15000 })
      return true
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await sql`delete from salary.phones where no = ${f.no}` // the phone or browser dropped it
      else console.error('not sent', code, (e as Error).message)
      return false
    }
  }))
  return { phones: phones.length, sent: done.filter(Boolean).length }
}

Deno.serve(async (req) => {
  try {
    const [secret] = await sql`select hook_key, vapid_public from salary.push_secret where only_row`
    if (req.method !== 'POST' || !secret || req.headers.get('x-hook-key') !== secret.hook_key) return json({ error: 'forbidden' }, 403)
    const body = await req.json()
    if (body.keys) {
      if (!secret.vapid_public) {
        const k = webpush.generateVAPIDKeys()
        await sql`update salary.push_secret set vapid_public = ${k.publicKey}, vapid_private = ${k.privateKey} where only_row and vapid_public is null`
      }
      return json({ ok: true })
    }
    if (body.phone) {
      const phones = await sql<Phone[]>`select no, endpoint, p256dh, auth from salary.phones where no = ${body.phone}`
      return json(await send(phones, { title: 'Notifications are on', body: 'You will get a message here at every step of your salary.', tag: 'test' }))
    }
    const [n] = await sql`select no, period, salary.notice_text(kind) as text from salary.notices where no = ${body.notice} and sent is null and not old`
    if (!n) return json({ error: 'not found' }, 404)
    const phones = await sql<Phone[]>`select no, endpoint, p256dh, auth from salary.notice_phones(${n.no})`
    const r = await send(phones, { ...n.text, tag: `salary ${n.period}` })
    await sql`update salary.notices set phones = ${r.phones}, sent = ${r.sent} where no = ${n.no}`
    return json(r)
  } catch (e) {
    console.error(e)
    return json({ error: 'failed' }, 500)
  }
})
