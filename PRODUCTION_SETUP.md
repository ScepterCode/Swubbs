# Swubs Production Setup Guide

This guide provides comprehensive instructions for setting up the Swubs application in a production environment.

## Overview

The production setup includes:
- Production environment configuration
- Supabase database setup with scaling
- Environment variables and secrets management
- CDN configuration for frontend assets
- Monitoring and logging infrastructure
- Backup and disaster recovery
- Security hardening

## Prerequisites

Before starting the production setup, ensure you have:

- [ ] Supabase account with a production project
- [ ] Domain name and SSL certificates
- [ ] Cloud hosting account (Heroku, Railway, Vercel, etc.)
- [ ] Twilio account for SMS services
- [ ] Email service for notifications
- [ ] Monitoring service accounts (Sentry, etc.)

## Step 1: Environment Configuration

### 1.1 Generate Secure Secrets

Run the production setup script to generate secure secrets:

```bash
# On Linux/macOS
./scripts/setup-production.sh

# On Windows
powershell -ExecutionPolicy Bypass -File scripts/setup-production.ps1
```

This will create:
- `.env.production` - Backend environment variables
- `frontend/.env.production` - Frontend environment variables
- `.secrets/` directory with generated keys

### 1.2 Configure Environment Variables

Update the generated `.env.production` file with your actual service credentials:

```bash
# Required Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_service_key_here
SUPABASE_ANON_KEY=your_anon_key_here

# Required SMS Configuration
TWILIO_ACCOUNT_SID=your_twilio_sid_here
TWILIO_AUTH_TOKEN=your_twilio_token_here
TWILIO_PHONE_NUMBER=your_twilio_number_here

# Optional Services
SENTRY_DSN=your_sentry_dsn_here
CRYPTO_API_KEY=your_crypto_api_key_here
```

### 1.3 Frontend Environment Variables

Update `frontend/.env.production`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key_here
VITE_API_URL=https://api.swubs.app
```

## Step 2: Supabase Production Setup

### 2.1 Create Production Project

1. Log in to [Supabase Dashboard](https://app.supabase.com)
2. Create a new project for production
3. Choose a strong database password
4. Select the appropriate region (closest to your users)

### 2.2 Deploy Database Schema

Run the Supabase setup script:

```bash
# On Linux/macOS
./scripts/setup-supabase-production.sh

# On Windows - follow manual steps below
```

Manual steps for Windows:

1. Install Supabase CLI:
   ```bash
   npm install -g supabase
   ```

2. Login to Supabase:
   ```bash
   supabase login
   ```

3. Link your project:
   ```bash
   supabase link --project-ref your-project-ref
   ```

4. Deploy migrations:
   ```bash
   supabase db push
   ```

### 2.3 Configure Production Settings

In the Supabase dashboard:

1. **Authentication Settings**:
   - Enable phone authentication
   - Configure SMS provider (Twilio)
   - Set JWT expiry to 1 hour
   - Configure redirect URLs

2. **Database Settings**:
   - Enable connection pooling
   - Set up read replicas (if needed)
   - Configure backup schedules

3. **Storage Settings**:
   - Create buckets: `product-images`, `avatars`, `documents`
   - Configure file size limits
   - Set up CDN integration

4. **API Settings**:
   - Configure CORS origins
   - Set rate limiting
   - Enable API analytics

## Step 3: Database Scaling Configuration

### 3.1 Connection Pooling

Configure connection pooling in Supabase:

```sql
-- Set connection pool size
ALTER SYSTEM SET max_connections = 200;
ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';

-- Enable query monitoring
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
```

### 3.2 Database Optimization

```sql
-- Create indexes for performance
CREATE INDEX CONCURRENTLY idx_transactions_user_created 
ON transactions(from_user_id, created_at DESC);

CREATE INDEX CONCURRENTLY idx_balances_user_updated 
ON balances(user_id, updated_at DESC);

CREATE INDEX CONCURRENTLY idx_escrows_status_expires 
ON escrows(status, expires_at) WHERE status = 'locked';

-- Optimize queries
ANALYZE;
```

### 3.3 Backup Configuration

Set up automated backups:

1. **Point-in-time Recovery**: Enable in Supabase dashboard
2. **Daily Backups**: Configure automated daily backups
3. **Backup Retention**: Set to 30 days minimum
4. **Cross-region Backup**: Enable for disaster recovery

## Step 4: CDN and Asset Configuration

### 4.1 Frontend Asset CDN

Configure CDN for frontend assets:

1. **Vercel**: Automatic CDN with deployment
2. **Netlify**: Built-in CDN with edge locations
3. **CloudFlare**: Custom CDN setup

### 4.2 Image Optimization

Configure image optimization:

```typescript
// vite.config.production.ts
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name.split('.');
          const ext = info[info.length - 1];
          if (/png|jpe?g|svg|gif|tiff|bmp|ico/i.test(ext)) {
            return `images/[name]-[hash][extname]`;
          }
          return `assets/[name]-[hash][extname]`;
        }
      }
    }
  }
});
```

### 4.3 Caching Strategy

Configure caching headers:

```nginx
# Static assets
location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}

