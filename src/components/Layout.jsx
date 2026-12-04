// The frame around every page: header with navigation, a bottom tab bar
// on phones, and a footer with the "Reset demo data" button.

import { useEffect, useRef, useState } from 'react'
import { getTheme, saveTheme } from '../lib/theme.js'
import { PROFILES, profileKey, findProfile } from '../lib/profile.js'
import { PROHIBITED } from '../data/constants.js'
import { SunIcon, MoonIcon, ParcelIcon, CarIcon, RankIcon, RouteIcon, ShieldIcon, BarsIcon, HistoryIcon, ArrowRightIcon, ChevronDownIcon } from './Icons.jsx'
import { withViewTransition, useHideOnScroll, prefersReducedMotion } from '../lib/motion.js'
import { useInstall } from '../lib/install.js'

// "for" says who sees the page in the menu: a sender, a carrier, both, or the
// team (Admin and Dashboard, set apart after a divider). Every page still opens
// from a link whoever you are; the menu just shows what your role needs.
const NAV_ITEMS = [
  { page: 'sender', label: 'Send', for: 'sender', Icon: ParcelIcon },
  { page: 'carrier', label: 'Carry', for: 'carrier', Icon: CarIcon },
  { page: 'matches', label: 'Matches', for: 'sender', Icon: RankIcon },
  { page: 'delivery', label: 'Delivery', for: 'both', Icon: RouteIcon },
  { page: 'history', label: 'History', for: 'both', Icon: HistoryIcon },
  { page: 'admin', label: 'Admin', for: 'team', Icon: ShieldIcon },
  { page: 'dashboard', label: 'Dashboard', for: 'team', Icon: BarsIcon },
]

// The menu for one role: its own pages first, then the team pages.
// Admin is shown to admins only. A page still opens from a link, but a
// sender or carrier is not offered a page they cannot use.
function menuFor(role, isAdmin) {
  return {
    own: NAV_ITEMS.filter((item) => item.for === role || item.for === 'both'),
    team: NAV_ITEMS.filter((item) => item.for === 'team' && (item.page !== 'admin' || isAdmin)),
  }
}

// The RaastaShare logo: two stops joined by a road.
function Logo() {
  return (
    <a href="#/home" className="flex min-h-11 min-w-0 items-center gap-2 font-display text-xl font-bold text-white active:opacity-80 sm:text-2xl">
      <svg width="36" height="20" viewBox="0 0 36 20" aria-hidden="true" className="shrink-0">
        <path d="M6 10h24" stroke="white" strokeWidth="3" strokeDasharray="4 3" />
        <circle cx="6" cy="10" r="5" fill="white" />
        <circle cx="30" cy="10" r="5" fill="white" />
      </svg>
      RaastaShare
    </a>
  )
}

// Idea 22: a small red dot on the Delivery tab when one of your deliveries
// is waiting on you (red is the "needs attention" colour; a dot really is
// round). Screen readers hear "needs you" after the tab's name instead.
function WaitingDot({ className }) {
  return (
    <>
      <span aria-hidden="true" className={`absolute size-2.5 rounded-full bg-hold ring-2 ${className}`} data-testid="delivery-dot" />
      <span className="sr-only"> (needs you)</span>
    </>
  )
}

// Idea 15: a footer tile. Surface colour, thin ink border, square corners.
function FooterTile({ href, title, text, testId }) {
  return (
    <a href={href} data-testid={testId}
      className="group block rounded-surface border-[1.5px] border-ink bg-surface p-4 no-underline hover:bg-sunk active:bg-sunk">
      <span className="flex items-center justify-between gap-2 font-display text-xl font-bold text-ink">
        {title} <ArrowRightIcon size={20} />
      </span>
      <span className="mt-1 block text-sm text-muted">{text}</span>
    </a>
  )
}

// The light / dark switch. It shows the icon of the theme you would switch TO.
function ThemeSwitch() {
  const [theme, setTheme] = useState(getTheme)
  const next = theme === 'dark' ? 'light' : 'dark'

  // The colours cross-fade instead of flipping in one frame (an abrupt jump
  // from light to dark is hard on the eyes). Reduced motion: instant.
  function handleClick() {
    withViewTransition(() => {
      saveTheme(next)
      setTheme(next)
    }, 'theme')
  }

  return (
    <button type="button" onClick={handleClick} data-testid="theme-switch"
      aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-white hover:bg-brand-dark active:bg-brand-dark">
      {next === 'dark' ? <MoonIcon size={22} /> : <SunIcon size={22} />}
    </button>
  )
}

