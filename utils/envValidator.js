/**
 * Environment variable validation utility
 */

const requiredEnvVars = [
  'MONGO_URI',
  'JWT_SECRET',
  'NODE_ENV'
];

const optionalEnvVars = [
  'PORT'
];

/**
 * Validates required environment variables
 * @returns {Object} validation result
 */
function validateEnvVars() {
  const missing = [];
  const warnings = [];

  // Check required variables
  requiredEnvVars.forEach(varName => {
    if (!process.env[varName]) {
      missing.push(varName);
    }
  });

  // Check optional variables with warnings

  return {
    isValid: missing.length === 0,
    missing,
    warnings
  };
}

/**
 * Logs environment validation results
 */
function logEnvValidation() {
  const validation = validateEnvVars();

  if (!validation.isValid) {
    console.error('❌ Missing required environment variables:');
    validation.missing.forEach(varName => {
      console.error(`   - ${varName}`);
    });
    console.error('\nPlease set these variables in your .env file or environment.');
    process.exit(1);
  }

  console.log('✅ All required environment variables are set.');
  
  if (validation.warnings.length > 0) {
    console.warn('⚠️  Warnings:');
    validation.warnings.forEach(warning => {
      console.warn(`   - ${warning}`);
    });
  }
}

module.exports = {
  validateEnvVars,
  logEnvValidation
};
