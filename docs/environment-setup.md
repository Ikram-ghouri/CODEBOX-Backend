# Production Environment Configuration

## Required Environment Variables

Create a `.env` file in the root directory with the following variables:

```bash
# ===========================================
# PRODUCTION ENVIRONMENT CONFIGURATION
# ===========================================

# Application Configuration
NODE_ENV=production
PORT=5000
API_VERSION=v1

# Database Configuration
MONGODB_URI=mongodb://admin:secure_password@mongodb:27017/codebox?authSource=admin
MONGO_URI=mongodb://admin:secure_password@mongodb:27017/codebox?authSource=admin

# JWT Configuration (CHANGE THESE IN PRODUCTION!)
JWT_SECRET=your-super-secure-jwt-secret-key-min-32-chars
JWT_EXPIRES_IN=24h
JWT_REFRESH_SECRET=your-super-secure-refresh-secret-key-different-from-jwt
JWT_REFRESH_EXPIRES_IN=7d

# Security Configuration
BCRYPT_ROUNDS=12
SESSION_SECRET=your-super-secure-session-secret-key
MAX_LOGIN_ATTEMPTS=5
LOCKOUT_DURATION=900000
PASSWORD_MIN_LENGTH=8

# CORS Configuration
FRONTEND_URL=https://your-frontend-domain.com,https://www.your-frontend-domain.com
CORS_CREDENTIALS=true

# Rate Limiting Configuration
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=5
API_RATE_LIMIT_WINDOW_MS=60000
API_RATE_LIMIT_MAX=60
FILE_RATE_LIMIT_WINDOW_MS=60000
FILE_RATE_LIMIT_MAX=10
CHAT_RATE_LIMIT_WINDOW_MS=60000
CHAT_RATE_LIMIT_MAX=30

# Redis Configuration
REDIS_ENABLED=true
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
REDIS_DB=0
REDIS_TTL=3600
REDIS_PREFIX=codebox:

# File Upload Configuration
MAX_FILE_SIZE=10485760
MAX_FILES=5
ALLOWED_FILE_TYPES=image/jpeg,image/jpg,image/png,image/gif,image/webp,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
UPLOAD_DIR=/app/uploads
TEMP_DIR=/app/temp

# Email Configuration
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password
EMAIL_FROM=noreply@your-domain.com
EMAIL_FROM_NAME=CodeBox Team

# OpenAI Configuration
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-3.5-turbo
OPENAI_MAX_TOKENS=150
OPENAI_TEMPERATURE=0.7
OPENAI_TIMEOUT=30000

# Logging Configuration
LOG_LEVEL=info
LOG_FILE=/app/logs/app.log
ERROR_LOG_FILE=/app/logs/error.log
LOG_MAX_SIZE=20m
LOG_MAX_FILES=14

# Feature Flags
ENABLE_ANALYTICS=true
ENABLE_NOTIFICATIONS=true
ENABLE_FILE_UPLOAD=true
ENABLE_REAL_TIME=true
ENABLE_EMAIL_VERIFICATION=true
ENABLE_CACHING=true

# GitLab Integration
GITLAB_BASE_URL=https://gitlab.com/api/v4
GITLAB_TIMEOUT=10000
GITLAB_MAX_RETRIES=3

# Pagination Configuration
DEFAULT_PAGE_LIMIT=20
MAX_PAGE_LIMIT=100

# Socket.IO Configuration
SOCKET_PING_TIMEOUT=60000
SOCKET_PING_INTERVAL=25000

# Security Headers
SECURITY_HEADERS_ENABLED=true
CSP_ENABLED=true
HSTS_ENABLED=true

# Monitoring and Health Checks
HEALTH_CHECK_ENABLED=true
METRICS_ENABLED=true
PROMETHEUS_ENABLED=false

# SSL/TLS Configuration (for production)
SSL_ENABLED=true
SSL_CERT_PATH=/etc/ssl/certs/your-cert.pem
SSL_KEY_PATH=/etc/ssl/private/your-key.pem

# Backup Configuration
BACKUP_ENABLED=true
BACKUP_SCHEDULE=0 2 * * *
BACKUP_RETENTION_DAYS=30

# Performance Configuration
CLUSTER_MODE=false
WORKER_PROCESSES=auto
MEMORY_LIMIT=512m
```

## Security Considerations

1. **JWT Secrets**: Must be at least 32 characters long and cryptographically secure
2. **Database Passwords**: Use strong, unique passwords
3. **CORS Origins**: Only include your actual frontend domains
4. **Rate Limits**: Adjust based on your expected traffic
5. **File Upload**: Configure appropriate limits for your use case
6. **SSL/TLS**: Enable in production with valid certificates

## Environment Validation

The application will validate all required environment variables on startup and provide warnings for potential security issues.