// Shared backend (real accounts): who is signed in, and a way to sign out.
function AccountBar({ profile, onSignOut }) {
  if (!profile) return null
  return (
    <aside aria-label="Your account" className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 safe-x py-2">
        <p className="min-w-0" data-testid="account-name">
          Signed in as <strong className="text-brand-ink">{profile.name}</strong> ({profile.role}{profile.isAdmin ? ', admin' : ''})
        </p>
        <button type="button" onClick={onSignOut} data-testid="sign-out"
          className="min-h-11 font-bold text-brand-ink underline underline-offset-2">
          Sign out
        </button>
        <span className="ml-auto hidden font-display text-xl font-bold text-brand-ink sm:inline" data-testid="role-view">
          {profile.role === 'carrier' ? 'Carrier view' : 'Sender view'}
        </span>
      </div>
    </aside>
  )
}

// The simulated sign-in: pick which fictional person you are.
function ProfileBar({ profile, setProfile }) {
  return (
    <aside aria-label="Demo profile" className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 safe-x py-1 sm:py-2">
        {/* The picker is never wider than the screen (max-w-full): with very
            large text the longest name would otherwise push the page sideways. */}
        <label htmlFor="profilePicker" className="stamp text-sm max-sm:sr-only">Signed in as</label>
        <select id="profilePicker" data-testid="profile-picker" value={profileKey(profile)}
          onChange={(e) => setProfile(findProfile(e.target.value))}
          className="min-h-11 min-w-0 max-w-full max-sm:w-full rounded-control border border-muted/60 bg-surface px-2 py-1 font-bold text-brand-ink">
          <optgroup label="Senders">
            {PROFILES.filter((p) => p.role === 'sender').map((p) => (
              <option key={profileKey(p)} value={profileKey(p)}>{p.name} (sender)</option>
            ))}
          </optgroup>
          <optgroup label="Carriers">
            {PROFILES.filter((p) => p.role === 'carrier').map((p) => (
              <option key={profileKey(p)} value={profileKey(p)}>{p.name} (carrier)</option>
            ))}
          </optgroup>
        </select>
        <span className="hidden text-sm text-muted sm:inline">Demo profile. No password, no real account.</span>
        {/* Which side of the service you are looking at, so an audience can follow along */}
        {/* Phones: hidden, as the picker already says "(sender)" or "(carrier)";
            the bar then fits on one line */}
        <span className="ml-auto hidden font-display text-xl font-bold text-brand-ink sm:inline" data-testid="role-view">
          {profile.role === 'carrier' ? 'Carrier view' : 'Sender view'}
        </span>
      </div>
    </aside>
  )
}

// The browser tab's title for each page, so the tab (and a screen reader)
// says where you are.
const TITLES = { home: 'RaastaShare', about: 'About this demo · RaastaShare' }
function titleFor(page) {
  const item = NAV_ITEMS.find((i) => i.page === page)
  return TITLES[page] ?? (item ? `${item.label} · RaastaShare` : 'RaastaShare')
}

// Move keyboard and screen-reader focus to the page's heading. Screen
// readers then read the new page's name, as they would after a full page load.
function focusHeading() {
  const heading = document.querySelector('main h1')
  if (!heading) return
  heading.setAttribute('tabindex', '-1')
  heading.focus({ preventScroll: true })
}

