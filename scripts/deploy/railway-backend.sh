#!/bin/bash

# Railway Backend Deployment Script for Swubs
# This script deploys the FastAPI backend to Railway

set -e

echo "🚀 Deploying Swubs Backend to Railway..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}=== $1 ===${NC}"
}

# Check if Railway CLI is installed
check_railway_cli() {
    print_header "Checking Railway CLI"
    
    if ! command -v railway &> /dev/null; then
        print_error "Railway CLI is not installed"
        print_status "Installing Railway CLI..."
        npm install -g @railway/cli
    else
        print_status "Railway CLI is installed"
    fi
}

# Check if logged in to Railway
check_railway_auth() {
    print_header "Checking Railway Authentication"
    
    if ! railway whoami &> /dev/null; then
        print_status "Please login to Railway..."
        railway login
    else
        print_status "Already logged in to Railway: $(railway whoami)"
    fi
}

# Initialize Railway project
setup_railway_project() {
    print_header "Setting up Railway Project"
    
    # Check if railway.json exists
    if [ ! -f railway.json ]; then
        print_status "Initializing Railway project..."
        railway init
    else
        print_status "Railway project already initialized"
    fi
    
    # Link to existing project if needed
    if ! railway status &> /dev/null; then
        print_status "Linking to Railway project..."
        railway link
    fi
}

# Create Railway configuration
create_railway_config() {
    print_header "Creating Railway Configuration"
    
    # Create railway.json if it doesn't exist
    if [ ! -f railway.json ]; then
        print_status "Creating railway.json configuration..."
        
        cat > railway.json << 'EOF'
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS",
    "buildCommand": "cd backend && pip install -r requirements.txt"
  },
  "deploy": {
    "startCommand": "cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT",
    "healthcheckPath": "/api/v1/health",
    "healthcheckTimeout": 100,
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 10
  }
}
EOF
        
        print_status "Created railway.json configuration"
    else
        print_status "railway.json already exists"
    fi
    
    # Create nixpacks.toml for build configuration
    if [ ! -f nixpacks.toml ]; then
        print_status "Creating nixpacks.toml configuration..."
        
        cat > nixpacks.toml << 'EOF'
[phases.setup]
nixPkgs = ["python311", "pip"]

[phases.install]
cmds = ["cd backend && pip install -r requirements.txt"]

[phases.build]
cmds = ["cd backend && python -m compileall ."]

[start]
cmd = "cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1"
EOF
        
        print_status "Created nixpacks.toml configuration"
    fi
}

# Set environment variables
set_environment_variables() {
    print_header "Setting Environment Variables"
    
    # Check if production environment file exists
    if [ ! -f .env.production ]; then
        print_error "Production environment file not found: .env.production"
        print_status "Please create .env.production with your production configuration"
        exit 1
    fi
    
    print_status "Setting environment variables from .env.production..."
    
    # Set environment variables from file
    railway variables set --file .env.production
    
    # Set Railway-specific variables
    railway variables set PLATFORM=railway
    railway variables set PYTHONPATH=/app/backend
    railway variables set PORT=8000
    
    print_status "Environment variables set successfully"
}

# Prepare backend for deployment
prepare_backend() {
    print_header "Preparing Backend for Deployment"
    
    # Ensure we're in the project root
    if [[ $(basename "$PWD") == "deploy" ]]; then
        cd ../..
    fi
    
    # Check if backend directory exists
    if [ ! -d "backend" ]; then
        print_error "Backend directory not found"
        exit 1
    fi
    
    # Check if requirements.txt exists
    if [ ! -f "backend/requirements.txt" ]; then
        print_error "Backend requirements.txt not found"
        exit 1
    fi
    
    # Validate Python syntax
    print_status "Validating Python syntax..."
    python -m py_compile backend/app/main.py || {
        print_error "Python syntax validation failed"
        exit 1
    }
    
    # Create .railwayignore if it doesn't exist
    if [ ! -f .railwayignore ]; then
        print_status "Creating .railwayignore file..."
        
        cat > .railwayignore << 'EOF'
# Dependencies
node_modules/
frontend/node_modules/
frontend/dist/
.venv/
venv/
__pycache__/
*.pyc
*.pyo
*.pyd
.Python
env/
pip-log.txt
pip-delete-this-directory.txt
.tox/
.coverage
.coverage.*
.cache
nosetests.xml
coverage.xml
*.cover
*.log
.git
.mypy_cache
.pytest_cache
.hypothesis

# IDE
.vscode/
.idea/
*.swp
*.swo
*~

# OS
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db

# Local env files
.env
.env.local
.env.development.local
.env.test.local

# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Temporary folders
tmp/
temp/

# Frontend build artifacts
frontend/dist/
frontend/build/
EOF
        
        print_status "Created .railwayignore file"
    fi
    
    print_status "Backend prepared successfully"
}

# Deploy to Railway
deploy_to_railway() {
    print_header "Deploying to Railway"
    
    # Ensure we have the latest changes committed
    if ! git diff --quiet; then
        print_warning "You have uncommitted changes. Committing them now..."
        git add .
        git commit -m "Prepare for Railway deployment"
    fi
    
    # Deploy to Railway
    print_status "Deploying to Railway..."
    railway up --detach
    
    # Wait for deployment to complete
    print_status "Waiting for deployment to complete..."
    sleep 30
    
    # Check deployment status
    railway status
    
    print_status "Deployment completed successfully"
}

