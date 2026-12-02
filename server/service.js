import { members, gifts, nextId, toUsername, CI } from './db.js';

export class ServiceError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const hidden = { projection: { _id: 0 } };

export async function findUser(id) {
    const numericId = Number(id);
    if (!Number.isFinite(numericId)) return null;
    return members.findOne({ id: numericId }, hidden);
}

export function publicUser(user) {
    const safeUser = { ...user };
    delete safeUser._id;
    delete safeUser.password;
    safeUser.username ??= toUsername(user.name);
    return safeUser;
}

function toClientGift(gift, userId, isAdmin) {
    return {
        id: gift.id,
        name: gift.gift,
        likes: gift.likedBy.length,
        liked: gift.likedBy.includes(userId),
        canDelete: gift.addedBy === userId || Boolean(isAdmin),
    };
}

async function usernameTaken(username, exceptId) {
    const filter = { username: username.trim() };
    if (exceptId !== undefined) filter.id = { $ne: exceptId };
    return Boolean(await members.findOne(filter, { collation: CI, projection: { _id: 1 } }));
}

export async function authenticate(username, password) {
    const value = String(username ?? '').trim();
    if (!value || typeof password !== 'string') throw new ServiceError(401, 'Name oder Passwort ist falsch.');
    const user = await members.findOne(
        { $or: [{ name: value }, { username: value }], password },
        { collation: CI },
    );
    if (!user) throw new ServiceError(401, 'Name oder Passwort ist falsch.');
    return publicUser(user);
}

export async function listMembers() {
    const all = await members.find({}, hidden).sort({ id: 1 }).toArray();
    return all.map(publicUser);
}

export async function createMember({ name, username, email, password } = {}) {
    if (![name, username, email, password].every((value) => typeof value === 'string' && value.trim())) {
        throw new ServiceError(400, 'Alle Felder sind erforderlich.');
    }
    if (await usernameTaken(username)) {
        throw new ServiceError(409, 'Dieser Benutzername wird bereits verwendet.');
    }
    if (await members.findOne({ name: name.trim() }, { collation: CI, projection: { _id: 1 } })) {
        throw new ServiceError(409, 'Dieser Name wird bereits verwendet.');
    }
    const user = {
        id: await nextId('members'),
        name: name.trim(), username: username.trim(), email: email.trim(),
        birthday: '', avatar: 47, password: password.trim(),
    };
    try {
        await members.insertOne(user);
    } catch (error) {
        if (error.code === 11000) throw new ServiceError(409, 'Dieser Benutzername wird bereits verwendet.');
        throw error;
    }
    return publicUser(user);
}

export async function updateMember(id, { name, username, birthday } = {}) {
    const user = await findUser(id);
    if (!user) throw new ServiceError(404, 'Mitglied nicht gefunden.');
    if (typeof username === 'string' && username.trim() && await usernameTaken(username, user.id)) {
        throw new ServiceError(409, 'Dieser Benutzername wird bereits verwendet.');
    }
    const $set = {};
    if (typeof name === 'string' && name.trim()) $set.name = name.trim();
    if (typeof username === 'string' && username.trim()) $set.username = username.trim();
    if (typeof birthday === 'string') $set.birthday = birthday.trim();
    if (!Object.keys($set).length) return publicUser(user);
    const updated = await members.findOneAndUpdate({ id: user.id }, { $set }, { returnDocument: 'after', ...hidden });
    return publicUser(updated);
}

export async function deleteMember(id) {
    const user = await findUser(id);
    if (!user) throw new ServiceError(404, 'Mitglied nicht gefunden.');
    if (user.isAdmin) throw new ServiceError(400, 'Der Admin kann nicht entfernt werden.');
    await members.deleteOne({ id: user.id });
    // Geschenkideen für dieses Mitglied entfernen und seine Likes zurücknehmen
    await gifts.deleteMany({ personId: user.id });
    await gifts.updateMany({ likedBy: user.id }, { $pull: { likedBy: user.id } });
}

