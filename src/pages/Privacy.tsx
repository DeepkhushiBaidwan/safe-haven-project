import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Toggle } from '../components/Toggle'
import { autoDeleteLabel } from '../lib/format'
import { useStore } from '../lib/store'

const DELETE_OPTIONS = [0, 24, 72, 168]

export function Privacy() {
  const { user, settings, updateSettings, updateUser, wipeEverything } = useStore()
  const navigate = useNavigate()
  const [confirmWipe, setConfirmWipe] = useState(false)
  if (!user) return null

  const setHideEmail = (hide: boolean) => void updateUser({ hideEmail: hide })

  const wipe = async () => {
    await wipeEverything()
    navigate('/login', { replace: true })
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="kicker">You’re in control</p>
          <h1 className="display">Privacy and safety</h1>
        </div>
      </header>

      <section className="panel">
        <h2 className="section-title">
          <Icon name="clock" size={18} /> Erase session details
        </h2>
        <div className="seg" role="radiogroup" aria-label="Auto-delete timing">
          {DELETE_OPTIONS.map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={settings.autoDeleteHours === h}
              className="seg-btn"
              onClick={() => void updateSettings({ autoDeleteHours: h })}
            >
              {h === 0 ? 'Right away' : `${h / 24} day${h === 24 ? '' : 's'}`}
            </button>
          ))}
        </div>
        <p className="hint">Ended sessions are erased {autoDeleteLabel(settings.autoDeleteHours)}. Calls are never recorded.</p>
      </section>

      <section className="panel">
        <h2 className="section-title">
          <Icon name="mask" size={18} /> During calls
        </h2>
        <Toggle
          checked={settings.incognitoByDefault}
          onChange={(v) => void updateSettings({ incognitoByDefault: v })}
          label="Start calls with my avatar face"
          hint="Your body still shows, but your face is covered by an avatar that copies your expressions and lips. Your real face never leaves this device."
        />
        <Toggle
          checked={settings.blurByDefault}
          onChange={(v) => void updateSettings({ blurByDefault: v })}
          label="Blur my surroundings"
          hint="Softens your video so faces and rooms are harder to recognise."
        />
      </section>

      <section className="panel">
        <h2 className="section-title">
          <Icon name="eyeOff" size={18} /> Identity
        </h2>
        <Toggle
          checked={user.hideEmail}
          onChange={setHideEmail}
          label="Hide My Email"
          hint={user.hideEmail && user.relayEmail ? <code>{user.relayEmail}</code> : 'Your sign-in email is never shown to anyone.'}
        />
      </section>

      <section className="panel danger-zone">
        <h2 className="section-title">
          <Icon name="trash" size={18} /> Wipe everything now
        </h2>
        <p className="hint">Deletes your account, every session and your settings from Safe Haven immediately. This can’t be undone.</p>
        {confirmWipe ? (
          <div className="row">
            <button type="button" className="btn btn-outline" onClick={() => setConfirmWipe(false)}>
              Keep my data
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void wipe()}>
              Yes, wipe it
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmWipe(true)}>
            Wipe everything
          </button>
        )}
      </section>
    </div>
  )
}
