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

  if (query.$or) {
    return query.$or.some((subQuery) => matches(entry, subQuery));
  }

  return Object.entries(query).every(([key, value]) => {
    if (key === '$or') {
      return true;
    }

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (Object.prototype.hasOwnProperty.call(value, '$lt')) {
        return entry[key] < value.$lt;
      }
      if (Object.prototype.hasOwnProperty.call(value, '$lte')) {
        return entry[key] <= value.$lte;
      }
      if (Object.prototype.hasOwnProperty.call(value, '$gt')) {
        return entry[key] > value.$gt;
      }
      if (Object.prototype.hasOwnProperty.call(value, '$gte')) {
        return entry[key] >= value.$gte;
      }
      if (Object.prototype.hasOwnProperty.call(value, '$ne')) {
        return entry[key] !== value.$ne;
      }
    }

    return entry[key] === value;
  });
}

function createWrappedEntry(collectionName, payload) {
  const entry = {
    _id: `${collectionName}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ...cloneValue(payload),
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const collection = getCollection(collectionName);
  collection.push(entry);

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
      collection[index] = { ...collection[index], ...wrapped, updatedAt: wrapped.updatedAt };
    }
    return wrapped;
  };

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
      const entry = getCollection(collectionName).find((candidate) => matches(candidate, filter));
      if (!entry) {
        return null;
      }
      const next = { ...entry };
      if (update.$set) {
        Object.assign(next, update.$set);
      }
      Object.entries(update).forEach(([key, value]) => {
        if (key === '$set') {
          return;
        }
        next[key] = value;
      });
      next.updatedAt = new Date();
      const index = getCollection(collectionName).findIndex((candidate) => candidate._id === entry._id);
      if (index >= 0) {
        getCollection(collectionName)[index] = next;
      }
      return createWrappedEntry(collectionName, next);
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

    target.findById = async (id) => {
      const entry = getCollection(collectionName).find((candidate) => candidate._id === id);
      return entry ? createWrappedEntry(collectionName, entry) : null;
    };

    target.create = async (payload) => createWrappedEntry(collectionName, payload);

    target.updateOne = async (filter, update) => {
      const entry = getCollection(collectionName).find((candidate) => matches(candidate, filter));
      if (!entry) {
        return { matchedCount: 0, modifiedCount: 0 };
      }
      const next = { ...entry };
      if (update.$set) {
        Object.assign(next, update.$set);
      }
      next.updatedAt = new Date();
      const index = getCollection(collectionName).findIndex((candidate) => candidate._id === entry._id);
      if (index >= 0) {
        getCollection(collectionName)[index] = next;
      }
      return { matchedCount: 1, modifiedCount: 1 };
    };
  }
}

async function connectDatabase() {
  if (databaseReady) {
    return;
  }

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
