import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/primitives'
import { AccountNavigation } from './account-navigation'
import { useTheme } from '@/hooks/use-theme'

const links = [
  ['Home', '/'],
  ['Explore Polls', '/explore'],
  ['Elections', '/elections'],
  ['Features', '/#features'],
  ['How It Works', '/#how-it-works'],
  ['About', '/#about'],
]

export function Brand() {
  return (
    <Link to="/" className="brand">
      <img
        src={import.meta.env.BASE_URL + 'votely.svg'}
        alt=""
        width={36}
        height={36}
      />
      Votely<span className="brand-dot">.</span>
    </Link>
  )
}

export function ThemeButton() {
  const { theme, toggle } = useTheme()
  return (
    <Button
      className="icon-button theme-button"
      onClick={toggle}
      aria-label={
        theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
      }
    >
      {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
    </Button>
  )
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname, hash } = useLocation()
  return links.map(([label, url]) => {
    const active = pathname + hash === url
    return (
      <Link
        key={url}
        to={url}
        onClick={onNavigate}
        aria-current={
          active ? (url.includes('#') ? 'location' : 'page') : undefined
        }
      >
        {label}
      </Link>
    )
  })
}

function Header() {
  const [open, setOpen] = useState(false)
  const reduced = useReducedMotion()
  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          document.getElementById('mobile-toggle')?.focus()
        }
      }}
    >
      <div className="wrap nav-row">
        <Brand />
        <nav className="desktop-nav" aria-label="Main">
          <Navigation />
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          <AccountNavigation />
          <Button
            className="icon-button mobile-toggle"
            id="mobile-toggle"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls={open ? 'mobile-menu' : undefined}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-menu"
            className="mobile-nav wrap"
            aria-label="Mobile"
            initial={reduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
          >
            <Navigation onNavigate={() => setOpen(false)} />
            <AccountNavigation mobile onNavigate={() => setOpen(false)} />
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}

export function Shell() {
  const { pathname, hash, key } = useLocation()
  const reduced = useReducedMotion()
  const previousPath = useRef(pathname)
  useEffect(() => {
    if (previousPath.current !== pathname && !hash) {
      document.getElementById('main-content')?.focus({ preventScroll: true })
    }
    previousPath.current = pathname
  }, [pathname, hash])
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    if (hash.startsWith('#token=')) return
    let observer: MutationObserver | undefined
    function scroll() {
      const section = document.getElementById(hash.slice(1))
      if (!section) return false
      section.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' })
      observer?.disconnect()
      return true
    }
    if (!scroll()) {
      observer = new MutationObserver(scroll)
      observer.observe(
        document.getElementById('main-content') ?? document.body,
        { childList: true, subtree: true },
      )
    }
    return () => observer?.disconnect()
  }, [hash, key, reduced])

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header key={'header:' + pathname} />
      <motion.main
        id="main-content"
        tabIndex={-1}
        key={'main:' + pathname}
        initial={reduced ? false : { opacity: 0.55, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.22 }}
      >
        <Outlet />
      </motion.main>
      <footer className="site-footer">
        <div className="wrap footer-grid">
          <div>
            <Brand />
            <p>Every Voice Matters.</p>
          </div>
          <nav aria-label="Product">
            <Link to="/explore">Explore polls</Link>
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/dashboard/user">Workspace previews</Link>
          </nav>
          <nav aria-label="Information">
            <Link to="/#about">About Votely</Link>
            <Link to="/privacy">Privacy draft</Link>
            <Link to="/terms">Terms draft</Link>
          </nav>
        </div>
        <div className="wrap footer-baseline">Votely · Product preview</div>
      </footer>
    </>
  )
}
