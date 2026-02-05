# Swubs API Deployment Guide

This guide covers deploying the Swubs API to production environments.

## Prerequisites

- Python 3.11+
- PostgreSQL database (via Supabase)
- Twilio account for SMS
- Domain name and SSL certificate
- Container runtime (Docker) or cloud platform

## Environment Variables

### Required Variables

```bash
# Environment
ENVIRONMENT=production

# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_service_key
SUPABASE_ANON_KEY=your_anon_key

# Security Keys (Generate with: python -c "import secrets; print(secrets.token_urlsafe(32))")
JWT_SECRET_KEY=your_32_char_secret_key
CSRF_SECRET_KEY=your_32_char_csrf_key
ENCRYPTION_KEY=your_32_char_encryption_key

# SMS Configuration
TWILIO_ACCOUNT_SID=your_twilio_sid
TWILIO_AUTH_TOKEN=your_twilio_token
TWILIO_PHONE_NUMBER=your_twilio_number

# Crypto API (Optional)
CRYPTO_API_KEY=your_crypto_api_key
CRYPTO_API_BASE_URL=https://api.quidax.com/v1
```

### Optional Variables

```bash
# Logging
LOG_LEVEL=INFO
SENTRY_DSN=your_sentry_dsn

# Rate Limiting
RATE_LIMIT_ENABLED=true
SMS_MAX_RETRIES=3
SMS_RETRY_DELAY_SECONDS=5

# Security
SECURITY_HEADERS_ENABLED=true
AUDIT_LOG_ENABLED=true
HSTS_MAX_AGE=31536000

# Performance
DATABASE_POOL_SIZE=20
DATABASE_MAX_OVERFLOW=30
MAX_FILE_SIZE=10485760

# Deployment Info
DEPLOYMENT_TIME=2024-02-02T10:30:00Z
GIT_COMMIT=abc123def456
BUILD_NUMBER=123
PLATFORM=heroku
REGION=us-east-1
```

## Deployment Options

### 1. Heroku Deployment

#### Setup

```bash
# Install Heroku CLI
# Create Heroku app
heroku create swubs-api

# Set environment variables
heroku config:set ENVIRONMENT=production
heroku config:set SUPABASE_URL=https://your-project.supabase.co
# ... set all required variables

# Add buildpack
heroku buildpacks:set heroku/python

# Deploy
git push heroku main
```

#### Procfile

```
web: uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 4
```

### 2. Railway Deployment

#### Setup

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and create project
railway login
railway init

# Set environment variables
railway variables:set ENVIRONMENT=production
# ... set all required variables

# Deploy
railway up
```

### 3. Docker Deployment

#### Dockerfile

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create non-root user
RUN useradd --create-home --shell /bin/bash swubs
RUN chown -R swubs:swubs /app
USER swubs

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/api/v1/health || exit 1

# Start application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "4"]
```

#### Docker Compose

```yaml
version: '3.8'

services:
  api:
    build: .
    ports:
      - "8000:8000"
    environment:
      - ENVIRONMENT=production
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_SERVICE_KEY=${SUPABASE_SERVICE_KEY}
      # ... other environment variables
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/v1/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    restart: unless-stopped
    
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - api
    restart: unless-stopped
```

### 4. AWS ECS Deployment

#### Task Definition

```json
{
  "family": "swubs-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::account:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "swubs-api",
      "image": "your-account.dkr.ecr.region.amazonaws.com/swubs-api:latest",
      "portMappings": [
        {
          "containerPort": 8000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "ENVIRONMENT",
          "value": "production"
        }
      ],
      "secrets": [
        {
          "name": "SUPABASE_SERVICE_KEY",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:swubs/supabase-key"
        }
      ],
      "healthCheck": {
        "command": [
          "CMD-SHELL",
          "curl -f http://localhost:8000/api/v1/health || exit 1"
        ],
        "interval": 30,
        "timeout": 5,
        "retries": 3
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/swubs-api",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

## Load Balancer Configuration

### Nginx Configuration

```nginx
upstream swubs_api {
    server 127.0.0.1:8000;
    # Add more servers for load balancing
    # server 127.0.0.1:8001;
}

