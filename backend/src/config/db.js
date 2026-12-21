const dns = require('node:dns');
const mongoose = require('mongoose');
const env = require('./env');

if (process.platform === 'win32') {
  try {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
  } catch {
    // non-fatal
  }
}

let transactionsSupported = false;

/**
 * Connect to MongoDB and detect whether replica-set transactions are supported.
 */
async function connectDB(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 25,
    minPoolSize: 2,
    maxIdleTimeMS: 45000,
    connectTimeoutMS: 8000,
    serverSelectionTimeoutMS: 8000,
  });

  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }

  return mongoose.connection;
}

/**
 * Execute work inside a MongoDB transaction when running on a replica set,
 * or run directly with session=null on standalone MongoDB while preserving atomic ops.
 */
async function runWithTransaction(workFn) {
  if (!transactionsSupported) {
    return workFn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function isTransactionsSupported() {
  return transactionsSupported;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDB,
  disconnectDB,
  runWithTransaction,
  isTransactionsSupported,
};
