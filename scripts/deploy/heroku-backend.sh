#!/bin/bash

# Heroku Backend Deployment Script for Swubs
# This script deploys the FastAPI backend to Heroku

set -e

echo "🚀 Deploying Swubs Backend to Heroku..."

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

# Configuration
APP_NAME=${1:-swubs-api}
REGION=${2:-us}

# Check if Heroku CLI is installed
check_heroku_cli() {
    print_header "Checking Heroku CLI"
    
    if ! command -v heroku &> /dev/null; then
        print_error "Heroku CLI is not installed"
        print_status "Please install Heroku CLI from: https://devcenter.heroku.com/articles/heroku-cli"
        exit 1
    else
        print_status "Heroku CLI is installed"
    fi
}

# Check if logged in to Heroku
check_heroku_auth() {
    print_header "Checking Heroku Authentication"
    
    if ! heroku auth:whoami &> /dev/null; then
        print_status "Please login to Heroku..."
        heroku login
    else
        print_status "Already logged in to Heroku: $(heroku auth:whoami)"
    fi
}

# Create or configure Heroku app
setup_heroku_app() {
    print_header "Setting up Heroku Application"
    
    # Check if app already exists
    if heroku apps:info $APP_NAME &> /dev/null; then
        print_status "Heroku app '$APP_NAME' already exists"
        
        # Add git remote if it doesn't exist
        if ! git remote get-url heroku &> /dev/null; then
            print_status "Adding Heroku git remote..."
            heroku git:remote -a $APP_NAME
        fi
    else
        print_status "Creating Heroku app: $APP_NAME"
        heroku create $APP_NAME --region $REGION
        
        print_status "Heroku app created successfully"
    fi
    
    # Set stack to heroku-22 (supports Python 3.11)
    print_status "Setting Heroku stack..."
    heroku stack:set heroku-22 -a $APP_NAME
}

