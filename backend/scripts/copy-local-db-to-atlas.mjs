/**
 * Copy the whole local evaluation database to MongoDB Atlas.
 *
 * With `MONGODB_URI` in backend/.env already pointing at Atlas, no argument is
 * needed — the local database is copied to the URI from .env:
 *   cd backend
 *   node scripts/copy-local-db-to-atlas.mjs
 *
 * You can also pass the target explicitly:
 *   node scripts/copy-local-db-to-atlas.mjs "mongodb+srv://..."
 *
 * The source defaults to the local database in backend/.env and can be
 * overridden with SOURCE_MONGODB_URI. Existing documents in the target are
 * kept; a collection that already has documents is skipped unless --replace
 * is passed (which deletes the target collection first).
 */
import mongoose from 'mongoose';
import 'dotenv/config';

const localUri = 'mongodb://127.0.0.1:27017/travel-platform';
const target = process.argv[2] || process.env.TARGET_MONGODB_URI || process.env.MONGODB_URI || '';
const source = process.env.SOURCE_MONGODB_URI || localUri;
const replace = process.argv.includes('--replace');

if (!target) {
  console.error('No Atlas URI: set MONGODB_URI in backend/.env, or pass it as the first argument.');
  process.exit(1);
}
if (target.startsWith('mongodb://127.0.0.1') || target.startsWith('mongodb://localhost')) {
  console.error('MONGODB_URI in backend/.env still points at local MongoDB. Replace it with the Atlas URI first.');
  process.exit(1);
}
if (target === source) {
  console.error('Source and target are the same database.');
  process.exit(1);
}

const batchSize = 500;

function redact(uri) {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');
}

const from = await mongoose.createConnection(source).asPromise();
const to = await mongoose.createConnection(target).asPromise();
console.log(`source: ${redact(source)}`);
console.log(`target: ${redact(target)}`);

const collections = await from.db.listCollections().toArray();
const names = collections.map((c) => c.name).sort();
let copied = 0;
let skipped = 0;

for (const name of names) {
  const src = from.db.collection(name);
  const dst = to.db.collection(name);
  const sourceCount = await src.countDocuments();

  const targetCount = (await to.db.listCollections({ name }).toArray()).length
    ? await dst.countDocuments()
    : 0;

  if (targetCount > 0 && !replace) {
    console.log(`skip   ${name}: target already has ${targetCount} document(s)`);
    skipped += 1;
    continue;
  }
  if (targetCount > 0 && replace) {
    await dst.deleteMany({});
  }

  let written = 0;
  const cursor = src.find({});
  let batch = [];
  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length === batchSize) {
      await dst.insertMany(batch, { ordered: false });
      written += batch.length;
      batch = [];
    }
  }
  if (batch.length) {
    await dst.insertMany(batch, { ordered: false });
    written += batch.length;
  }

  // Recreate indexes (skip the automatic _id_ index).
  try {
    const indexes = await src.indexes();
    for (const index of indexes) {
      if (index.name === '_id_') continue;
      await dst.createIndex(index.key, { ...index, name: index.name });
    }
  } catch (error) {
    console.log(`warn   ${name}: indexes not recreated (${error.message})`);
  }

  console.log(`copy   ${name}: ${written}/${sourceCount}`);
  copied += 1;
}

console.log(`\ndone: ${copied} collection(s) copied, ${skipped} skipped`);
console.log('Users:', await to.db.collection('users').countDocuments());
console.log('Posts:', await to.db.collection('posts').countDocuments());
console.log('Hotels:', await to.db.collection('hotels').countDocuments());

await from.close();
await to.close();
