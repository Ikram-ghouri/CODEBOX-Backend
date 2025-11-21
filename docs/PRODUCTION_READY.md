# CodeBox API - Production Ready Documentation

## 🚀 Production Deployment Guide

This document provides comprehensive instructions for deploying the CodeBox API to production with enterprise-grade security, monitoring, and reliability.

## 📋 Prerequisites

### System Requirements
- **OS**: Ubuntu 20.04+ / CentOS 8+ / RHEL 8+
- **RAM**: Minimum 4GB, Recommended 8GB+
- **CPU**: 2+ cores
- **Storage**: 50GB+ SSD
- **Network**: Stable internet connection

### Software Requirements
- Docker 20.10+
- Docker Compose 2.0+
- Node.js 18+ (for development)
- Git
- Nginx (for reverse proxy)

## 🔧 Installation & Setup

### 1. Clone Repository
```bash
git clone <repository-url>
cd backend
```

### 2. Environment Configuration
```bash
# Copy environment template
cp docs/environment-setup.md .env

# Edit with your production values
nano .env
```

### 3. Security Configuration
```bash
# Generate secure secrets
openssl rand -base64 32  # For JWT_SECRET
openssl rand -base64 32  # For JWT_REFRESH_SECRET
openssl rand -base64 32  # For SESSION_SECRET

# Set proper file permissions
chmod 600 .env
chown root:root .env
```

### 4. Deploy Application
```bash
# Make deployment script executable
chmod +x scripts/deploy.sh

# Run full deployment
./scripts/deploy.sh

# Or run specific steps
./scripts/deploy.sh --test-only    # Run tests only
./scripts/deploy.sh --build-only   # Build images only
./scripts/deploy.sh --deploy-only  # Deploy only (skip tests)
```

## 🛡️ Security Features

### Authentication & Authorization
- **JWT-based authentication** with refresh tokens
- **Role-based access control** (RBAC)
- **Account lockout** after failed login attempts
- **Password strength validation**
- **Email verification** (optional)

### Security Headers
- **Content Security Policy (CSP)**
- **HTTP Strict Transport Security (HSTS)**
- **X-Frame-Options**
- **X-Content-Type-Options**
- **X-XSS-Protection**

### Rate Limiting
- **General API**: 100 requests/15 minutes
- **Authentication**: 5 requests/15 minutes
- **File Upload**: 10 requests/minute
- **Chat Messages**: 30 requests/minute

### Input Validation
- **XSS protection** with input sanitization
- **SQL injection prevention**
- **File upload validation**
- **Request size limiting** (10MB max)

## 📊 Monitoring & Logging

### Health Checks
```bash
# Basic health check
curl http://localhost:5000/health

# Detailed health check
curl http://localhost:5000/health/detailed

# Readiness check (for Kubernetes)
curl http://localhost:5000/ready
```

### Metrics Endpoint
```bash
# Application metrics
curl http://localhost:5000/metrics
```

### Log Files
- **Application logs**: `/app/logs/combined.log`
- **Error logs**: `/app/logs/error.log`
- **Security logs**: `/app/logs/security.log`
- **Access logs**: `/app/logs/access.log`

### Log Rotation
Logs are automatically rotated daily with 30-day retention.

## 🧪 Testing

### Run Test Suite
```bash
# Full test suite
npm test

# Specific test categories
npm run test:security     # Security tests
npm run test:performance  # Performance tests
npm run test:auth        # Authentication tests

# Test coverage
npm run test:coverage

# Continuous integration
npm run test:ci
```

### Test Coverage
- **Minimum coverage**: 70%
- **Security tests**: XSS, SQL injection, rate limiting
- **Performance tests**: Response time, memory usage
- **Integration tests**: API endpoints, database operations

## 🚀 Performance Optimization

### Database Optimization
- **Connection pooling** with MongoDB
- **Index optimization** for common queries
- **Query performance monitoring**

### Caching
- **Redis caching** for session data
- **Response caching** for static content
- **Database query caching**

### Load Balancing
- **Nginx reverse proxy** with load balancing
- **Connection pooling** for upstream servers
- **Health check integration**

## 🔍 Troubleshooting

### Common Issues

#### 1. Application Won't Start
```bash
# Check logs
docker-compose logs api

# Check environment variables
docker-compose config

# Verify database connection
docker-compose exec api node -e "console.log(process.env.MONGODB_URI)"
```

