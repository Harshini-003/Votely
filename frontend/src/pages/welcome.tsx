import { lazy, Suspense, useRef, useState } from 'react'
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from 'motion/react'
import {
  Activity,
  BarChart3,
  ChevronDown,
  CircleCheck,
  ClipboardList,
  Globe2,
  Layers3,
  LockKeyhole,
  QrCode,
  Share2,
  Smartphone,
  UsersRound,
  Vote,
} from 'lucide-react'
import { Link } from 'react-router'
import { Skeleton } from '@/components/ui/primitives'
import { Reveal } from '@/components/ui/reveal'
import { BallotDemo } from '@/features/polls/ballot-demo'
import { heroPoll } from '@/features/polls/sample-polls'

const PollDiscovery = lazy(() =>
  import('@/features/polls/poll-discovery').then(({ PollDiscovery }) => ({
    default: PollDiscovery,
  })),
)
const Analytics = lazy(() =>
  import('@/features/analytics/analytics-preview').then(
    ({ AnalyticsPreview }) => ({ default: AnalyticsPreview }),
  ),
)
const DevConnectionStatus = import.meta.env.DEV
  ? lazy(() =>
      import('@/features/health/connection-status').then(
        ({ ConnectionStatus }) => ({ default: ConnectionStatus }),
      ),
    )
  : null

const features = [
  {
    title: 'Real-time results',
    text: 'Follow aggregate results as votes arrive, when the poll’s results policy allows it.',
    icon: Activity,
    art: 'bars',
  },
  {
    title: 'Secure voting',
    text: 'Eligibility rules and one ballot per eligible account.',
    icon: LockKeyhole,
    art: 'lock',
  },
  {
    title: 'Advanced analytics',
    text: 'Explore turnout, participation trends, and how choices compare.',
    icon: BarChart3,
    art: 'trend',
  },
  {
    title: 'Public and private polls',
    text: 'Open the question to everyone or invite a selected audience.',
    icon: Globe2,
  },
  {
    title: 'Smart poll creation',
    text: 'Start with a question and refine the options before publishing.',
    icon: Layers3,
  },
  {
    title: 'Organization elections',
    text: 'Manage candidates and voter eligibility in one workspace.',
    icon: UsersRound,
  },
  {
    title: 'QR code sharing',
    text: 'Bring an in-person audience into the same poll.',
    icon: QrCode,
  },
  {
    title: 'Mobile-friendly voting',
    text: 'Read the question, choose an answer, and review it on a small screen.',
    icon: Smartphone,
  },
]

const steps = [
  {
    title: 'Create a poll',
    text: 'Write a clear question and give people meaningful choices.',
    icon: ClipboardList,
  },
  {
    title: 'Share and invite',
    text: 'Send a link or invite the people who should take part.',
    icon: Share2,
  },
  {
    title: 'Vote and discover results',
    text: 'Collect responses and see what the group decided.',
    icon: Vote,
  },
]

const faqs = [
  [
    'Is this a live voting platform yet?',
    'You can try sample ballots and browse interface previews today. Accounts, persistent polls and real votes are planned integrations.',
  ],
  [
    'Does the demo save my vote?',
    'The demo updates the sample results in your browser. Leaving or resetting the ballot clears the selection.',
  ],
  [
    'Will I be able to run a private poll?',
    'Private polls and organization elections are planned. The intended model lets organizers control who sees the poll and who can vote.',
  ],
  [
    'Can Votely run a government election?',
    'Votely is designed for polls and organizational elections. Certified government elections are outside its scope.',
  ],
]

function Faq() {
  const [open, setOpen] = useState<number | null>(null)
  const reduced = useReducedMotion()
  return (
    <div className="faq-list">
      {faqs.map(([question, answer], i) => (
        <div className="faq-item" key={question}>
          <h3>
            <button
              type="button"
              id={'faq-button-' + i}
              aria-expanded={open === i}
              aria-controls={'faq-answer-' + i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {question}
              <ChevronDown size={19} />
            </button>
          </h3>
          <div id={'faq-answer-' + i} aria-labelledby={'faq-button-' + i}>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.22 }}
                  className="faq-answer"
                >
                  <p>{answer}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      ))}
    </div>
  )
}