# API responses
location /api/ {
    add_header Cache-Control "no-cache, no-store, must-revalidate";
}
```

## Step 5: Monitoring and Logging Infrastructure

### 5.1 Application Monitoring

Set up comprehensive monitoring:

1. **Sentry for Error Tracking**:
   ```bash
   # Backend
   pip install sentry-sdk[fastapi]
   
   # Frontend
   npm install @sentry/react @sentry/tracing
   ```

2. **Prometheus for Metrics**:
   ```yaml
   # docker-compose.monitoring.yml
   version: '3.8'
   services:
     prometheus:
       image: prom/prometheus:latest
       ports:
         - "9090:9090"
       volumes:
         - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml
   ```

3. **Grafana for Visualization**:
   ```yaml
   grafana:
     image: grafana/grafana:latest
     ports:
       - "3001:3000"
     environment:
       - GF_SECURITY_ADMIN_PASSWORD=secure_password
   ```

### 5.2 Log Aggregation

Set up centralized logging:

1. **Loki + Promtail**:
   ```yaml
   loki:
     image: grafana/loki:latest
     ports:
       - "3100:3100"
   
   promtail:
     image: grafana/promtail:latest
     volumes:
       - /var/log:/var/log:ro
   ```

2. **Log Rotation**:
   ```bash
   # /etc/logrotate.d/swubs
   /var/log/swubs/*.log {
       daily
       rotate 30
       compress
       delaycompress
       missingok
       notifempty
       create 644 swubs swubs
   }
   ```

### 5.3 Alerting

Configure alerts for critical metrics:

```yaml
# monitoring/alert_rules.yml
groups:
  - name: swubs_alerts
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.1
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
      
      - alert: DatabaseConnectionFailure
        expr: up{job="postgres"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Database connection failure"
```

## Step 6: Security Hardening

### 6.1 SSL/TLS Configuration

1. **Obtain SSL Certificates**:
   ```bash
   # Using Let's Encrypt
   certbot --nginx -d swubs.app -d api.swubs.app
   ```

2. **Configure HTTPS Redirect**:
   ```nginx
   server {
       listen 80;
       server_name swubs.app api.swubs.app;
       return 301 https://$server_name$request_uri;
   }
   ```

### 6.2 Security Headers

Configure security headers:

```python
# backend/app/core/security.py
SECURITY_HEADERS = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Referrer-Policy": "strict-origin-when-cross-origin"
}
```

### 6.3 Rate Limiting

Configure rate limiting:

```python
# backend/app/core/rate_limiting.py
RATE_LIMITS = {
    "auth": "5/minute",
    "api": "60/minute",
    "transfers": "10/minute"
}
```

## Step 7: Deployment Validation

### 7.1 Pre-deployment Checks

Run the validation script:

```bash
python scripts/validate-production.py
```

This checks:
- Environment variables
- Database connectivity
- External service connectivity
- Security configuration
- Performance metrics
- SSL certificates

### 7.2 Health Checks

Configure health check endpoints:

```python
# backend/app/api/health.py
@router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

@router.get("/health/ready")
async def readiness_check():
    # Check database, external services
    return {"status": "ready"}

@router.get("/health/live")
async def liveness_check():
    return {"status": "alive"}
```

### 7.3 Load Testing

Perform load testing before deployment:

```bash
# Using Apache Bench
ab -n 1000 -c 10 https://api.swubs.app/api/v1/health

# Using Artillery
artillery quick --count 100 --num 10 https://api.swubs.app/api/v1/health
```

## Step 8: Backup and Disaster Recovery

### 8.1 Database Backups

Configure automated backups:

```bash
#!/bin/bash
# scripts/backup/backup-database.sh

BACKUP_DIR="/var/backups/swubs"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="swubs_backup_${TIMESTAMP}.sql"

# Create backup
supabase db dump --file "$BACKUP_DIR/$BACKUP_FILE"

# Compress and upload to cloud storage
gzip "$BACKUP_DIR/$BACKUP_FILE"
aws s3 cp "$BACKUP_DIR/${BACKUP_FILE}.gz" "s3://swubs-backups/"
```

### 8.2 Application Backups

Backup application code and configuration:

```bash
#!/bin/bash
# scripts/backup/backup-app.sh

# Backup environment files
tar -czf "app-config-$(date +%Y%m%d).tar.gz" \
    .env.production \
    frontend/.env.production \
    nginx/ \
    monitoring/

# Upload to cloud storage
aws s3 cp "app-config-$(date +%Y%m%d).tar.gz" "s3://swubs-backups/config/"
```

### 8.3 Disaster Recovery Plan

1. **RTO (Recovery Time Objective)**: 15 minutes
2. **RPO (Recovery Point Objective)**: 5 minutes
3. **Backup Frequency**: Continuous (Supabase) + Daily (Application)
4. **Testing Frequency**: Monthly disaster recovery drills

## Step 9: Performance Optimization

### 9.1 Database Optimization

```sql
-- Optimize frequently used queries
CREATE INDEX CONCURRENTLY idx_transactions_composite 
ON transactions(from_user_id, status, created_at DESC);

-- Partition large tables
CREATE TABLE transactions_2024 PARTITION OF transactions
FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');

-- Update statistics
ANALYZE;
```

### 9.2 Application Optimization

```python
# backend/app/core/config.py
class ProductionSettings(BaseSettings):
    # Connection pooling
    DATABASE_POOL_SIZE: int = 20
    DATABASE_MAX_OVERFLOW: int = 30
    
    # Caching
    REDIS_URL: str = "redis://localhost:6379/0"
    CACHE_TTL: int = 3600
    
    # Performance
    WORKER_CONNECTIONS: int = 1000
    MAX_FILE_SIZE: int = 10 * 1024 * 1024  # 10MB
```

### 9.3 Frontend Optimization

```typescript
// frontend/vite.config.production.ts
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          router: ['react-router-dom'],
          ui: ['@headlessui/react'],
          supabase: ['@supabase/supabase-js']
        }
      }
    }
  }
});
```

## Step 10: Go-Live Checklist

### Pre-deployment Checklist

- [ ] All environment variables configured
- [ ] Database migrations deployed
- [ ] SSL certificates installed
- [ ] DNS records configured
- [ ] Monitoring and alerting set up
- [ ] Backup systems configured
- [ ] Load testing completed
- [ ] Security scan passed
- [ ] Performance benchmarks met

### Deployment Checklist

- [ ] Deploy backend to production
- [ ] Deploy frontend to CDN
- [ ] Verify health checks
- [ ] Test critical user flows
- [ ] Monitor error rates
- [ ] Check performance metrics
- [ ] Verify backup systems
- [ ] Update DNS if needed

### Post-deployment Checklist

- [ ] Monitor application metrics
- [ ] Check error logs
- [ ] Verify external integrations
- [ ] Test user registration flow
- [ ] Test payment processing
- [ ] Monitor database performance
- [ ] Check backup completion
- [ ] Update documentation

## Troubleshooting

### Common Issues

1. **Database Connection Errors**:
   - Check Supabase service status
   - Verify connection strings
   - Check firewall rules

2. **SSL Certificate Issues**:
   - Verify certificate validity
   - Check DNS configuration
   - Ensure proper certificate chain

3. **High Memory Usage**:
   - Check for memory leaks
   - Optimize database queries
   - Review connection pooling

4. **Slow Response Times**:
   - Check database query performance
   - Review API endpoint efficiency
   - Verify CDN configuration

### Emergency Procedures

1. **Service Outage**:
   - Check health endpoints
   - Review error logs
   - Implement rollback if needed

2. **Database Issues**:
   - Check Supabase dashboard
   - Review connection pool status
   - Consider read replica failover

3. **Security Incident**:
   - Rotate compromised keys
   - Review access logs
   - Implement additional security measures

## Support and Maintenance

### Regular Maintenance Tasks

- [ ] Weekly security updates
- [ ] Monthly performance reviews
- [ ] Quarterly disaster recovery tests
- [ ] Annual security audits

### Monitoring Dashboards

- Application Performance: `https://monitoring.swubs.app`
- Error Tracking: `https://sentry.io/swubs`
- Database Metrics: `https://app.supabase.com/project/your-project`
- Uptime Monitoring: `https://uptime.swubs.app`

### Contact Information

- **Technical Support**: tech@swubs.app
- **Security Issues**: security@swubs.app
- **Emergency Contact**: +234-800-SWUBS-911

---

This production setup guide ensures a robust, scalable, and secure deployment of the Swubs application. Follow each step carefully and test thoroughly before going live.