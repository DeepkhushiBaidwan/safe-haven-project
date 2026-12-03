import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Icon } from '../components/Icon'
import { Brand } from '../components/Layout'
import { useStore } from '../lib/store'

type Step = { title: string; body: string; example: ReactNode }

const SAMPLE_ALIASES = ['Moonlit Fox', 'Quiet Fern', 'Amber Wren']

// Onboarding answers the case-study finding that 29% didn't fully understand the concept.
// Each step shows a real piece of the product instead of a decorative illustration.
const STEPS: Step[] = [
  {
    title: 'The people you support stay anonymous.',
    body: 'You show your name, so they know who they’re talking to. They get an alias and a pattern avatar. No names, no profile photos.',
    example: (
      <ul className="example-aliases">
        {SAMPLE_ALIASES.map((a) => (
          <li key={a}>
            <Avatar seed={a} size={40} />
            {a}
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: 'Calls leave no trace.',
    body: 'Video goes directly between you and the other person, encrypted, and is never recorded. Session details are erased on a timer you choose.',
    example: (
      <dl className="example-status">
        <div>
          <dt>Encryption</dt>
          <dd>End to end</dd>
        </div>
        <div>
          <dt>Recording</dt>
          <dd>Never</dd>
        </div>
        <div>
          <dt>Session details</dt>
          <dd>Erased after 24 hours</dd>
        </div>
      </dl>
    ),
  },
  {
    title: 'Booking without a paper trail.',
    body: 'Send a one-time link. The people you support join without giving a name, email or phone number.',
    example: (
      <div className="example-link">
        <Icon name="lock" size={16} />
        <code>safehaven.app/#/j/K7Q2XM4P</code>
      </div>
    ),
  },
]

export function Welcome() {
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()
  const { completeOnboarding } = useStore()
  const step = STEPS[index]
  const last = index === STEPS.length - 1

  const finish = () => {
    completeOnboarding()
    navigate('/login')
  }

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-head">
          <Brand />
          <button type="button" className="btn btn-text" onClick={finish}>
            Skip
          </button>
        </div>

        <div className="progress" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              type="button"
              className={`progress-seg${i <= index ? ' is-done' : ''}`}
              aria-label={`Go to step ${i + 1}`}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>

        <p className="step-count">
          {String(index + 1).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}
        </p>
        <h1 className="display" aria-live="polite">
          {step.title}
        </h1>
        <p className="lede">{step.body}</p>

        <div className="example">{step.example}</div>

        <div className="auth-foot">
          {index > 0 ? (
            <button type="button" className="btn btn-outline" onClick={() => setIndex(index - 1)}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn btn-primary" onClick={last ? finish : () => setIndex(index + 1)}>
            {last ? 'Get started' : 'Next'} <Icon name="arrowRight" size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
