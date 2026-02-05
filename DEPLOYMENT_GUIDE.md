# Swubs Deployment Guide

This guide provides step-by-step instructions for deploying the Swubs application to production environments.

## Overview

The Swubs application consists of:
- **Frontend**: React PWA deployed to Vercel/Netlify
- **Backend**: FastAPI application deployed to Heroku/Railway
- **Database**: Supabase PostgreSQL with real-time features
- **Monitoring**: Comprehensive monitoring and alerting setup

## Prerequisites

Before deploying, ensure you have:

- [ ] Completed production environment setup (see `PRODUCTION_SETUP.md`)
- [ ] All required accounts and API keys
- [ ] Domain names and SSL certificates
- [ ] CI/CD secrets configured

## Deployment Options

### Option 1: Automated CI/CD Deployment (Recommended)

The automated deployment uses GitHub Actions to deploy both frontend and backend.

#### Setup CI/CD Secrets

Configure the following secrets in your GitHub repository:

```bash
# Frontend (Vercel)
VERCEL_TOKEN=your_vercel_token
VERCEL_ORG_ID=your_org_id
VERCEL_PROJECT_ID=your_project_id

# Backend (Heroku)
HEROKU_API_KEY=your_heroku_api_key
HEROKU_APP_NAME=your_app_name
HEROKU_EMAIL=your_email

# Or Backend (Railway)
RAILWAY_TOKEN=your_railway_token
RAILWAY_PROJECT_ID=your_project_id

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_service_key
SUPABASE_ANON_KEY=your_anon_key

# Security Keys
JWT_SECRET_KEY=your_jwt_secret
CSRF_SECRET_KEY=your_csrf_secret
ENCRYPTION_KEY=your_encryption_key

# External Services
TWILIO_ACCOUNT_SID=your_twilio_sid
TWILIO_AUTH_TOKEN=your_twilio_token
TWILIO_PHONE_NUMBER=your_twilio_number

# Monitoring
SENTRY_DSN=your_sentry_dsn

# Deployment URLs
FRONTEND_URL=https://swubs.app
BACKEND_URL=https://api.swubs.app

# Notifications
SLACK_WEBHOOK=your_slack_webhook
NOTIFICATION_EMAIL=admin@swubs.app
EMAIL_USERNAME=your_email
EMAIL_PASSWORD=your_email_password

# Platform Selection
DEPLOY_PLATFORM=heroku  # or 'railway'
```

#### Trigger Deployment

1. **Automatic Deployment**: Push to `main` branch
   ```bash
   git push origin main
   ```

2. **Manual Deployment**: Use GitHub Actions workflow dispatch
   - Go to Actions tab in GitHub
   - Select "Production Deployment" workflow
   - Click "Run workflow"
   - Choose deployment options

### Option 2: Manual Deployment Scripts

Use the provided deployment scripts for manual deployment.

#### Deploy Frontend to Vercel

```bash
# Make script executable (Linux/macOS)
chmod +x scripts/deploy/vercel-frontend.sh

# Run deployment script
./scripts/deploy/vercel-frontend.sh

# On Windows
powershell -ExecutionPolicy Bypass -File scripts/deploy/vercel-frontend.ps1
```

#### Deploy Backend to Heroku

```bash
# Make script executable (Linux/macOS)
chmod +x scripts/deploy/heroku-backend.sh

# Run deployment script
./scripts/deploy/heroku-backend.sh swubs-api us

# On Windows
powershell -ExecutionPolicy Bypass -File scripts/deploy/heroku-backend.ps1
```

#### Deploy Backend to Railway

```bash
# Make script executable (Linux/macOS)
chmod +x scripts/deploy/railway-backend.sh

# Run deployment script
./scripts/deploy/railway-backend.sh

# On Windows
powershell -ExecutionPolicy Bypass -File scripts/deploy/railway-backend.ps1
```

## Platform-Specific Instructions

### Vercel Frontend Deployment

#### Prerequisites
- Vercel account
- Vercel CLI installed: `npm install -g vercel`

#### Configuration Files
- `frontend/vercel.json` - Vercel configuration
- `frontend/.env.production` - Production environment variables

#### Deployment Steps
1. Login to Vercel: `vercel login`
2. Navigate to frontend directory: `cd frontend`
3. Deploy: `vercel --prod`

