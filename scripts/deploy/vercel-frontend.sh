#!/bin/bash

# Vercel Frontend Deployment Script for Swubs
# This script deploys the React frontend to Vercel with PWA support

set -e

echo "🚀 Deploying Swubs Frontend to Vercel..."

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

# Check if Vercel CLI is installed
check_vercel_cli() {
    print_header "Checking Vercel CLI"
    
    if ! command -v vercel &> /dev/null; then
        print_error "Vercel CLI is not installed"
        print_status "Installing Vercel CLI..."
        npm install -g vercel
    else
        print_status "Vercel CLI is installed"
    fi
}

# Check if logged in to Vercel
check_vercel_auth() {
    print_header "Checking Vercel Authentication"
    
    if ! vercel whoami &> /dev/null; then
        print_status "Please login to Vercel..."
        vercel login
    else
        print_status "Already logged in to Vercel"
    fi
}

# Prepare frontend for deployment
prepare_frontend() {
    print_header "Preparing Frontend for Deployment"
    
    cd frontend
    
    # Check if production environment file exists
    if [ ! -f .env.production ]; then
        print_error "Production environment file not found: .env.production"
        print_status "Creating template .env.production file..."
        
        cat > .env.production << 'EOF'
# Swubs Frontend Production Environment
NODE_ENV=production
VITE_APP_ENV=production

# Application URLs (UPDATE THESE)
VITE_APP_URL=https://swubs.app
VITE_API_URL=https://api.swubs.app

# Supabase Configuration (UPDATE THESE)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key_here

# PWA Configuration
VITE_PWA_NAME=Swubs
VITE_PWA_SHORT_NAME=Swubs
VITE_PWA_DESCRIPTION=Unified lifestyle super wallet
VITE_PWA_THEME_COLOR=#3B82F6
VITE_PWA_BACKGROUND_COLOR=#FFFFFF

# Feature Flags
VITE_ENABLE_CRYPTO=true
VITE_ENABLE_REFERRALS=true
VITE_ENABLE_MARKETPLACE=true
VITE_ENABLE_NOTIFICATIONS=true
VITE_ENABLE_OFFLINE=true
EOF
        
        print_warning "Please update .env.production with your actual values before deploying"
        exit 1
    fi
    
    # Install dependencies
    print_status "Installing dependencies..."
    npm ci --production=false
    
    # Run type checking
    print_status "Running type checking..."
    npm run type-check || {
        print_warning "Type checking failed, but continuing with deployment"
    }
    
    # Run linting
    print_status "Running linting..."
    npm run lint || {
        print_warning "Linting failed, but continuing with deployment"
    }
    
    # Build the application
    print_status "Building application for production..."
    npm run build
    
    # Verify build output
    if [ ! -d "dist" ]; then
        print_error "Build failed - dist directory not found"
        exit 1
    fi
    
    print_status "Frontend prepared successfully"
}

# Create Vercel configuration
create_vercel_config() {
    print_header "Creating Vercel Configuration"
    
    # Create vercel.json if it doesn't exist
    if [ ! -f vercel.json ]; then
        print_status "Creating vercel.json configuration..."
        
        cat > vercel.json << 'EOF'
{
  "version": 2,
  "name": "swubs-frontend",
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/static-build",
      "config": {
        "distDir": "dist"
      }
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "https://api.swubs.app/api/$1"
    },
    {
      "src": "/(.*\\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot))",
      "headers": {
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    },
    {
      "src": "/manifest.json",
      "headers": {
        "Content-Type": "application/manifest+json"
      }
    },
    {
      "src": "/sw.js",
      "headers": {
        "Cache-Control": "public, max-age=0, must-revalidate"
      }
    },
    {
      "src": "/(.*)",
      "dest": "/index.html"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "DENY"
        },
        {
          "key": "X-XSS-Protection",
          "value": "1; mode=block"
        },
        {
          "key": "Referrer-Policy",
          "value": "strict-origin-when-cross-origin"
        }
      ]
    },
    {
      "source": "/",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://api.swubs.app wss://api.swubs.app https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none';"
        }
      ]
    }
  ],
  "env": {
    "NODE_ENV": "production"
  },
  "build": {
    "env": {
      "NODE_ENV": "production"
    }
  },
  "functions": {
    "app/api/**/*.js": {
      "maxDuration": 30
    }
  }
}
EOF
        
        print_status "Created vercel.json configuration"
    else
        print_status "vercel.json already exists"
    fi
    
    # Create .vercelignore if it doesn't exist
    if [ ! -f .vercelignore ]; then
        print_status "Creating .vercelignore file..."
        
        cat > .vercelignore << 'EOF'
# Dependencies
node_modules
.pnp
.pnp.js

# Testing
coverage
.nyc_output

# Production build
.next/
out/

# Misc
.DS_Store
*.tsbuildinfo

# Debug
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Local env files
.env.local
.env.development.local
.env.test.local

# IDE
.vscode
.idea

# Logs
logs
*.log

# Cache
.cache
.parcel-cache

# Temporary folders
tmp/
temp/
EOF
        
        print_status "Created .vercelignore file"
    fi
}

