const mongoose = require('mongoose');

let isConnected = false;
let retryCount = 0;
const maxRetries = 5;
const retryDelay = 5000; // 5 seconds

const connectDB = async () => {
  if (isConnected) {
    console.log('✅ MongoDB already connected');
    return;
  }

  // Prefer explicit env vars, then central config, then legacy fallback
  let mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  try {
    // Use central environment config's mongoUri if available to keep defaults consistent
    // eslint-disable-next-line global-require
    const envConfig = require('./environment');
    if (!mongoUri && envConfig && envConfig.mongoUri) mongoUri = envConfig.mongoUri;
  } catch (e) {
    // ignore if environment.js not present or has issues
  }
  if (!mongoUri) mongoUri = 'mongodb://127.0.0.1:27017/fyp';

  try {
    // Connection options for better reliability
    const options = {
      maxPoolSize: 10, // Maintain up to 10 socket connections
      serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
      socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
    };

    console.log(`🔄 Attempting to connect to MongoDB (attempt ${retryCount + 1}/${maxRetries})...`);
    const conn = await mongoose.connect(mongoUri, options);

    isConnected = true;
    retryCount = 0; // Reset retry count on success
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err.message);
      isConnected = false;
    });

    mongoose.connection.on('disconnected', () => {
      console.log('⚠️ MongoDB disconnected');
      isConnected = false;
      // Auto-reconnect in production
      if (process.env.NODE_ENV === 'production') {
        setTimeout(() => connectDB(), retryDelay);
      }
    });

    mongoose.connection.on('reconnected', () => {
      console.log('🔄 MongoDB reconnected');
      isConnected = true;
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      console.log('🛑 Shutting down gracefully...');
      await mongoose.connection.close();
      console.log('✅ MongoDB connection closed');
      process.exit(0);
    });

  } catch (error) {
    console.error(`❌ MongoDB connection failed (attempt ${retryCount + 1}):`, error.message);
    isConnected = false;

    if (retryCount < maxRetries) {
      retryCount++;
      console.log(`🔄 Retrying in ${retryDelay / 1000} seconds...`);
      setTimeout(() => connectDB(), retryDelay);
  } else {
    console.error('❌ Max retries reached. MongoDB connection failed.');
    console.log('💡 Please ensure MongoDB is installed and running locally, or set MONGO_URI/MONGODB_URI environment variables.');
    console.log('💡 Current NODE_ENV:', process.env.NODE_ENV || 'undefined');

    // Only exit in production; in development, allow app to continue
    if (process.env.NODE_ENV === 'production') {
      console.error('🚨 Exiting due to MongoDB connection failure in production');
      process.exit(1);
    } else {
      console.warn('⚠️ Continuing without MongoDB in development mode');
    }
  }
  }
};

module.exports = connectDB;