#### Custom Domain Setup
1. Add domain in Vercel dashboard
2. Configure DNS records:
   ```
   Type: CNAME, Name: @, Value: cname.vercel-dns.com
   Type: CNAME, Name: www, Value: cname.vercel-dns.com
   ```

### Heroku Backend Deployment

#### Prerequisites
- Heroku account
- Heroku CLI installed

#### Configuration Files
- `Procfile` - Process configuration
- `runtime.txt` - Python version
- `requirements.txt` - Python dependencies

#### Deployment Steps
1. Login to Heroku: `heroku login`
2. Create app: `heroku create swubs-api`
3. Set environment variables: `heroku config:set KEY=value`
4. Deploy: `git push heroku main`

#### Add-ons Setup
```bash
# PostgreSQL (optional, if not using Supabase exclusively)
heroku addons:create heroku-postgresql:mini

# Redis for caching
heroku addons:create heroku-redis:mini

# Logging
heroku addons:create papertrail:choklad

# Monitoring
heroku addons:create newrelic:wayne
```

### Railway Backend Deployment

#### Prerequisites
- Railway account
- Railway CLI installed: `npm install -g @railway/cli`

#### Configuration Files
- `railway.json` - Railway configuration
- `nixpacks.toml` - Build configuration

#### Deployment Steps
1. Login to Railway: `railway login`
2. Initialize project: `railway init`
3. Set environment variables: `railway variables set KEY=value`
4. Deploy: `railway up`

#### Database Setup
```bash
# Add PostgreSQL
railway add postgresql

# Add Redis
railway add redis
```

## Domain and SSL Configuration

### DNS Configuration

#### For Vercel (Frontend)
```
Type: CNAME, Name: @, Value: cname.vercel-dns.com
Type: CNAME, Name: www, Value: cname.vercel-dns.com
```

#### For Heroku (Backend)
```
Type: CNAME, Name: api, Value: your-app.herokuapp.com
```

#### For Railway (Backend)
```
Type: CNAME, Name: api, Value: railway.app
```

### SSL Certificates

All platforms provide automatic SSL certificates:
- **Vercel**: Automatic Let's Encrypt certificates
- **Heroku**: Automatic SSL with custom domains
- **Railway**: Automatic SSL certificates

## Environment Variables

### Frontend Environment Variables

```bash
# Application
VITE_APP_ENV=production
VITE_APP_URL=https://swubs.app
VITE_API_URL=https://api.swubs.app

# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key

# Features
VITE_ENABLE_CRYPTO=true
VITE_ENABLE_REFERRALS=true
VITE_ENABLE_MARKETPLACE=true

# Monitoring
VITE_SENTRY_DSN=your_sentry_dsn
```

### Backend Environment Variables

```bash
# Environment
ENVIRONMENT=production
PYTHONPATH=/app

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_service_key

# Security
JWT_SECRET_KEY=your_jwt_secret
CSRF_SECRET_KEY=your_csrf_secret
ENCRYPTION_KEY=your_encryption_key

# External Services
TWILIO_ACCOUNT_SID=your_twilio_sid
TWILIO_AUTH_TOKEN=your_twilio_token
TWILIO_PHONE_NUMBER=your_twilio_number

# Monitoring
SENTRY_DSN=your_sentry_dsn
LOG_LEVEL=INFO
```

## Post-Deployment Validation

### Automated Validation

Run the validation script:
```bash
python scripts/validate-production.py
```

### Manual Validation Checklist

#### Frontend Validation
- [ ] Application loads at production URL
- [ ] PWA install prompt appears
- [ ] Service worker is registered
- [ ] All pages load correctly
- [ ] Authentication flow works
- [ ] API calls succeed

#### Backend Validation
- [ ] Health endpoints respond correctly
  - `GET /api/v1/health` returns 200
  - `GET /api/v1/health/ready` returns 200
  - `GET /api/v1/health/live` returns 200
- [ ] API documentation accessible at `/docs`
- [ ] Database connectivity working
- [ ] External services responding
- [ ] Security headers present

#### Integration Validation
- [ ] User registration works
- [ ] SMS verification works
- [ ] Wallet operations work
- [ ] Real-time updates work
- [ ] File uploads work
- [ ] Payment processing works

