/**
 * MongoDB back-end (e.g. MongoDB Atlas free tier). Collections:
 *   users   — { _id, email (unique), name, passwordHash, demo, createdAt }
 *   results — the full result document, _id = sessionId, indexed by userId
 */
const { MongoClient, ObjectId } = require('mongodb');

const toUser = (d) => d && ({
  id: d._id.toString(), email: d.email, name: d.name,
  passwordHash: d.passwordHash, demo: !!d.demo, createdAt: d.createdAt,
});

const SUMMARY_PROJECTION = {
  _id: 0, sessionId: 1, url: 1, status: 1, createdAt: 1, summary: 1,
  'accessibility.violations.id': 1, 'accessibility.violations.impact': 1, 'accessibility.violations.description': 1,
};

async function create(uri) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || 'webtestiq');
  const users = db.collection('users');
  const results = db.collection('results');
  await users.createIndex({ email: 1 }, { unique: true });
  await results.createIndex({ userId: 1, createdAt: -1 });
  await results.createIndex({ createdAt: 1 });

  return {
    kind: `MongoDB (${db.databaseName})`,

    async findUserByEmail(email) { return toUser(await users.findOne({ email })); },
    async findUserById(id) {
      if (!ObjectId.isValid(id)) return null;
      return toUser(await users.findOne({ _id: new ObjectId(id) }));
    },
    async createUser({ email, name, passwordHash, demo = false }) {
      try {
        const doc = { email, name, passwordHash, demo, createdAt: new Date().toISOString() };
        const { insertedId } = await users.insertOne(doc);
        return toUser({ ...doc, _id: insertedId });
      } catch (e) {
        if (e.code === 11000) { const err = new Error('duplicate email'); err.code = 'DUPLICATE_EMAIL'; throw err; }
        throw e;
      }
    },

    async saveResult(result) {
      await results.replaceOne({ _id: result.sessionId }, { ...result, _id: result.sessionId }, { upsert: true });
    },
    async loadResult(sessionId) {
      const d = await results.findOne({ _id: sessionId });
      if (!d) return null;
      const { _id, ...rest } = d;
      return rest;
    },
    async listResults(userId) {
      return results.find({ userId }, { projection: SUMMARY_PROJECTION }).sort({ createdAt: -1 }).toArray();
    },

    /** Keep each user's newest `perUser` runs and at most `total` runs overall. */
    async prune({ userId, perUser, total }) {
      const extra = await results.find({ userId }, { projection: { _id: 1 } })
        .sort({ createdAt: -1 }).skip(perUser).toArray();
      if (extra.length) await results.deleteMany({ _id: { $in: extra.map((d) => d._id) } });
      const count = await results.estimatedDocumentCount();
      if (count > total) {
        const oldest = await results.find({}, { projection: { _id: 1 } })
          .sort({ createdAt: 1 }).limit(count - total).toArray();
        await results.deleteMany({ _id: { $in: oldest.map((d) => d._id) } });
      }
    },
  };
}

module.exports = { create };