export async function updateProfile(id, { displayName, birthday, avatar, noGos, notes } = {}) {
    const user = await findUser(id);
    if (!user) throw new ServiceError(404, 'Mitglied nicht gefunden.');
    const $set = {};
    if (typeof displayName === 'string' && displayName.trim()) $set.name = displayName.trim();
    if (typeof birthday === 'string') $set.birthday = birthday.trim();
    if (typeof avatar === 'string') $set.profileAvatar = avatar;
    if (Array.isArray(noGos)) $set.noGos = noGos;
    if (typeof notes === 'string') $set.notes = notes;
    if (!Object.keys($set).length) return publicUser(user);
    const updated = await members.findOneAndUpdate({ id: user.id }, { $set }, { returnDocument: 'after', ...hidden });
    return publicUser(updated);
}

export async function changePassword(id, { currentPassword, newPassword } = {}) {
    const user = await findUser(id);
    if (!user) throw new ServiceError(404, 'Mitglied nicht gefunden.');
    if (user.password !== currentPassword) throw new ServiceError(400, 'Das aktuelle Passwort ist falsch.');
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
        throw new ServiceError(400, 'Das neue Passwort muss mindestens 8 Zeichen lang sein.');
    }
    await members.updateOne({ id: user.id }, { $set: { password: newPassword } });
    return { ok: true };
}

export async function listBirthdayPeople(userId) {
    const currentId = Number(userId);
    const [allMembers, allGifts, currentUser] = await Promise.all([
        members.find({}, hidden).sort({ id: 1 }).toArray(),
        gifts.find({}, hidden).sort({ id: 1 }).toArray(),
        findUser(currentId),
    ]);
    const giftsByPerson = new Map();
    for (const gift of allGifts) {
        if (!giftsByPerson.has(gift.personId)) giftsByPerson.set(gift.personId, []);
        giftsByPerson.get(gift.personId).push(toClientGift(gift, currentId, currentUser?.isAdmin));
    }
    return allMembers.map((person) => ({
        ...publicUser(person),
        presents: giftsByPerson.get(person.id) ?? [],
    }));
}

export async function addGift(personId, userId, name) {
    const user = await findUser(userId);
    if (!user) throw new ServiceError(401, 'Unbekannter User');
    const giftName = String(name ?? '').trim();
    if (!giftName) throw new ServiceError(400, 'Name fehlt');
    if (giftName.length > 80) throw new ServiceError(400, 'Name zu lang (max. 80 Zeichen)');
    const person = await findUser(personId);
    if (!person) throw new ServiceError(404, 'Person nicht gefunden');
    const gift = {
        id: await nextId('gifts'),
        personId: person.id,
        gift: giftName,
        likedBy: [],
        addedBy: user.id,
        createdAt: new Date(),
    };
    await gifts.insertOne(gift);
    return toClientGift(gift, user.id, user.isAdmin);
}

export async function deleteGift(personId, giftId, userId) {
    const user = await findUser(userId);
    if (!user) throw new ServiceError(401, 'Unbekannter User');
    const person = await findUser(personId);
    if (!person) throw new ServiceError(404, 'Person nicht gefunden');
    const gift = await gifts.findOne({ id: Number(giftId), personId: person.id });
    if (!gift) throw new ServiceError(404, 'Geschenk nicht gefunden');
    if (gift.addedBy !== user.id && !user.isAdmin) {
        throw new ServiceError(403, 'Nur der Ersteller oder Admin darf löschen');
    }
    await gifts.deleteOne({ _id: gift._id });
}

export async function toggleGiftLike(personId, giftId, userId) {
    const user = await findUser(userId);
    if (!user) throw new ServiceError(401, 'Unbekannter User');
    const person = await findUser(personId);
    if (!person) throw new ServiceError(404, 'Person nicht gefunden');
    const filter = { id: Number(giftId), personId: person.id };
    const gift = await gifts.findOne(filter);
    if (!gift) throw new ServiceError(404, 'Geschenk nicht gefunden');
    const liked = !gift.likedBy.includes(user.id);
    const updated = await gifts.findOneAndUpdate(
        filter,
        liked ? { $addToSet: { likedBy: user.id } } : { $pull: { likedBy: user.id } },
        { returnDocument: 'after' },
    );
    return { liked, likes: updated.likedBy.length };
}
