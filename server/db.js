import { MongoClient } from 'mongodb';
import { people } from '../src/FixData/people.js';

const url = process.env.MONGODB_URL || 'mongodb://localhost:27017';
const dbName = process.env.MONGODB_DB || 'good-gifts';

export const client = new MongoClient(url);
export const db = client.db(dbName);

export const members = db.collection('members');
export const gifts = db.collection('gifts');
export const counters = db.collection('counters');

// Case-insensitive Vergleich für Benutzernamen / Namen
export const CI = { locale: 'de', strength: 2 };

const memberSchema = {
    bsonType: 'object',
    required: ['id', 'name', 'username', 'password'],
    properties: {
        id: { bsonType: ['int', 'long', 'double'] },
        name: { bsonType: 'string', minLength: 1 },
        username: { bsonType: 'string', minLength: 1 },
        email: { bsonType: 'string' },
        password: { bsonType: 'string', minLength: 1 },
        birthday: { bsonType: 'string' },
        avatar: { bsonType: ['int', 'long', 'double'] },
        profileAvatar: { bsonType: 'string' },
        noGos: { bsonType: 'array' },
        notes: { bsonType: 'string' },
        isAdmin: { bsonType: 'bool' },
    },
};

const giftSchema = {
    bsonType: 'object',
    required: ['id', 'personId', 'gift', 'likedBy'],
    properties: {
        id: { bsonType: ['int', 'long', 'double'] },
        personId: { bsonType: ['int', 'long', 'double'] },
        gift: { bsonType: 'string', minLength: 1, maxLength: 80 },
        likedBy: { bsonType: 'array', items: { bsonType: ['int', 'long', 'double'] } },
        addedBy: { bsonType: ['int', 'long', 'double', 'null'] },
        createdAt: { bsonType: 'date' },
    },
};

async function ensureCollection(name, schema) {
    const exists = await db.listCollections({ name }, { nameOnly: true }).hasNext();
    if (!exists) {
        try {
            await db.createCollection(name, { validator: { $jsonSchema: schema }, validationLevel: 'moderate' });
            return;
        } catch (error) {
            // Mehrere API-Instanzen starten gleichzeitig: eine andere war schneller (NamespaceExists)
            if (error.code !== 48) throw error;
        }
    }
    await db.command({ collMod: name, validator: { $jsonSchema: schema }, validationLevel: 'moderate' });
}

export async function nextId(name) {
    const result = await counters.findOneAndUpdate(
        { _id: name },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
    );
    return result.seq;
}

export function toUsername(name) {
    return name.toLowerCase().normalize('NFD')
        .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9. ]/g, '').trim().replace(/\s+/g, '.');
}

async function seed() {
    if (await members.estimatedDocumentCount() > 0) return;

    const memberDocs = people.map((person) => {
        const doc = { ...person, username: person.username ?? toUsername(person.name), email: person.email ?? '' };
        delete doc.presents;
        return doc;
    });
    try {
        await members.insertMany(memberDocs);
    } catch (error) {
        // Eine andere API-Instanz hat die Startdaten bereits angelegt (Duplicate Key)
        if (error.code === 11000) return;
        throw error;
    }

    let giftId = 0;
    const giftDocs = people.flatMap((person) => (person.presents ?? []).map((present) => ({
        id: ++giftId,
        personId: person.id,
        gift: present.gift,
        likedBy: [],
        addedBy: null,
        createdAt: new Date(),
    })));
    if (giftDocs.length) await gifts.insertMany(giftDocs);

    await counters.bulkWrite([
        { updateOne: { filter: { _id: 'members' }, update: { $set: { seq: Math.max(0, ...people.map((p) => p.id)) } }, upsert: true } },
        { updateOne: { filter: { _id: 'gifts' }, update: { $set: { seq: giftId } }, upsert: true } },
    ]);
    console.log(`MongoDB: ${memberDocs.length} Mitglieder und ${giftDocs.length} Geschenke angelegt.`);
}

export async function initDb() {
    await client.connect();

    await ensureCollection('members', memberSchema);
    await ensureCollection('gifts', giftSchema);

    await members.createIndexes([
        { key: { id: 1 }, name: 'id_unique', unique: true },
        { key: { username: 1 }, name: 'username_unique', unique: true, collation: CI },
        { key: { name: 1 }, name: 'name_ci', collation: CI },
    ]);
    await gifts.createIndexes([
        { key: { id: 1 }, name: 'id_unique', unique: true },
        { key: { personId: 1 }, name: 'personId' },
    ]);

    await seed();
    console.log(`MongoDB verbunden: ${url}/${dbName}`);
}
