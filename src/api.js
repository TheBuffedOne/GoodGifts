// Basisadresse der Web API. Im Entwicklungsmodus leer, dann leitet der
// Vite-Proxy die Anfragen weiter. Für den Docker-Build wird VITE_API_URL
// gesetzt (z. B. http://localhost:3001).
export const API_URL = import.meta.env.VITE_API_URL || ''
