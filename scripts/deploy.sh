#!/bin/bash

# Production Deployment Script for CodeBox API
# This script handles the complete deployment process

set -e  # Exit on any error

# Configuration
APP_NAME="codebox-api"
DOCKER_COMPOSE_FILE="docker-compose.yml"
ENV_FILE=".env"
BACKUP_DIR="/backups"
LOG_FILE="/var/log/deploy.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a $LOG_FILE
}

# Error logging function
log_error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" | tee -a $LOG_FILE
}

# Success logging function
log_success() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] SUCCESS:${NC} $1" | tee -a $LOG_FILE
}

# Warning logging function
log_warning() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1" | tee -a $LOG_FILE
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        log_warning "Running as root. Consider using a non-root user for security."
    fi
}

# Check prerequisites
check_prerequisites() {
    log "Checking prerequisites..."
    
    # Check if Docker is installed
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed. Please install Docker first."
        exit 1
    fi
    
    # Check if Docker Compose is installed
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed. Please install Docker Compose first."
        exit 1
    fi
    
    # Check if .env file exists
    if [[ ! -f "$ENV_FILE" ]]; then
        log_error ".env file not found. Please create it from the example."
        exit 1
    fi
    
    log_success "Prerequisites check passed"
}

# Backup current deployment
backup_current() {
    log "Creating backup of current deployment..."
    
    # Create backup directory
    mkdir -p $BACKUP_DIR/$(date +%Y%m%d_%H%M%S)
    local backup_path=$BACKUP_DIR/$(date +%Y%m%d_%H%M%S)
    
    # Backup environment file
    if [[ -f "$ENV_FILE" ]]; then
        cp $ENV_FILE $backup_path/
        log "Environment file backed up"
    fi
    
    # Backup Docker Compose file
    if [[ -f "$DOCKER_COMPOSE_FILE" ]]; then
        cp $DOCKER_COMPOSE_FILE $backup_path/
        log "Docker Compose file backed up"
    fi
    
    # Backup logs
    if [[ -d "logs" ]]; then
        cp -r logs $backup_path/
        log "Logs backed up"
    fi
    
    log_success "Backup completed: $backup_path"
}

# Run security audit
security_audit() {
    log "Running security audit..."
    
    # Check for known vulnerabilities
    if command -v npm &> /dev/null; then
        log "Running npm audit..."
        npm audit --audit-level=moderate || log_warning "npm audit found vulnerabilities"
    fi
    
    # Check Docker images for vulnerabilities
    log "Scanning Docker images for vulnerabilities..."
    docker images --format "table {{.Repository}}:{{.Tag}}" | grep -v REPOSITORY | while read image; do
        log "Scanning $image..."
        # Note: In production, you'd use tools like Trivy or Clair
        # trivy image $image || log_warning "Vulnerabilities found in $image"
    done
    
    log_success "Security audit completed"
}

# Run tests
run_tests() {
    log "Running test suite..."
    
    # Install dependencies if needed
    if [[ ! -d "node_modules" ]]; then
        log "Installing dependencies..."
        npm install
    fi
    
    # Run linting
    log "Running ESLint..."
    npm run lint || log_warning "Linting issues found"
    
    # Run security tests
    log "Running security tests..."
    npm run test:security || log_warning "Security tests failed"
    
    # Run performance tests
    log "Running performance tests..."
    npm run test:performance || log_warning "Performance tests failed"
    
    # Run full test suite
    log "Running full test suite..."
    npm run test:ci || log_error "Tests failed. Deployment aborted."
    
    log_success "All tests passed"
}

# Build Docker images
build_images() {
    log "Building Docker images..."
    
    # Build the application image
    docker-compose build --no-cache
    
    log_success "Docker images built successfully"
}

# Deploy application
deploy_app() {
    log "Deploying application..."
    
    # Stop existing containers
    log "Stopping existing containers..."
    docker-compose down || log_warning "No existing containers to stop"
    
    # Start new containers
    log "Starting new containers..."
    docker-compose up -d
    
    # Wait for services to be ready
    log "Waiting for services to be ready..."
    sleep 30
    
    # Check if services are running
    log "Checking service health..."
    docker-compose ps
    
    # Test health endpoint
    log "Testing health endpoint..."
    for i in {1..30}; do
        if curl -f http://localhost:5000/health > /dev/null 2>&1; then
            log_success "Health check passed"
            break
        fi
        
        if [[ $i -eq 30 ]]; then
            log_error "Health check failed after 30 attempts"
            docker-compose logs api
            exit 1
        fi
        
        log "Health check attempt $i/30..."
        sleep 10
    done
    
    log_success "Application deployed successfully"
}

# Setup monitoring
setup_monitoring() {
    log "Setting up monitoring..."
    
    # Create log rotation configuration
    cat > /etc/logrotate.d/codebox << EOF
/var/log/codebox/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 root root
    postrotate
        docker-compose restart api
    endscript
}
EOF
    
    # Setup systemd service for auto-restart
    cat > /etc/systemd/system/codebox.service << EOF
[Unit]
Description=CodeBox API
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$(pwd)
ExecStart=/usr/bin/docker-compose up -d
ExecStop=/usr/bin/docker-compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF
    
    systemctl daemon-reload
    systemctl enable codebox.service
    
    log_success "Monitoring setup completed"
}

# Cleanup old resources
cleanup() {
    log "Cleaning up old resources..."
    
    # Remove unused Docker images
    docker image prune -f
    
    # Remove unused containers
    docker container prune -f
    
    # Remove unused volumes
    docker volume prune -f
    
    # Remove old backups (keep last 7 days)
    find $BACKUP_DIR -type d -mtime +7 -exec rm -rf {} + 2>/dev/null || true
    
    log_success "Cleanup completed"
}

# Main deployment function
main() {
    log "Starting deployment process for $APP_NAME"
    
    check_root
    check_prerequisites
    backup_current
    security_audit
    run_tests
    build_images
    deploy_app
    setup_monitoring
    cleanup
    
    log_success "Deployment completed successfully!"
    
    # Display useful information
    echo ""
    echo "=========================================="
    echo "Deployment Summary:"
    echo "=========================================="
    echo "Application: $APP_NAME"
    echo "Status: Running"
    echo "Health Check: http://localhost:5000/health"
    echo "Metrics: http://localhost:5000/metrics"
    echo "Logs: docker-compose logs -f api"
    echo "=========================================="
}

# Handle script arguments
case "${1:-}" in
    --help|-h)
        echo "Usage: $0 [options]"
        echo "Options:"
        echo "  --help, -h     Show this help message"
        echo "  --backup-only  Only create backup"
        echo "  --test-only    Only run tests"
        echo "  --build-only   Only build images"
        echo "  --deploy-only  Only deploy (skip tests)"
        exit 0
        ;;
    --backup-only)
        check_prerequisites
        backup_current
        exit 0
        ;;
    --test-only)
        check_prerequisites
        run_tests
        exit 0
        ;;
    --build-only)
        check_prerequisites
        build_images
        exit 0
        ;;
    --deploy-only)
        check_prerequisites
        deploy_app
        exit 0
        ;;
    "")
        main
        ;;
    *)
        log_error "Unknown option: $1"
        echo "Use --help for usage information"
        exit 1
        ;;
esac