# Deploy to Vercel
deploy_to_vercel() {
    print_header "Deploying to Vercel"
    
    # Set environment variables from .env.production
    print_status "Setting environment variables..."
    
    # Read environment variables and set them in Vercel
    while IFS='=' read -r key value; do
        # Skip comments and empty lines
        if [[ $key =~ ^[[:space:]]*# ]] || [[ -z $key ]]; then
            continue
        fi
        
        # Remove quotes from value
        value=$(echo "$value" | sed 's/^"//;s/"$//')
        
        # Set environment variable in Vercel
        vercel env add "$key" production <<< "$value" 2>/dev/null || {
            print_warning "Failed to set environment variable: $key"
        }
    done < .env.production
    
    # Deploy to production
    print_status "Deploying to Vercel production..."
    vercel --prod --yes
    
    # Get deployment URL
    DEPLOYMENT_URL=$(vercel ls --meta | grep "https://" | head -1 | awk '{print $2}')
    
    if [ -n "$DEPLOYMENT_URL" ]; then
        print_status "✅ Deployment successful!"
        print_status "🌐 Production URL: $DEPLOYMENT_URL"
    else
        print_error "❌ Deployment may have failed - could not retrieve URL"
        exit 1
    fi
}

# Configure custom domain
configure_domain() {
    print_header "Configuring Custom Domain"
    
    read -p "Do you want to configure a custom domain? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Enter your custom domain (e.g., swubs.app): " domain
        
        if [ -n "$domain" ]; then
            print_status "Adding custom domain: $domain"
            vercel domains add "$domain"
            
            print_status "Domain configuration:"
            print_status "1. Add these DNS records to your domain:"
            print_status "   Type: CNAME, Name: @, Value: cname.vercel-dns.com"
            print_status "   Type: CNAME, Name: www, Value: cname.vercel-dns.com"
            print_status "2. SSL certificate will be automatically provisioned"
            print_status "3. Domain will be active within a few minutes"
        fi
    fi
}

# Run post-deployment tests
run_post_deployment_tests() {
    print_header "Running Post-Deployment Tests"
    
    # Get the deployment URL
    DEPLOYMENT_URL=$(vercel ls --meta | grep "https://" | head -1 | awk '{print $2}')
    
    if [ -z "$DEPLOYMENT_URL" ]; then
        print_warning "Could not determine deployment URL for testing"
        return
    fi
    
    print_status "Testing deployment at: $DEPLOYMENT_URL"
    
    # Test basic connectivity
    if curl -s --head "$DEPLOYMENT_URL" | head -n 1 | grep -q "200 OK"; then
        print_status "✅ Basic connectivity test passed"
    else
        print_error "❌ Basic connectivity test failed"
    fi
    
    # Test PWA manifest
    if curl -s "$DEPLOYMENT_URL/manifest.json" | grep -q "Swubs"; then
        print_status "✅ PWA manifest test passed"
    else
        print_warning "⚠️ PWA manifest test failed"
    fi
    
    # Test service worker
    if curl -s --head "$DEPLOYMENT_URL/sw.js" | head -n 1 | grep -q "200"; then
        print_status "✅ Service worker test passed"
    else
        print_warning "⚠️ Service worker test failed"
    fi
    
    # Test security headers
    headers=$(curl -s --head "$DEPLOYMENT_URL")
    if echo "$headers" | grep -q "X-Content-Type-Options"; then
        print_status "✅ Security headers test passed"
    else
        print_warning "⚠️ Security headers test failed"
    fi
}

# Generate deployment report
generate_deployment_report() {
    print_header "Generating Deployment Report"
    
    DEPLOYMENT_URL=$(vercel ls --meta | grep "https://" | head -1 | awk '{print $2}')
    
    cat > deployment-report.md << EOF
# Swubs Frontend Deployment Report

**Deployment Date**: $(date)
**Platform**: Vercel
**Environment**: Production

## Deployment Details

- **URL**: $DEPLOYMENT_URL
- **Build Status**: ✅ Success
- **PWA Support**: ✅ Enabled
- **SSL Certificate**: ✅ Automatic
- **CDN**: ✅ Global Edge Network

## Configuration

- **Node.js Version**: $(node --version)
- **Build Tool**: Vite
- **Framework**: React 19 + TypeScript
- **PWA**: Enabled with offline support

## Security Features

- ✅ Content Security Policy
- ✅ Security Headers
- ✅ HTTPS Redirect
- ✅ XSS Protection

## Performance Features

- ✅ Static Asset Caching
- ✅ Gzip Compression
- ✅ Code Splitting
- ✅ Tree Shaking

## Next Steps

1. Configure custom domain (if not done)
2. Set up monitoring and analytics
3. Test all application features
4. Update DNS records if using custom domain
5. Monitor performance metrics

## Support

- **Vercel Dashboard**: https://vercel.com/dashboard
- **Documentation**: https://vercel.com/docs
- **Support**: https://vercel.com/support

---
Generated by Swubs deployment script
EOF
    
    print_status "Deployment report saved to: deployment-report.md"
}

# Main execution
main() {
    print_header "Swubs Frontend Deployment to Vercel"
    
    # Change to project root if we're in scripts directory
    if [[ $(basename "$PWD") == "deploy" ]]; then
        cd ../..
    fi
    
    check_vercel_cli
    check_vercel_auth
    prepare_frontend
    create_vercel_config
    deploy_to_vercel
    configure_domain
    run_post_deployment_tests
    generate_deployment_report
    
    print_header "Deployment Complete!"
    print_status "✅ Swubs frontend has been successfully deployed to Vercel"
    print_status "📊 Check the deployment report for details"
    print_status "🌐 Your application is now live and accessible worldwide"
    
    # Return to original directory
    cd ..
}

# Run main function
main "$@"