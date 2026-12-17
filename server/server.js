import express from 'express';
import cors from 'cors';
import {
    ServiceError,
    authenticate,
    listMembers,
    createMember,
    updateMember,
    deleteMember,
    updateProfile,
    changePassword,
    listBirthdayPeople,
    addGift,
    deleteGift,
    toggleGiftLike,
} from './service.js';
import { initDb, client } from './db.js';

// Konfiguration über Umgebungsvariablen, bisherige Werte als Standard
const port = process.env.PORT || 3001;
const origin = process.env.CORS_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin }));
app.use(express.json());

// Eine Ausgabe je Anfrage, um die Verteilung durch den Load Balancer zu beobachten
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

// Middleware für HTTP-Basic-Authentifizierung.
// Der Client sendet "Authorization: Basic <base64(benutzer:passwort)>".
// Die Zugangsdaten werden gegen die Mitglieder in der Datenbank geprüft.
async function anmeldungPruefen(req, res, next) {
    const header = req.get('Authorization') || '';
    if (!header.startsWith('Basic ')) {
        res.status(401).json({ error: 'Anmeldung erforderlich' });
        return;
    }
    const anmeldedaten = Buffer.from(header.slice('Basic '.length), 'base64').toString('utf8');
    const trenner = anmeldedaten.indexOf(':');
    const benutzer = trenner >= 0 ? anmeldedaten.slice(0, trenner) : '';
    const passwort = trenner >= 0 ? anmeldedaten.slice(trenner + 1) : '';
    try {
        req.benutzer = await authenticate(benutzer, passwort);
    } catch (error) {
        if (error instanceof ServiceError) {
            res.status(401).json({ error: 'Anmeldung erforderlich' });
            return;
        }
        throw error;
    }
    next();
}

// Anmelden: prüft die Zugangsdaten aus dem Header und liefert das Benutzerkonto
app.post('/api/login', anmeldungPruefen, (req, res) => {
    res.json(req.benutzer);
});

// Mitglieder
app.get('/api/members', async (_req, res) => {
    res.json(await listMembers());
});

app.post('/api/members', anmeldungPruefen, async (req, res) => {
    res.status(201).json(await createMember(req.body));
});

app.patch('/api/members/:id', anmeldungPruefen, async (req, res) => {
    res.json(await updateMember(req.params.id, req.body));
});

app.delete('/api/members/:id', anmeldungPruefen, async (req, res) => {
    await deleteMember(req.params.id);
    res.status(204).end();
});

// Profil speichern
app.patch('/api/members/:id/profile', anmeldungPruefen, async (req, res) => {
    res.json(await updateProfile(req.params.id, req.body));
});

// Passwort ändern
app.patch('/api/members/:id/password', anmeldungPruefen, async (req, res) => {
    res.json(await changePassword(req.params.id, req.body));
});

// Geschenkideen
app.get('/geschenkIdee/', async (req, res) => {
    res.json(await listBirthdayPeople(req.query.userId));
});

app.post('/geschenkIdee/:personId/presents', anmeldungPruefen, async (req, res) => {
    res.status(201).json(await addGift(req.params.personId, req.benutzer.id, req.body?.name));
});

app.delete('/geschenkIdee/:personId/presents/:giftId', anmeldungPruefen, async (req, res) => {
    await deleteGift(req.params.personId, req.params.giftId, req.benutzer.id);
    res.status(204).end();
});

app.post('/geschenkIdee/:personId/presents/:giftId/like', anmeldungPruefen, async (req, res) => {
    res.json(await toggleGiftLike(req.params.personId, req.params.giftId, req.benutzer.id));
});

app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ServiceError) return res.status(error.status).json({ error: error.message });
    console.error(error);
    return res.status(500).json({ error: 'Interner Serverfehler' });
});

try {
    await initDb();
    app.listen(port, () => {
        console.log(`Server läuft auf Port ${port}`);
    });
} catch (error) {
    console.error('MongoDB-Verbindung fehlgeschlagen:', error.message);
    await client.close();
    process.exit(1);
}

process.on('SIGINT', async () => {
    await client.close();
    process.exit(0);
});