export function Welcome() {
  const discoverySection = useRef<HTMLElement>(null)
  const analyticsSection = useRef<HTMLElement>(null)
  const showDiscovery = useInView(discoverySection, {
    once: true,
    margin: '400px 0px',
  })
  const showAnalytics = useInView(analyticsSection, {
    once: true,
    margin: '400px 0px',
  })
  return (
    <>
      <section className="hero wrap">
        <Reveal className="hero-copy">
          <p className="eyebrow brand-tag">
            <span />
            Every Voice Matters
          </p>
          <h1>
            Your voice.
            <br />
            Your choice.
            <br />
            <em>Your impact.</em>
          </h1>
          <p className="hero-description">
            Make decisions together with a smarter, simpler and more engaging
            voting experience.
          </p>
          <div className="action-row">
            <Link className="button" to="/polls/new">
              Create a poll
            </Link>
            <Link className="button quiet" to="/explore">
              Explore polls
            </Link>
          </div>
        </Reveal>
        <Reveal className="demo-stage" delay={0.08}>
          <span className="floating-mark" aria-hidden>
            <CircleCheck size={26} />
          </span>
          <BallotDemo poll={heroPoll} />
        </Reveal>
      </section>

      <section id="features" className="section-space section-tint">
        <div className="wrap">
          <Reveal className="section-heading">
            <p className="eyebrow">Product roadmap</p>
            <h2>From a quick question to a formal election.</h2>
            <p>
              Explore the tools planned for Votely. Interactive previews are
              available for ballots, discovery and analytics.
            </p>
          </Reveal>
          <div className="bento">
            {features.map(({ title, text, icon: Icon, art }, index) => (
              <Reveal
                className={'panel feature-tile tile-' + index}
                delay={(index % 3) * 0.055}
                key={title}
              >
                <div className="feature-icon">
                  <Icon size={21} aria-hidden />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                {art === 'bars' && (
                  <div className="feature-bars" aria-hidden>
                    {[35, 58, 45, 77, 65, 93, 82].map((value) => (
                      <i key={value} style={{ height: value + '%' }} />
                    ))}
                  </div>
                )}
                {art === 'lock' && (
                  <div className="feature-lock" aria-hidden>
                    <LockKeyhole size={35} />
                  </div>
                )}
                {art === 'trend' && (
                  <svg
                    className="feature-trend"
                    aria-hidden
                    viewBox="0 0 200 65"
                  >
                    <path
                      d="M1 52 32 50 58 34 88 40 121 17 155 24 199 3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="wrap section-space">
        <Reveal className="section-heading">
          <h2>How voting works</h2>
          <p>
            The workflow planned for Votely, from writing the question to
            sharing the outcome.
          </p>
        </Reveal>
        <ol className="steps">
          {steps.map(({ title, text, icon: Icon }, index) => (
            <li key={title}>
              <Reveal delay={index * 0.07} className="panel step">
                <div className="card-meta">
                  <span className="step-number">0{index + 1}</span>
                  <Icon size={23} aria-hidden />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="explore"
        ref={discoverySection}
        className="section-space section-tint"
      >
        <div className="wrap">
          <div className="section-heading section-split">
            <div>
              <p className="eyebrow">Sample poll library</p>
              <h2>Find a question worth asking.</h2>
              <p>Search sample polls and try a demo vote.</p>
            </div>
            <Link className="button quiet" to="/explore">
              Browse all sample polls
            </Link>
          </div>
          <Suspense fallback={<Skeleton className="chart-skeleton" />}>
            {showDiscovery ? (
              <PollDiscovery compact />
            ) : (
              <Skeleton className="chart-skeleton" />
            )}
          </Suspense>
        </div>
      </section>

      <section
        id="analytics"
        ref={analyticsSection}
        className="wrap section-space"
      >
        <Reveal className="section-heading">
          <p className="eyebrow">Analytics preview</p>
          <h2>See how the votes come in.</h2>
          <p>Review turnout and vote distribution using sample data.</p>
        </Reveal>
        <Suspense fallback={<Skeleton className="chart-skeleton" />}>
          {showAnalytics ? (
            <Analytics />
          ) : (
            <Skeleton className="chart-skeleton" />
          )}
        </Suspense>
      </section>

      <section className="section-space section-tint">
        <div className="wrap faq-layout">
          <div className="section-heading">
            <h2>Frequently asked questions</h2>
          </div>
          <Faq />
        </div>
      </section>

      <section id="about" className="wrap section-space about-layout">
        <Reveal className="section-heading">
          <h2>About Votely</h2>
          <p>
            Votely is being built for teams, schools, clubs and communities that
            want to make decisions together. The goal is to make it easy to ask
            a clear question, take part and understand the outcome.
          </p>
        </Reveal>
        <div className="about-mark" aria-hidden>
          <img
            src={import.meta.env.BASE_URL + 'votely.svg'}
            alt=""
            width={90}
            height={90}
          />
        </div>
      </section>

      <section className="wrap cta-wrap">
        <div className="final-cta">
          <div>
            <h2>What would you ask your group?</h2>
            <p>Build a ballot in the creator workspace.</p>
          </div>
          <Link className="button cta-button" to="/polls/new">
            Create a poll
          </Link>
        </div>
      </section>
      {DevConnectionStatus && (
        <div className="wrap dev-connection">
          <Suspense>
            <DevConnectionStatus />
          </Suspense>
        </div>
      )}
    </>
  )
}
