const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { MONGO_URI, NODE_ENV } = require('./env');

let databaseReady = false;
let memoryFallback = false;
const memoryStore = {
  workflows: [],
  runs: [],
  steps: [],
  approvals: []
};
const wrappedDocumentCache = new Map();
const DATE_FIELDS = new Set(['createdAt', 'updatedAt', 'startedAt', 'finishedAt', 'lockedAt']);

const memoryStoreFile = path.resolve(__dirname, '../../.memory-store.json');

function loadMemoryStoreFromDisk() {
  try {
    if (!fs.existsSync(memoryStoreFile)) {
      return;
    }
    const raw = fs.readFileSync(memoryStoreFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      Object.keys(memoryStore).forEach((collectionName) => {
        if (Array.isArray(parsed[collectionName])) {
          memoryStore[collectionName] = parsed[collectionName];
        }
      });
    }
  } catch (error) {
    console.warn('Unable to load memory store from disk:', error.message);
  }
}

function persistMemoryStoreToDisk() {
  try {
    fs.writeFileSync(memoryStoreFile, JSON.stringify(memoryStore, null, 2));
  } catch (error) {
    console.warn('Unable to persist memory store to disk:', error.message);
  }
}

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function getCollection(name) {
  if (!memoryStore[name]) {
    memoryStore[name] = [];
  }
  return memoryStore[name];
}

function matches(entry, query) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    return true;
  }

  const { $or, ...fieldQuery } = query;
  const fieldMatches = Object.entries(fieldQuery).every(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (Object.prototype.hasOwnProperty.call(value, '$lt')) {
        return comparableValue(key, entry[key]) < comparableValue(key, value.$lt);
      }
      if (Object.prototype.hasOwnProperty.call(value, '$lte')) {
        return comparableValue(key, entry[key]) <= comparableValue(key, value.$lte);
      }
      if (Object.prototype.hasOwnProperty.call(value, '$gt')) {
        return comparableValue(key, entry[key]) > comparableValue(key, value.$gt);
      }
      if (Object.prototype.hasOwnProperty.call(value, '$gte')) {
        return comparableValue(key, entry[key]) >= comparableValue(key, value.$gte);
      }
      if (Object.prototype.hasOwnProperty.call(value, '$ne')) {
        return entry[key] !== value.$ne;
      }
    }

    return entry[key] === value;
  });

  if (!fieldMatches) {
    return false;
  }

  if (Array.isArray($or) && $or.length > 0) {
    return $or.some((subQuery) => matches(entry, subQuery));
  }

  return true;
}

function comparableValue(fieldName, value) {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (DATE_FIELDS.has(fieldName) && typeof value === 'string') {
    const timestamp = Date.parse(value);
    if (!Number.isNaN(timestamp)) {
      return timestamp;
    }
  }
  return value;
}