server {
    listen 80;
    server_name api.swubs.app;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.swubs.app;

    ssl_certificate /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512;
    ssl_prefer_server_ciphers off;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
    limit_req zone=api burst=20 nodelay;

    location / {
        proxy_pass http://swubs_api;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Health check endpoint (no rate limiting)
    location /api/v1/health {
        proxy_pass http://swubs_api;
        proxy_set_header Host $host;
        access_log off;
    }
}
```

## Monitoring and Logging

### Health Check Endpoints

- `/api/v1/health` - Basic health check
- `/api/v1/health/detailed` - Comprehensive health check
- `/api/v1/health/ready` - Kubernetes readiness probe
- `/api/v1/health/live` - Kubernetes liveness probe
- `/api/v1/metrics` - Application metrics

### Logging Configuration

The application uses structured JSON logging in production:

```json
{
  "timestamp": "2024-02-02T10:30:00Z",
  "level": "INFO",
  "logger": "app.api.wallet",
  "message": "Transfer completed successfully",
  "request_id": "req_123e4567",
  "user_id": "user_123",
  "transaction_id": "tx_456"
}
```

### Monitoring Recommendations

1. **Application Performance Monitoring (APM)**
   - Sentry for error tracking
   - New Relic or DataDog for performance monitoring

2. **Infrastructure Monitoring**
   - Prometheus + Grafana
   - CloudWatch (AWS)
   - Monitor CPU, memory, disk usage

3. **Database Monitoring**
   - Supabase built-in monitoring
   - Query performance tracking
   - Connection pool monitoring

4. **External Service Monitoring**
   - Twilio SMS delivery rates
   - Crypto API response times
   - Third-party service availability

## Security Checklist

### Pre-deployment

- [ ] All environment variables are set
- [ ] Security keys are properly generated (32+ characters)
- [ ] CORS origins are restricted to production domains
- [ ] Rate limiting is enabled
- [ ] Security headers are enabled
- [ ] Audit logging is enabled
- [ ] SSL/TLS certificates are valid

### Post-deployment

- [ ] Health checks are responding
- [ ] Database connections are working
- [ ] SMS service is functional
- [ ] Rate limiting is working
- [ ] Security headers are present
- [ ] Logs are being collected
- [ ] Monitoring alerts are configured

## Performance Optimization

### Application Level

1. **Database Optimization**
   - Use connection pooling
   - Optimize query performance
   - Implement proper indexing

2. **Caching**
   - Redis for session storage
   - Cache frequently accessed data
   - Implement cache invalidation

3. **Async Processing**
   - Background tasks for heavy operations
   - Queue system for SMS sending
   - Async database operations

### Infrastructure Level

1. **Load Balancing**
   - Multiple application instances
   - Health check configuration
   - Session affinity if needed

2. **CDN Configuration**
   - Static asset caching
   - API response caching (where appropriate)
   - Geographic distribution

3. **Database Scaling**
   - Read replicas for read-heavy operations
   - Connection pooling
   - Query optimization

## Backup and Disaster Recovery

### Database Backups

- Supabase provides automated backups
- Configure point-in-time recovery
- Test backup restoration procedures

### Application Backups

- Source code in version control
- Environment variable backups
- Configuration file backups

### Disaster Recovery Plan

1. **RTO (Recovery Time Objective)**: 15 minutes
2. **RPO (Recovery Point Objective)**: 5 minutes
3. **Backup frequency**: Continuous (Supabase)
4. **Testing frequency**: Monthly

## Troubleshooting

### Common Issues

1. **Database Connection Errors**
   - Check Supabase service status
   - Verify connection strings
   - Check network connectivity

2. **SMS Delivery Failures**
   - Verify Twilio credentials
   - Check account balance
   - Review delivery logs

3. **High Memory Usage**
   - Check for memory leaks
   - Optimize database queries
   - Review connection pooling

4. **Rate Limiting Issues**
   - Review rate limit configuration
   - Check client request patterns
   - Adjust limits if necessary

### Log Analysis

```bash
# Filter error logs
grep "ERROR" /var/log/swubs/app.log

# Check specific request
grep "req_123e4567" /var/log/swubs/app.log

# Monitor real-time logs
tail -f /var/log/swubs/app.log | jq '.'
```

## Scaling Considerations

### Horizontal Scaling

- Multiple application instances
- Load balancer configuration
- Session management (stateless design)

### Vertical Scaling

- CPU and memory optimization
- Database performance tuning
- Connection pool sizing

### Auto-scaling

- CPU-based scaling rules
- Memory-based scaling rules
- Custom metrics scaling

## Support and Maintenance

### Regular Maintenance

- Security updates
- Dependency updates
- Performance monitoring
- Log rotation
- Certificate renewal

### Emergency Procedures

- Incident response plan
- Rollback procedures
- Communication protocols
- Escalation procedures

For additional support, contact: support@swubs.app