// Hilfsfunktionen für die HTTP-Basic-Anmeldung und das Zugangs-Cookie

const COOKIE_NAME = 'zugang'
const GUELTIGKEIT_SEKUNDEN = 3600

// Baut den Authorization-Header. TextEncoder sorgt dafür, dass auch Umlaute
// (z. B. "Jürgen") korrekt kodiert werden – btoa allein kann nur Latin-1.
export function erstelleZugang(benutzer, passwort) {
  const bytes = new TextEncoder().encode(`${benutzer}:${passwort}`)
  return 'Basic ' + btoa(String.fromCharCode(...bytes))
}

export function leseZugang() {
  const eintrag = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE_NAME}=`))
  return eintrag ? decodeURIComponent(eintrag.slice(COOKIE_NAME.length + 1)) : null
}

export function speichereZugang(zugang) {
  const cookie = `${COOKIE_NAME}=${encodeURIComponent(zugang)}; max-age=${GUELTIGKEIT_SEKUNDEN}`
  document.cookie = `${cookie}; path=/; SameSite=Strict`
}

export function loescheZugang() {
  document.cookie = `${COOKIE_NAME}=; max-age=0; path=/`
}

// Header für Anfragen an abgesicherte Endpunkte
export function authHeaders(zugang, json = true) {
  return json
    ? { 'Content-Type': 'application/json', Authorization: zugang }
    : { Authorization: zugang }
}

// Liest den Benutzernamen aus einem gespeicherten Zugang (z. B. nach einer Passwortänderung)
export function benutzerAusZugang(zugang) {
  if (!zugang?.startsWith('Basic ')) return ''
  const bytes = Uint8Array.from(atob(zugang.slice('Basic '.length)), (c) => c.charCodeAt(0))
  const text = new TextDecoder().decode(bytes)
  return text.slice(0, text.indexOf(':'))
}