function createWrappedEntry(collectionName, payload) {
  const collection = getCollection(collectionName);
  const id = payload && payload._id ? payload._id : `${collectionName}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const cacheKey = `${collectionName}:${id}`;
  const cached = wrappedDocumentCache.get(cacheKey);

  let entry = collection.find((candidate) => candidate._id === id);
  if (!entry) {
    entry = {
      _id: id,
      ...cloneValue(payload || {}),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    collection.push(entry);
  } else if (payload) {
    Object.assign(entry, cloneValue(payload));
  }

  if (cached) {
    Object.assign(cached, cloneValue(entry));
    return cached;
  }

  const wrapped = new Proxy(entry, {
    set(target, property, value) {
      target[property] = value;
      return true;
    }
  });

  wrapped.save = async function save() {
    const index = collection.findIndex((candidate) => candidate._id === wrapped._id);
    if (index >= 0) {
      wrapped.updatedAt = new Date();
      Object.assign(collection[index], wrapped, { updatedAt: wrapped.updatedAt });
      persistMemoryStoreToDisk();
    }
    return wrapped;
  };

  wrapped.lean = function lean() {
    return cloneValue(entry);
  };

  wrapped.toObject = function toObject() {
    return cloneValue(entry);
  };

  wrappedDocumentCache.set(cacheKey, wrapped);
  return wrapped;
}

function installMemoryFallback() {
  const modelNames = ['Workflow', 'Run', 'Step', 'Approval'];
  for (const modelName of modelNames) {
    const target = mongoose.models[modelName];
    if (!target) {
      continue;
    }
    const collectionName = modelName.toLowerCase() + 's';

    target.findOne = async (query = {}) => {
      const entry = getCollection(collectionName).find((candidate) => matches(candidate, query));
      return entry ? createWrappedEntry(collectionName, entry) : null;
    };

    target.findOneAndUpdate = async (filter = {}, update = {}, options = {}) => {
      const collection = getCollection(collectionName);
      const entry = collection.find((candidate) => matches(candidate, filter));
      if (!entry) {
        return null;
      }
      if (update.$set) {
        Object.assign(entry, update.$set);
      }
      Object.entries(update).forEach(([key, value]) => {
        if (key === '$set') {
          return;
        }
        entry[key] = value;
      });
      entry.updatedAt = new Date();
      persistMemoryStoreToDisk();
      return createWrappedEntry(collectionName, entry);
    };

    target.find = (query = {}) => ({
      lean: async () => {
        const records = getCollection(collectionName).filter((entry) => matches(entry, query));
        return records.map((entry) => cloneValue(entry));
      },
      sort: (sortSpec = {}) => ({
        lean: async () => {
          const records = getCollection(collectionName).filter((entry) => matches(entry, query));
          return records
            .map((entry) => cloneValue(entry))
            .sort((left, right) => {
              for (const [field, direction] of Object.entries(sortSpec)) {
                const leftValue = left[field];
                const rightValue = right[field];
                if (leftValue === rightValue) {
                  continue;
                }
                const multiplier = direction === -1 ? -1 : 1;
                return (leftValue > rightValue ? 1 : -1) * multiplier;
              }
              return 0;
            });
        }
      })
    });

    target.findById = (id) => {
      const resolve = async () => {
        const entry = getCollection(collectionName).find((candidate) => candidate._id === id);
        return entry ? createWrappedEntry(collectionName, entry) : null;
      };
      const promise = resolve();
      promise.lean = async () => {
        const doc = await promise;
        const rawEntry = getCollection(collectionName).find((candidate) => candidate._id === id);
        return rawEntry ? cloneValue(rawEntry) : doc ? cloneValue(doc) : null;
      };
      promise.select = () => promise;
      promise.sort = () => promise;
      return promise;
    };

    target.create = async (payload) => createWrappedEntry(collectionName, payload);

    target.updateOne = async (filter, update) => {
      const collection = getCollection(collectionName);
      const entry = collection.find((candidate) => matches(candidate, filter));
      if (!entry) {
        return { matchedCount: 0, modifiedCount: 0 };
      }
      if (update.$set) {
        Object.assign(entry, update.$set);
      }
      entry.updatedAt = new Date();
      persistMemoryStoreToDisk();
      return { matchedCount: 1, modifiedCount: 1 };
    };
  }
}

async function connectDatabase() {
  if (databaseReady) {
    return;
  }

  loadMemoryStoreFromDisk();

  try {
    await mongoose.connect(MONGO_URI, {
      autoIndex: true,
      serverSelectionTimeoutMS: 5000
    });
    databaseReady = true;
    console.log('MongoDB connected');
  } catch (error) {
    if (NODE_ENV === 'test') {
      throw error;
    }

    console.warn('MongoDB connection failed, continuing in demo mode:', error.message);
    installMemoryFallback();
    memoryFallback = true;
    databaseReady = true;
  }
}

module.exports = { connectDatabase, memoryFallback };