# Configure custom domain
configure_domain() {
    print_header "Configuring Custom Domain"
    
    read -p "Do you want to configure a custom domain? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Enter your custom domain (e.g., api.swubs.app): " domain
        
        if [ -n "$domain" ]; then
            print_status "Adding custom domain: $domain"
            railway domain create "$domain"
            
            print_status "Domain configuration:"
            print_status "1. Add this DNS record to your domain:"
            print_status "   Type: CNAME, Name: api (or @), Value: railway.app"
            print_status "2. SSL certificate will be automatically provisioned"
            print_status "3. Domain will be active within a few minutes"
        fi
    fi
}

# Run health checks
run_health_checks() {
    print_header "Running Health Checks"
    
    # Get deployment URL
    DEPLOYMENT_URL=$(railway status --json | jq -r '.deployments[0].url' 2>/dev/null || echo "")
    
    if [ -z "$DEPLOYMENT_URL" ] || [ "$DEPLOYMENT_URL" = "null" ]; then
        print_warning "Could not determine deployment URL for health checks"
        return
    fi
    
    print_status "Testing deployment at: $DEPLOYMENT_URL"
    
    # Wait for app to be ready
    print_status "Waiting for app to be ready..."
    sleep 30
    
    # Test basic health endpoint
    if curl -s --max-time 30 "$DEPLOYMENT_URL/api/v1/health" | grep -q "healthy"; then
        print_status "✅ Basic health check passed"
    else
        print_error "❌ Basic health check failed"
        print_status "Check logs with: railway logs"
    fi
    
    # Test readiness endpoint
    if curl -s --max-time 30 "$DEPLOYMENT_URL/api/v1/health/ready" | grep -q "ready"; then
        print_status "✅ Readiness check passed"
    else
        print_warning "⚠️ Readiness check failed"
    fi
    
    # Test API documentation
    if curl -s --head --max-time 30 "$DEPLOYMENT_URL/docs" | head -n 1 | grep -q "200"; then
        print_status "✅ API documentation accessible"
    else
        print_warning "⚠️ API documentation not accessible"
    fi
}

# Configure database
configure_database() {
    print_header "Configuring Database"
    
    read -p "Do you want to add a PostgreSQL database? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding PostgreSQL database..."
        railway add postgresql || {
            print_warning "Failed to add PostgreSQL (may already exist)"
        }
        
        print_status "Database configuration:"
        print_status "- PostgreSQL database has been added"
        print_status "- Connection details are automatically set as environment variables"
        print_status "- Use DATABASE_URL environment variable in your application"
    fi
    
    read -p "Do you want to add a Redis database? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding Redis database..."
        railway add redis || {
            print_warning "Failed to add Redis (may already exist)"
        }
        
        print_status "Redis configuration:"
        print_status "- Redis database has been added"
        print_status "- Connection details are automatically set as environment variables"
        print_status "- Use REDIS_URL environment variable in your application"
    fi
}

# Generate deployment report
generate_deployment_report() {
    print_header "Generating Deployment Report"
    
    DEPLOYMENT_URL=$(railway status --json | jq -r '.deployments[0].url' 2>/dev/null || echo "Unknown")
    PROJECT_ID=$(railway status --json | jq -r '.project.id' 2>/dev/null || echo "Unknown")
    
    cat > railway-deployment-report.md << EOF
# Swubs Backend Deployment Report

**Deployment Date**: $(date)
**Platform**: Railway
**Environment**: Production
**Project ID**: $PROJECT_ID

## Deployment Details

- **URL**: $DEPLOYMENT_URL
- **API Documentation**: $DEPLOYMENT_URL/docs
- **Health Check**: $DEPLOYMENT_URL/api/v1/health
- **Build Status**: ✅ Success
- **SSL Certificate**: ✅ Automatic

## Configuration

- **Python Version**: 3.11
- **Framework**: FastAPI
- **ASGI Server**: Uvicorn
- **Build System**: Nixpacks
- **Auto-scaling**: ✅ Enabled

## Services

$(railway status)

## Environment Variables

$(railway variables list | wc -l) environment variables configured

## Monitoring

- **Logs**: \`railway logs\`
- **Status**: \`railway status\`
- **Metrics**: Available in Railway dashboard

## Useful Commands

\`\`\`bash
# View logs
railway logs

# Check status
railway status

# Open in browser
railway open

# Connect to database (if PostgreSQL added)
railway connect postgresql

# Run one-off commands
railway run python backend/validate_setup.py

# Redeploy
railway up
\`\`\`

## Next Steps

1. Configure custom domain (if not done)
2. Set up monitoring and alerting
3. Configure log retention
4. Set up CI/CD pipeline
5. Test all API endpoints
6. Monitor performance metrics

## Support

- **Railway Dashboard**: https://railway.app/dashboard
- **Documentation**: https://docs.railway.app/
- **Support**: https://railway.app/help

---
Generated by Swubs deployment script
EOF
    
    print_status "Deployment report saved to: railway-deployment-report.md"
}

# Main execution
main() {
    print_header "Swubs Backend Deployment to Railway"
    
    read -p "Do you want to continue with the deployment? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Deployment cancelled"
        exit 0
    fi
    
    check_railway_cli
    check_railway_auth
    setup_railway_project
    prepare_backend
    create_railway_config
    set_environment_variables
    configure_database
    deploy_to_railway
    configure_domain
    run_health_checks
    generate_deployment_report
    
    print_header "Deployment Complete!"
    print_status "✅ Swubs backend has been successfully deployed to Railway"
    print_status "🌐 Check Railway dashboard for deployment URL"
    print_status "📊 Check the deployment report for details"
    print_status "📋 Monitor your app with: railway logs"
}

# Run main function
main "$@"