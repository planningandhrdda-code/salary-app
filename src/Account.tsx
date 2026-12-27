import { useState, type ReactNode } from 'react'
import { AtSign, BellRing, Link2, LockKeyhole, UserRound, type LucideIcon } from 'lucide-react'
import { personalLink, type View } from './api.ts'
import { AccountForm } from './Login.tsx'
import { NotifyChoice, type Push } from './Notify.tsx'
import { CopyButton, Dialog, Face } from './ui.tsx'

/** The person's own name, username, password and personal link. */
export function MyAccount({ name, role, username, link, push, setView }: { push: Push; name: string; role: string; username: string; link: string; setView: (v: View) => void }) {
  const [part, setPart] = useState<'username' | 'password' | null>(null)
  const [saved, setSaved] = useState('')
  const url = personalLink(link), change = (p: 'username' | 'password') => <button className="btn small" aria-label={`Change ${p}`} onClick={() => { setSaved(''); setPart(p) }}>Change</button>
  return <section className="full me">
    <div className="tile azure"><Face name={name} /><p><b className="mid">{name}</b><span>{role}</span></p></div>
    <p role="status" className={saved ? 'info' : 'none'}>{saved}</p>
    <ul>
      <Row icon={UserRound} hue="azure" label="Name">{name}</Row>
      <Row icon={AtSign} hue="aqua" label="Username" action={change('username')}>{username}</Row>
      <Row icon={LockKeyhole} hue="blush" label="Password" action={change('password')} hint={role === 'Admin' ? "Only you know it, so it can't be shown." : "Dr Khaled can see it, so don't use one from your email or bank. If you forget it, ask on Slack."}><span aria-label="Hidden">••••••••</span></Row>
      <Row icon={Link2} hue="mint" label="Personal link" action={<CopyButton text={url} label="Copy link" />} hint="It opens your page straight away. On a new device it asks for your password once."><a href={url} target="_blank" rel="noreferrer">{url.replace('https://', '')}</a></Row>
      <li><i className="sky"><BellRing /></i><div><h2>Notifications</h2><NotifyChoice push={push} /></div></li>
    </ul>
    {part && <Dialog title={part === 'username' ? 'Change username' : 'Change password'} onClose={() => setPart(null)}>
      <AccountForm seen={role !== 'Admin'} part={part} username={username} button="Save" onSaved={(v) => { setView(v); setPart(null); setSaved(part === 'username' ? 'Your new username is saved.' : 'Your new password is saved.') }} /></Dialog>}
  </section>
}

function Row({ icon: Icon, hue, label, hint, action, children }: { icon: LucideIcon; hue: string; label: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return <li><i className={hue}><Icon /></i><div><h2>{label}</h2><p>{children}</p>{hint && <small>{hint}</small>}</div>{action}</li>
}
