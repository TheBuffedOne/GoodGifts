import express from 'express';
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

const app = express();
app.use(express.json());

// Zugangsdaten für die Übung. Im Betrieb gehören sie nicht in den Code.
const BENUTZER = "max.mustermann";
const PASSWORT = "test1234";

// login
app.post('/api/login', async (req, res) => {
    res.json(await authenticate(req.body?.username, req.body?.password));
});

// Mitglieder
app.get('/api/members', async (_req, res) => {
    res.json(await listMembers());
});

app.post('/api/members', async (req, res) => {
    res.status(201).json(await createMember(req.body));
});

app.patch('/api/members/:id', async (req, res) => {
    res.json(await updateMember(req.params.id, req.body));
});

app.delete('/api/members/:id', async (req, res) => {
    await deleteMember(req.params.id);
    res.status(204).end();
});

// Profil speichern
app.patch('/api/members/:id/profile', async (req, res) => {
    res.json(await updateProfile(req.params.id, req.body));
});

// Passwort ändern
app.patch('/api/members/:id/password', async (req, res) => {
    res.json(await changePassword(req.params.id, req.body));
});

// Geschenkideen
app.get('/geschenkIdee/', async (req, res) => {
    res.json(await listBirthdayPeople(req.query.userId));
});

app.post('/geschenkIdee/:personId/presents', async (req, res) => {
    res.status(201).json(await addGift(req.params.personId, req.body?.userId, req.body?.name));
});

app.delete('/geschenkIdee/:personId/presents/:giftId', async (req, res) => {
    await deleteGift(req.params.personId, req.params.giftId, req.query.userId);
    res.status(204).end();
});

app.post('/geschenkIdee/:personId/presents/:giftId/like', async (req, res) => {
    res.json(await toggleGiftLike(req.params.personId, req.params.giftId, req.body?.userId));
});

app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ServiceError) return res.status(error.status).json({ error: error.message });
    console.error(error);
    return res.status(500).json({ error: 'Interner Serverfehler' });
});

try {
    await initDb();
    app.listen(3001, () => {
        console.log('Server läuft unter http://localhost:3001');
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
