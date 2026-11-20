import { ClientSession, Connection } from 'mongoose';

const supportCache = new WeakMap<Connection, Promise<boolean>>();

/**
 * MongoDB transactions require a replica set (or sharded cluster). Local/standalone
 * deployments reject both transactions and retryable writes, so detect the topology
 * once and run the work with a session but without a transaction there. The booking
 * queries themselves use conditional atomic updates, so inventory stays consistent
 * in either mode.
 */
function supportsTransactions(connection: Connection): Promise<boolean> {
  let cached = supportCache.get(connection);
  if (!cached) {
    cached = connection.db
      ? connection.db.admin().command({ hello: 1 })
          .then((info: { setName?: string }) => Boolean(info?.setName))
          .catch(() => false)
      : Promise.resolve(false);
    supportCache.set(connection, cached);
  }
  return cached;
}

export async function runAtomic<T>(
  connection: Connection,
  work: (session: ClientSession | undefined) => Promise<T>,
): Promise<T> {
  const session = await connection.startSession();
  try {
    if (await supportsTransactions(connection)) {
      return await session.withTransaction(() => work(session));
    }
    return await work(session);
  } finally {
    await session.endSession();
  }
}