## Monitoring and Alerting

### Application Monitoring

#### Sentry Error Tracking
1. Create Sentry project
2. Configure DSN in environment variables
3. Monitor error rates and performance

#### Performance Monitoring
- **Frontend**: Lighthouse CI, Web Vitals
- **Backend**: Response times, throughput
- **Database**: Query performance, connection pool

### Infrastructure Monitoring

#### Vercel
- Built-in analytics and performance monitoring
- Function execution metrics
- Bandwidth and request metrics

#### Heroku
- Heroku Metrics for dyno performance
- Add-on monitoring (Postgres, Redis)
- Log aggregation with Papertrail

#### Railway
- Built-in metrics dashboard
- Resource usage monitoring
- Deployment history

### Alerting Setup

Configure alerts for:
- High error rates (>5%)
- Slow response times (>2s)
- Database connection failures
- External service failures
- High resource usage (>80%)

## Backup and Disaster Recovery

### Database Backups

#### Supabase
- Automatic daily backups
- Point-in-time recovery
- Cross-region replication

#### Manual Backups
```bash
# Create backup
supabase db dump --file backup.sql

# Restore backup
supabase db reset --file backup.sql
```

### Application Backups

#### Configuration Backup
```bash
# Backup environment variables
heroku config -a swubs-api > heroku-config.txt
railway variables list > railway-config.txt

# Backup deployment configuration
tar -czf deployment-backup.tar.gz \
  .github/ \
  scripts/ \
  Procfile \
  railway.json \
  vercel.json
```

### Disaster Recovery Plan

1. **RTO (Recovery Time Objective)**: 15 minutes
2. **RPO (Recovery Point Objective)**: 5 minutes

#### Recovery Steps
1. Assess the scope of the outage
2. Check service status pages
3. Review error logs and metrics
4. Implement rollback if necessary
5. Restore from backups if needed
6. Verify system functionality
7. Communicate status to users

## Performance Optimization

### Frontend Optimization

#### Build Optimization
- Code splitting and lazy loading
- Tree shaking and dead code elimination
- Asset optimization and compression
- CDN configuration

#### Runtime Optimization
- Service worker caching
- Offline functionality
- Progressive loading
- Image optimization

### Backend Optimization

#### Application Optimization
- Database query optimization
- Connection pooling
- Caching strategies
- Async processing

#### Infrastructure Optimization
- Auto-scaling configuration
- Load balancing
- CDN for static assets
- Database read replicas

## Security Considerations

### Application Security

#### Frontend Security
- Content Security Policy (CSP)
- Secure authentication flow
- Input validation and sanitization
- XSS protection

#### Backend Security
- JWT token security
- Rate limiting
- Input validation
- SQL injection prevention
- CORS configuration

### Infrastructure Security

#### Network Security
- HTTPS enforcement
- Security headers
- Firewall configuration
- VPN access for sensitive operations

#### Access Control
- Principle of least privilege
- Multi-factor authentication
- Regular access reviews
- Audit logging

## Troubleshooting

### Common Issues

#### Deployment Failures
1. **Build Failures**
   - Check build logs
   - Verify dependencies
   - Check environment variables

2. **Runtime Errors**
   - Check application logs
   - Verify database connectivity
   - Check external service status

3. **Performance Issues**
   - Monitor resource usage
   - Check database performance
   - Review API response times

#### Resolution Steps
1. Check service status pages
2. Review application logs
3. Verify configuration
4. Test in staging environment
5. Implement fix and redeploy

### Support Contacts

- **Technical Issues**: tech@swubs.app
- **Security Issues**: security@swubs.app
- **Emergency**: +234-800-SWUBS-911

## Maintenance Schedule

### Regular Maintenance

#### Weekly
- [ ] Security updates
- [ ] Dependency updates
- [ ] Performance review
- [ ] Backup verification

#### Monthly
- [ ] Disaster recovery test
- [ ] Security audit
- [ ] Performance optimization
- [ ] Cost optimization review

#### Quarterly
- [ ] Full security assessment
- [ ] Architecture review
- [ ] Capacity planning
- [ ] Business continuity test

---

This deployment guide ensures a successful and secure production deployment of the Swubs application. Follow the steps carefully and test thoroughly before going live.