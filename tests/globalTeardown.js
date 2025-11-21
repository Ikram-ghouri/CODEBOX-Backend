const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

module.exports = async () => {
  // Disconnect from the in-memory database
  await mongoose.disconnect();
  
  // Stop the MongoDB instance
  if (global.__MONGOD__) {
    await global.__MONGOD__.stop();
  }
};