#### 2. Database Connection Issues
```bash
# Check MongoDB status
docker-compose exec mongodb mongosh --eval "db.runCommand('ping')"

# Check connection string
echo $MONGODB_URI
```

#### 3. Redis Connection Issues
```bash
# Check Redis status
docker-compose exec redis redis-cli ping

# Check Redis logs
docker-compose logs redis
```

#### 4. High Memory Usage
```bash
# Check memory usage
docker stats

# Check application memory
curl http://localhost:5000/health/detailed
```

### Performance Issues

#### 1. Slow Response Times
- Check database query performance
- Verify Redis connectivity
- Monitor system resources
- Review rate limiting settings

#### 2. High CPU Usage
- Check for infinite loops
- Monitor database queries
- Review logging configuration
- Check for memory leaks

## 📈 Scaling

### Horizontal Scaling
```yaml
# docker-compose.override.yml
version: '3.8'
services:
  api:
    deploy:
      replicas: 3
    environment:
      - CLUSTER_MODE=true
      - WORKER_PROCESSES=auto
```

### Database Scaling
- **Read replicas** for read-heavy workloads
- **Sharding** for large datasets
- **Connection pooling** optimization

### Caching Strategy
- **Application-level caching** with Redis
- **CDN integration** for static assets
- **Database query caching**

## 🔒 Security Best Practices

### Production Checklist
- [ ] Change all default passwords
- [ ] Use strong, unique secrets
- [ ] Enable HTTPS with valid certificates
- [ ] Configure firewall rules
- [ ] Set up monitoring and alerting
- [ ] Regular security updates
- [ ] Backup strategy implemented
- [ ] Log monitoring configured

### Regular Maintenance
```bash
# Security updates
npm audit
npm audit fix

# Dependency updates
npm update

# Log cleanup
docker-compose exec api find /app/logs -name "*.log" -mtime +30 -delete

# Database maintenance
docker-compose exec mongodb mongosh --eval "db.runCommand({compact: 'users'})"
```

## 📞 Support & Maintenance

### Monitoring Setup
- **Health checks** every 30 seconds
- **Performance metrics** collection
- **Error rate monitoring**
- **Resource usage tracking**

### Backup Strategy
- **Database backups** daily
- **Configuration backups** before deployments
- **Log retention** for 30 days
- **Disaster recovery** plan

### Update Process
1. **Test in staging** environment
2. **Run security audit**
3. **Execute test suite**
4. **Create backup**
5. **Deploy to production**
6. **Monitor for issues**

## 🎯 Production Readiness Checklist

### Security ✅
- [ ] Authentication & authorization implemented
- [ ] Input validation and sanitization
- [ ] Rate limiting configured
- [ ] Security headers enabled
- [ ] HTTPS/TLS configured
- [ ] Secrets management
- [ ] Regular security audits

### Performance ✅
- [ ] Response time < 500ms average
- [ ] Memory usage optimized
- [ ] Database queries optimized
- [ ] Caching implemented
- [ ] Load balancing configured
- [ ] Monitoring in place

### Reliability ✅
- [ ] Error handling comprehensive
- [ ] Logging structured
- [ ] Health checks implemented
- [ ] Backup strategy
- [ ] Disaster recovery plan
- [ ] Monitoring and alerting

### Testing ✅
- [ ] Unit tests (70%+ coverage)
- [ ] Integration tests
- [ ] Security tests
- [ ] Performance tests
- [ ] Load testing
- [ ] End-to-end testing

### Documentation ✅
- [ ] API documentation
- [ ] Deployment guide
- [ ] Troubleshooting guide
- [ ] Security guidelines
- [ ] Maintenance procedures

## 🚨 Emergency Procedures

### Service Outage
1. **Check health endpoints**
2. **Review logs for errors**
3. **Restart services if needed**
4. **Scale resources if required**
5. **Notify stakeholders**

### Security Incident
1. **Isolate affected systems**
2. **Review security logs**
3. **Change compromised credentials**
4. **Update security measures**
5. **Document incident**

### Data Loss
1. **Stop all write operations**
2. **Restore from latest backup**
3. **Verify data integrity**
4. **Update backup procedures**
5. **Document lessons learned**

---

## 📞 Contact & Support

For production support and maintenance:
- **Documentation**: Check this guide first
- **Logs**: Review application and system logs
- **Monitoring**: Check health and metrics endpoints
- **Backup**: Verify backup integrity

**Remember**: Always test changes in a staging environment before deploying to production!