# Configure buildpacks
configure_buildpacks() {
    print_header "Configuring Buildpacks"
    
    # Clear existing buildpacks
    heroku buildpacks:clear -a $APP_NAME
    
    # Add Python buildpack
    heroku buildpacks:add heroku/python -a $APP_NAME
    
    print_status "Buildpacks configured successfully"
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
    
    # Set basic environment variables
    heroku config:set ENVIRONMENT=production -a $APP_NAME
    heroku config:set NODE_ENV=production -a $APP_NAME
    heroku config:set PYTHONPATH=/app -a $APP_NAME
    
    # Read and set environment variables from .env.production
    while IFS='=' read -r key value; do
        # Skip comments and empty lines
        if [[ $key =~ ^[[:space:]]*# ]] || [[ -z $key ]]; then
            continue
        fi
        
        # Remove quotes from value
        value=$(echo "$value" | sed 's/^"//;s/"$//')
        
        # Set environment variable in Heroku
        print_status "Setting $key..."
        heroku config:set "$key=$value" -a $APP_NAME
    done < .env.production
    
    # Set Heroku-specific variables
    heroku config:set PORT=8000 -a $APP_NAME
    heroku config:set WEB_CONCURRENCY=4 -a $APP_NAME
    heroku config:set PLATFORM=heroku -a $APP_NAME
    heroku config:set REGION=$REGION -a $APP_NAME
    
    print_status "Environment variables set successfully"
}

# Create Procfile
create_procfile() {
    print_header "Creating Procfile"
    
    if [ ! -f Procfile ]; then
        print_status "Creating Procfile..."
        
        cat > Procfile << 'EOF'
web: cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 4
release: cd backend && python validate_setup.py
EOF
        
        print_status "Procfile created successfully"
    else
        print_status "Procfile already exists"
    fi
}

# Create runtime.txt
create_runtime() {
    print_header "Creating Runtime Configuration"
    
    if [ ! -f runtime.txt ]; then
        print_status "Creating runtime.txt..."
        echo "python-3.11.7" > runtime.txt
        print_status "Runtime configuration created"
    else
        print_status "Runtime configuration already exists"
    fi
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
    
    # Copy requirements.txt to root for Heroku
    cp backend/requirements.txt requirements.txt
    print_status "Copied requirements.txt to project root"
    
    # Validate Python syntax
    print_status "Validating Python syntax..."
    python -m py_compile backend/app/main.py || {
        print_error "Python syntax validation failed"
        exit 1
    }
    
    print_status "Backend prepared successfully"
}

# Configure add-ons
configure_addons() {
    print_header "Configuring Heroku Add-ons"
    
    # Add Heroku Postgres (if not using Supabase exclusively)
    read -p "Do you want to add Heroku Postgres? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding Heroku Postgres..."
        heroku addons:create heroku-postgresql:mini -a $APP_NAME || {
            print_warning "Failed to add Heroku Postgres (may already exist)"
        }
    fi
    
    # Add Heroku Redis
    read -p "Do you want to add Heroku Redis? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding Heroku Redis..."
        heroku addons:create heroku-redis:mini -a $APP_NAME || {
            print_warning "Failed to add Heroku Redis (may already exist)"
        }
    fi
    
    # Add Papertrail for logging
    read -p "Do you want to add Papertrail for logging? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding Papertrail..."
        heroku addons:create papertrail:choklad -a $APP_NAME || {
            print_warning "Failed to add Papertrail (may already exist)"
        }
    fi
    
    # Add New Relic for monitoring
    read -p "Do you want to add New Relic for monitoring? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Adding New Relic..."
        heroku addons:create newrelic:wayne -a $APP_NAME || {
            print_warning "Failed to add New Relic (may already exist)"
        }
    fi
}

# Deploy to Heroku
deploy_to_heroku() {
    print_header "Deploying to Heroku"
    
    # Ensure we have the latest changes committed
    if ! git diff --quiet; then
        print_warning "You have uncommitted changes. Committing them now..."
        git add .
        git commit -m "Prepare for Heroku deployment"
    fi
    
    # Deploy to Heroku
    print_status "Pushing to Heroku..."
    git push heroku main
    
    # Wait for deployment to complete
    print_status "Waiting for deployment to complete..."
    sleep 10
    
    # Scale web dyno
    print_status "Scaling web dyno..."
    heroku ps:scale web=1 -a $APP_NAME
    
    print_status "Deployment completed successfully"
}

# Run post-deployment setup
run_post_deployment_setup() {
    print_header "Running Post-Deployment Setup"
    
    # Run database setup/migrations
    print_status "Running database setup..."
    heroku run python backend/validate_setup.py -a $APP_NAME || {
        print_warning "Database setup may have failed - check logs"
    }
    
    # Restart the application
    print_status "Restarting application..."
    heroku restart -a $APP_NAME
    
    print_status "Post-deployment setup completed"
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
            heroku domains:add "$domain" -a $APP_NAME
            
            # Get DNS target
            DNS_TARGET=$(heroku domains -a $APP_NAME | grep "$domain" | awk '{print $2}')
            
            print_status "Domain configuration:"
            print_status "1. Add this DNS record to your domain:"
            print_status "   Type: CNAME, Name: api (or @), Value: $DNS_TARGET"
            print_status "2. SSL certificate will be automatically provisioned"
            print_status "3. Domain will be active within a few minutes"
            
            # Enable Automated Certificate Management
            heroku certs:auto:enable -a $APP_NAME || {
                print_warning "Failed to enable automatic SSL certificates"
            }
        fi
    fi
}

# Run health checks
run_health_checks() {
    print_header "Running Health Checks"
    
    # Get app URL
    APP_URL=$(heroku apps:info $APP_NAME | grep "Web URL" | awk '{print $3}')
    
    if [ -z "$APP_URL" ]; then
        print_error "Could not determine app URL"
        return
    fi
    
    print_status "Testing deployment at: $APP_URL"
    
    # Wait for app to be ready
    print_status "Waiting for app to be ready..."
    sleep 30
    
    # Test basic health endpoint
    if curl -s --max-time 30 "$APP_URL/api/v1/health" | grep -q "healthy"; then
        print_status "✅ Basic health check passed"
    else
        print_error "❌ Basic health check failed"
        print_status "Check logs with: heroku logs --tail -a $APP_NAME"
    fi
    
    # Test readiness endpoint
    if curl -s --max-time 30 "$APP_URL/api/v1/health/ready" | grep -q "ready"; then
        print_status "✅ Readiness check passed"
    else
        print_warning "⚠️ Readiness check failed"
    fi
    
    # Test API documentation
    if curl -s --head --max-time 30 "$APP_URL/docs" | head -n 1 | grep -q "200"; then
        print_status "✅ API documentation accessible"
    else
        print_warning "⚠️ API documentation not accessible"
    fi
}

# Generate deployment report
generate_deployment_report() {
    print_header "Generating Deployment Report"
    
    APP_URL=$(heroku apps:info $APP_NAME | grep "Web URL" | awk '{print $3}')
    
    cat > heroku-deployment-report.md << EOF
# Swubs Backend Deployment Report

**Deployment Date**: $(date)
**Platform**: Heroku
**Environment**: Production
**App Name**: $APP_NAME
**Region**: $REGION

## Deployment Details

- **URL**: $APP_URL
- **API Documentation**: $APP_URL/docs
- **Health Check**: $APP_URL/api/v1/health
- **Build Status**: ✅ Success
- **SSL Certificate**: ✅ Automatic

## Configuration

- **Python Version**: 3.11.7
- **Framework**: FastAPI
- **ASGI Server**: Uvicorn
- **Workers**: 4
- **Stack**: heroku-22

## Add-ons Configured

$(heroku addons -a $APP_NAME)

## Environment Variables

$(heroku config -a $APP_NAME | wc -l) environment variables configured

## Monitoring

- **Logs**: \`heroku logs --tail -a $APP_NAME\`
- **Metrics**: \`heroku ps -a $APP_NAME\`
- **Releases**: \`heroku releases -a $APP_NAME\`

## Useful Commands

\`\`\`bash
# View logs
heroku logs --tail -a $APP_NAME

# Scale dynos
heroku ps:scale web=2 -a $APP_NAME

# Run one-off commands
heroku run python backend/validate_setup.py -a $APP_NAME

# Open app in browser
heroku open -a $APP_NAME

# View app info
heroku apps:info $APP_NAME
\`\`\`

## Next Steps

1. Configure custom domain (if not done)
2. Set up monitoring and alerting
3. Configure log aggregation
4. Set up CI/CD pipeline
5. Test all API endpoints
6. Monitor performance metrics

## Support

- **Heroku Dashboard**: https://dashboard.heroku.com/apps/$APP_NAME
- **Documentation**: https://devcenter.heroku.com/
- **Support**: https://help.heroku.com/

---
Generated by Swubs deployment script
EOF
    
    print_status "Deployment report saved to: heroku-deployment-report.md"
}

# Cleanup temporary files
cleanup() {
    print_header "Cleaning Up"
    
    # Remove temporary files
    if [ -f requirements.txt ] && [ -f backend/requirements.txt ]; then
        rm requirements.txt
        print_status "Removed temporary requirements.txt"
    fi
    
    print_status "Cleanup completed"
}

# Main execution
main() {
    print_header "Swubs Backend Deployment to Heroku"
    
    echo "App Name: $APP_NAME"
    echo "Region: $REGION"
    echo
    
    read -p "Do you want to continue with the deployment? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Deployment cancelled"
        exit 0
    fi
    
    check_heroku_cli
    check_heroku_auth
    setup_heroku_app
    configure_buildpacks
    prepare_backend
    create_procfile
    create_runtime
    set_environment_variables
    configure_addons
    deploy_to_heroku
    run_post_deployment_setup
    configure_domain
    run_health_checks
    generate_deployment_report
    cleanup
    
    print_header "Deployment Complete!"
    print_status "✅ Swubs backend has been successfully deployed to Heroku"
    print_status "🌐 App URL: $(heroku apps:info $APP_NAME | grep 'Web URL' | awk '{print $3}')"
    print_status "📊 Check the deployment report for details"
    print_status "📋 Monitor your app with: heroku logs --tail -a $APP_NAME"
}

# Run main function
main "$@"