export default function Layout({ currentPage, signedOut, signedOutGate, onReset, profile, setProfile, onSignOut, saveFailed, serverProblem, deliveryWaiting, children }) {
  // After a page change (not on the first load): new title, focus on its heading.
  const firstPage = useRef(true)
  useEffect(() => {
    // The Sign in screen names its own tab ("Sign in" or "Create your account"),
    // so the tab title always matches what is on screen.
    if (!signedOutGate) document.title = titleFor(currentPage)
    if (firstPage.current) { firstPage.current = false; return }
    focusHeading()
  }, [currentPage, signedOutGate])

  // Name of the page we are on (shown in the phone header, where there is no top menu).
  // Signed out and asked to sign in: no app tabs and no page badge, only the
  // logo (Home), About and the theme switch.
  const current = signedOut ? undefined : NAV_ITEMS.find((item) => item.page === currentPage)
  // Signed out (shared backend): the sender pages are shown, and ask to sign in.
  const menu = menuFor(profile?.role ?? 'sender', Boolean(profile?.isAdmin))
  // Phones: the header slides away while scrolling down (see .site-header).
  const [headerHidden, headerInstant] = useHideOnScroll()
  // The browser offers to install the app (Android, desktop Chrome or Edge).
  const install = useInstall()
  // Phone tab bar: at most five tabs, so every label fits whole in a 44px+
  // target. Six (a sender who is also admin) would clip "Dashboard", so the
  // Admin tab moves to a footer tile instead.
  const phoneItems = signedOut ? [] : [...menu.own, ...menu.team]
  const phoneTabs = phoneItems.length > 5 ? phoneItems.filter((item) => item.page !== 'admin') : phoneItems
  const adminInFooter = phoneItems.length > 5

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Keyboard users: skip the header and menu. Hidden until it has focus.
          A button, not a "#main" link, because the address hash is the page. */}
      <button type="button" onClick={focusHeading}
        className="skip-link btn btn-primary">
        Skip to content
      </button>
      {/* Header (on phones it stays at the top and hides while scrolling down) */}
      <header className="site-header bg-brand" data-hidden={headerHidden} data-instant={headerInstant}>
        {/* flex-wrap: if the menu does not fit beside the logo (very large text
            on a tablet), it moves onto its own line instead of pushing the
            page sideways. At normal sizes everything fits on one line. */}
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-2 safe-x py-3 sm:gap-x-4">
          <Logo />
          {/* Phones: show which page you are on. Under 360px wide there is no
              room beside the logo, so it is left out (the tab bar below marks
              the current page too) and the header stays on one line. */}
          <div className="flex shrink-0 items-center gap-1 md:order-last">
            {current && (
              <span className="rounded-control bg-surface px-3 py-1 text-sm font-bold text-brand-ink max-[22.5rem]:hidden md:hidden">
                {current.label}
              </span>
            )}
            {signedOut && (
              <>
                <a href="#/about" aria-current={currentPage === 'about' ? 'page' : undefined}
                  className={`flex min-h-11 items-center rounded-control px-3 stamp hover:bg-brand-dark hover:text-white ${currentPage === 'about' ? 'bg-surface text-brand-ink hover:text-white' : 'text-on-brand-soft'}`}>
                  About
                </a>
                {!signedOutGate && (
                  <a href="#/signin" data-testid="header-sign-in"
                    className="flex min-h-11 items-center rounded-control px-3 stamp text-on-brand-soft hover:bg-brand-dark hover:text-white">
                    Sign in
                  </a>
                )}
              </>
            )}
            <ThemeSwitch />
          </div>
          {/* Desktop navigation (hidden on phones). The current page is a white tab
              with a short red bar under its name; the others are plain text. */}
          {!signedOut && <nav aria-label="Main" className="hidden flex-wrap items-center gap-1 md:ml-auto md:flex">
            {[...menu.own, ...menu.team].map((item, index) => (
              <a
                key={item.page}
                href={`#/${item.page}`}
                aria-current={currentPage === item.page ? 'page' : undefined}
                className={`relative flex min-h-11 items-center rounded-control px-3 stamp ${
                  index === menu.own.length ? 'ml-3 before:absolute before:-left-2 before:h-6 before:w-px before:bg-white/35' : ''} ${
                  currentPage === item.page
                    ? 'bg-surface text-brand-ink'
                    : 'text-on-brand-soft hover:bg-brand-dark hover:text-white'
                }`}
              >
                {item.label}
                {item.page === 'delivery' && deliveryWaiting && <WaitingDot className="right-1 top-1.5 ring-brand" />}
                {currentPage === item.page && (
                  <span aria-hidden="true" className="absolute inset-x-3 bottom-1.5 h-1 rounded-full bg-hold" />
                )}
              </a>
            ))}
          </nav>}
        </div>
      </header>

      {setProfile
        ? <ProfileBar profile={profile} setProfile={setProfile} />
        : <AccountBar profile={profile} onSignOut={onSignOut} />}

      {/* Shared backend: loading or saving went wrong */}
      {serverProblem && (
        <p role="alert" data-testid="server-problem" className="border-b border-fail bg-fail-tint">
          <span className="mx-auto block max-w-5xl safe-x py-2 font-bold text-fail">{serverProblem}</span>
        </p>
      )}

      {/* The browser would not save: say so, instead of losing changes silently */}
      {saveFailed && (
        <p role="status" data-testid="save-failed" className="border-b border-hold bg-hold-tint">
          <span className="mx-auto block max-w-5xl safe-x py-2 font-bold">
            This browser is not letting RaastaShare save. You can keep using the demo, but your
            changes will be lost when you reload or close this page.
          </span>
        </p>
      )}

      {/* Page content. Extra bottom padding on phones leaves room for the tab bar. */}
      <main className="mx-auto w-full max-w-5xl flex-1 safe-x py-6 sm:py-8">{children}</main>

      {/* Footer (idea 15): the name, four tiles, "Back to top", the demo note,
          then the name again in huge letters cut off by the bottom edge (idea 20).
          On phones the cut sits on top of the tab bar. */}
      <footer className="overflow-hidden border-t border-line">
        <div className="mx-auto max-w-5xl safe-x pt-10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="font-display text-3xl font-bold text-ink sm:text-4xl">RaastaShare</p>
            <button type="button" data-testid="back-to-top" className="btn btn-secondary text-base"
              onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}>
              Back to top <ArrowRightIcon size={18} className="-rotate-90" />
            </button>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* What-you-can-send, always visible. Every route is within
                Pakistan, so it speaks to what is allowed rather than customs.
                It opens to the same list senders tick on the Send page. */}
            <details className="rule-details group rounded-surface border-[1.5px] border-ink bg-surface p-4" data-testid="customs-note">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-2 font-display text-xl font-bold text-ink">
                  What can&rsquo;t go <ChevronDownIcon size={20} className="shrink-0 transition-transform duration-(--dur-base) ease-[var(--ease-out)] group-open:rotate-180 motion-reduce:transition-none" />
                </span>
                <span className="mt-1 block text-sm text-muted">Check what you&rsquo;re allowed to send.</span>
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {PROHIBITED.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </details>
            <FooterTile href="#/about" testId="about-link" title="About this demo" text="Who made it, and what is real and what is simulated." />
            <FooterTile href="#/sender" title="Post a parcel" text={signedOut ? 'Sign in to find a traveller already going your way.' : 'Find a traveller already going your way.'} />
            <FooterTile href="#/carrier" title="Post a journey" text={signedOut ? 'Sign in to earn from the space you have spare.' : 'Earn from the space you have spare.'} />
            {adminInFooter && <FooterTile href="#/admin" testId="admin-link" title="Admin" text="Review parcels and accounts." />}
          </div>
          <div className="mt-6 flex flex-col gap-3 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              {onReset
                ? 'Student prototype. All people and trips are fictional; codes and payments are simulated.'
                : 'Student prototype. Accounts are real; trips, codes and payments are simulated, so posting a trip commits you to nothing.'}
            </p>
            <div className="flex shrink-0 flex-wrap gap-3 self-start sm:self-auto">
              {install && (
                <button type="button" onClick={install} data-testid="install-app"
                  className="btn btn-secondary text-base">
                  Install the app
                </button>
              )}
              {/* Shared data is never wiped from one person's browser */}
              {onReset && (
                <button type="button" onClick={onReset} data-testid="reset-demo"
                  className="btn btn-secondary text-base">
                  Reset demo data
                </button>
              )}
            </div>
          </div>
        </div>
        {/* Idea 20: the name, huge, cut off by the bottom edge. A picture of
            the name (the real one is above), so screen readers skip it. */}
        <div aria-hidden="true" className={`footer-wordmark mx-auto max-w-5xl safe-x ${signedOut ? '' : 'mb-[calc(3.5625rem+env(safe-area-inset-bottom))] md:mb-0'}`}>
          <p className="whitespace-nowrap font-display font-bold leading-none tracking-[-0.04em] text-ink select-none">RaastaShare</p>
        </div>
      </footer>

      {/* Phone navigation: a tab bar fixed to the bottom of the screen. The
          padding keeps the tabs above an iPhone's home bar. */}
      {!signedOut && <nav aria-label="Main" className="tabbar fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface [overflow-x:clip] md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>
        {phoneTabs.map((item, index) => (
          <a
            key={item.page}
            href={`#/${item.page}`}
            aria-current={currentPage === item.page ? 'page' : undefined}
            className={`flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 border-t-4 px-1 pb-1 stamp text-xs active:bg-brand-tint max-[22.5rem]:px-0 max-[22.5rem]:text-[0.6875rem] max-[22.5rem]:tracking-[-0.01em] ${
              index === menu.own.length && menu.team.length ? 'shadow-[inset_1px_0_0_var(--color-line)]' : ''} ${
              currentPage === item.page ? 'border-brand-ink text-brand-ink' : 'border-transparent text-muted'
            }`}
          >
            {/* Icon and label together: quicker to find than a word alone */}
            <span className="relative">
              <item.Icon size={22} />
              {item.page === 'delivery' && deliveryWaiting && <WaitingDot className="-right-1.5 -top-0.5 ring-surface" />}
            </span>
            {item.label}
          </a>
        ))}
      </nav>}
    </div>
  )
}
