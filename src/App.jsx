import { API_URL } from './api.js'
import { useEffect, useState } from 'react'
import './App.css'
import BirthdayBoard from './BirthdayBoard/BirthdayBoard.jsx'
import MySettings from './MySettings/MySettings.jsx'
import MemberSettings from './MemberSettings/MemberSettings.jsx'
import { erstelleZugang, leseZugang, loescheZugang, speichereZugang } from './zugang.js'

const navigationItems = [
  { id: 'birthday', label: 'Birthday board', icon: 'cake.svg' },
  { id: 'my-settings', label: 'My settings', icon: 'settings.svg' },
  { id: 'member-settings', label: 'Member settings', icon: 'users.svg',
    visibleFor: (user) => user?.isAdmin  === true }
]

function App() {
  const [activeView, setActiveView] = useState('login')
  const [account, setAccount] = useState(null)
  // Basic-Auth-Header; Anfangswert aus dem Cookie, damit nach dem Neuladen keine erneute Anmeldung nötig ist
  const [zugang, setZugang] = useState(leseZugang)
  const accountName = account?.name ?? 'Unknown'
  const [loginNameError, setLoginNameError] = useState('')
  const [loginPasswordError, setLoginPasswordError] = useState('')
  const isAuthenticated = accountName !== 'Unknown'

  const isItemVisible = (item) => !item.visibleFor || item.visibleFor(account)
  const visibleItems = navigationItems.filter(isItemVisible)
  const canOpenView = (viewId) => {
    const item = navigationItems.find((entry) => entry.id === viewId)
    return !item || isItemVisible(item)
  }

  const uebernehmeZugang = (neuerZugang) => {
    speichereZugang(neuerZugang)
    setZugang(neuerZugang)
  }

  // Gespeicherten Zugang beim Start prüfen und das Benutzerkonto laden
  useEffect(() => {
    if (!zugang || account) return
    let abgebrochen = false
    fetch(API_URL + '/api/login', { method: 'POST', headers: { Authorization: zugang } })
      .then(async (response) => {
        if (abgebrochen) return
        if (!response.ok) {
          loescheZugang()
          setZugang(null)
          return
        }
        setAccount(await response.json())
        setActiveView('birthday')
      })
      .catch(() => {})
    return () => { abgebrochen = true }
  }, [zugang, account])

  const handleLogin = async (event) => {
    event.preventDefault()
    const username = new FormData(event.currentTarget).get('username')
    const password = new FormData(event.currentTarget).get('password')
    const name = typeof username === 'string' ? username.trim() : ''
    if (!name || typeof password !== 'string') {
      return
    }
    if (name.includes(':')) {
      setLoginNameError('Der Benutzername darf keinen Doppelpunkt enthalten.')
      return
    }
    const neuerZugang = erstelleZugang(name, password)
    try {
      const response = await fetch(API_URL + '/api/login', {
        method: 'POST',
        headers: { Authorization: neuerZugang },
      })
      if (!response.ok) {
        setLoginNameError('')
        setLoginPasswordError('Benutzername oder Passwort ist falsch.')
        return
      }
      const result = await response.json()
      setLoginNameError('')
      setLoginPasswordError('')
      uebernehmeZugang(neuerZugang)
      setAccount(result)
      setActiveView('birthday')
    } catch {
      setLoginPasswordError('Der Server ist nicht erreichbar. Bitte starte das Backend.')
    }
  }

  const handleLogout = () => {
    loescheZugang()
    setZugang(null)
    setAccount(null)
    setActiveView('login')
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <h2 className="sidebar-title">
          <img
            className="sidebar-title-icon"
            src="https://cdn.jsdelivr.net/npm/lucide-static@0.460.0/icons/gift.svg"
            alt=""
          />
          GoodGift
        </h2>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {visibleItems.map((item) => (
            <button
              className={`sidebar-button${activeView === item.id ? ' is-selected' : ''}`}
              type="button"
              key={item.id}
              aria-current={activeView === item.id ? 'page' : undefined}
              onClick={() => setActiveView(isAuthenticated ? item.id : 'login')}
            >
              <img
                className="sidebar-button-icon"
                src={`https://cdn.jsdelivr.net/npm/lucide-static@0.460.0/icons/${item.icon}`}
                alt=""
              />
              {item.label}
            </button>
          ))}
        </nav>

        <section className="sidebar-account" aria-label="My account">
          <button
            className="sidebar-account-button"
            type="button"
            aria-label={`Account: ${accountName}`}
            onClick={() => setActiveView(isAuthenticated ? 'my-settings' : 'login')}
          >
            <img
              className={`sidebar-account-avatar${isAuthenticated ? ' is-photo' : ''}`}
              src={isAuthenticated && account
                ? `https://i.pravatar.cc/80?img=${account.avatar}`
                : 'https://cdn.jsdelivr.net/npm/lucide-static@0.460.0/icons/user-round.svg'}
              alt=""
            />
            <span className="sidebar-account-name">{accountName}</span>
          </button>
          <button
            className="sidebar-account-auth"
            type="button"
            onClick={isAuthenticated ? handleLogout : () => setActiveView('login')}
          >
            {isAuthenticated ? 'Abmelden' : 'Anmelden'}
          </button>
        </section>
      </aside>

      <main className="main-screen">
        {activeView === 'birthday' ? (
          <BirthdayBoard account={account} zugang={zugang} />
        ) : activeView === 'my-settings' ? (
          <MySettings account={account} zugang={zugang} onZugangChange={uebernehmeZugang} />
        ) : activeView === 'member-settings' && canOpenView('member-settings') ? (
            <MemberSettings accountName={accountName} zugang={zugang} onOpenMySettings={() => setActiveView('my-settings')} />
        ) : activeView === 'login' ? (
          <form className="login-window" onSubmit={handleLogin}>
            <h1>User Login</h1>
            <label htmlFor="login-username">Username</label>
            <input id="login-username" name="username" type="text" autoComplete="username" required />
            {loginNameError && <p className="login-error" role="alert">{loginNameError}</p>}
            <label htmlFor="login-password">Password</label>
            <input id="login-password" name="password" type="password" autoComplete="password" required />
            {loginPasswordError && <p className="login-error" role="alert">{loginPasswordError}</p>}
            <button className="login-submit" type="submit">Login</button>
          </form>
        ) : (
          <section className="placeholder-view">
            <h1>{navigationItems.find((item) => item.id === activeView)?.label}</h1>
            <p>This section is not available yet.</p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
