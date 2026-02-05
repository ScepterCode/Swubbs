#!/bin/bash

# Supabase Production Setup Script
# This script configures Supabase for production deployment

set -e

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

# Check if Supabase CLI is installed
check_supabase_cli() {
    print_header "Checking Supabase CLI"
    
    if ! command -v supabase &> /dev/null; then
        print_error "Supabase CLI is not installed"
        print_status "Installing Supabase CLI..."
        
        # Install Supabase CLI
        if command -v npm &> /dev/null; then
            npm install -g supabase
        elif command -v brew &> /dev/null; then
            brew install supabase/tap/supabase
        else
            print_error "Please install Supabase CLI manually: https://supabase.com/docs/guides/cli"
            exit 1
        fi
    else
        print_status "Supabase CLI is installed"
    fi
}

# Login to Supabase
login_supabase() {
    print_header "Supabase Authentication"
    
    if ! supabase projects list &> /dev/null; then
        print_status "Please login to Supabase..."
        supabase login
    else
        print_status "Already logged in to Supabase"
    fi
}

# Create or link Supabase project
setup_project() {
    print_header "Setting up Supabase Project"
    
    # Check if project is already linked
    if [ -f .supabase/config.toml ]; then
        print_warning "Supabase project already linked"
        return
    fi
    
    echo "Choose an option:"
    echo "1. Link existing project"
    echo "2. Create new project"
    read -p "Enter your choice (1 or 2): " choice
    
    case $choice in
        1)
            print_status "Linking existing project..."
            supabase link
            ;;
        2)
            read -p "Enter project name: " project_name
            read -p "Enter organization (or press Enter for default): " org_id
            
            if [ -z "$org_id" ]; then
                supabase projects create "$project_name"
            else
                supabase projects create "$project_name" --org "$org_id"
            fi
            
            # Link the newly created project
            supabase link
            ;;
        *)
            print_error "Invalid choice"
            exit 1
            ;;
    esac
}

# Deploy database schema
deploy_schema() {
    print_header "Deploying Database Schema"
    
    # Check if migrations exist
    if [ ! -d "database/migrations" ]; then
        print_error "Database migrations directory not found"
        exit 1
    fi
    
    # Copy migrations to Supabase migrations directory
    mkdir -p supabase/migrations
    cp database/migrations/*.sql supabase/migrations/
    
    # Deploy migrations
    print_status "Deploying database migrations..."
    supabase db push
    
    print_status "Database schema deployed successfully"
}

# Deploy database functions
deploy_functions() {
    print_header "Deploying Database Functions"
    
    if [ -d "database/functions" ]; then
        # Copy functions to Supabase functions directory
        mkdir -p supabase/migrations
        
        for func_file in database/functions/*.sql; do
            if [ -f "$func_file" ]; then
                cat "$func_file" >> supabase/migrations/$(date +%Y%m%d%H%M%S)_functions.sql
            fi
        done
        
        # Deploy functions
        supabase db push
        print_status "Database functions deployed successfully"
    else
        print_warning "No database functions found"
    fi
}

# Deploy RLS policies
deploy_policies() {
    print_header "Deploying Row Level Security Policies"
    
    if [ -d "database/policies" ]; then
        # Copy policies to Supabase migrations directory
        mkdir -p supabase/migrations
        
        for policy_file in database/policies/*.sql; do
            if [ -f "$policy_file" ]; then
                cat "$policy_file" >> supabase/migrations/$(date +%Y%m%d%H%M%S)_policies.sql
            fi
        done
        
        # Deploy policies
        supabase db push
        print_status "RLS policies deployed successfully"
    else
        print_warning "No RLS policies found"
    fi
}

# Configure production settings
configure_production() {
    print_header "Configuring Production Settings"
    
    # Get project details
    PROJECT_REF=$(supabase status | grep "API URL" | awk '{print $3}' | sed 's/https:\/\///' | sed 's/\.supabase\.co//')
    
    if [ -z "$PROJECT_REF" ]; then
        print_error "Could not determine project reference"
        exit 1
    fi
    
    print_status "Project Reference: $PROJECT_REF"
    
    # Configure auth settings
    print_status "Configuring authentication settings..."
    
    # Enable phone auth
    supabase secrets set ENABLE_PHONE_SIGNUP=true
    supabase secrets set ENABLE_PHONE_AUTOCONFIRM=false
    
    # Configure JWT settings
    supabase secrets set JWT_EXPIRY=3600
    supabase secrets set JWT_DEFAULT_GROUP_NAME=authenticated
    
    # Configure SMTP (if using custom SMTP)
    if [ -n "$SMTP_HOST" ]; then
        print_status "Configuring SMTP settings..."
        supabase secrets set SMTP_HOST="$SMTP_HOST"
        supabase secrets set SMTP_PORT="$SMTP_PORT"
        supabase secrets set SMTP_USER="$SMTP_USER"
        supabase secrets set SMTP_PASS="$SMTP_PASS"
    fi
    
    print_status "Production settings configured"
}

# Set up storage buckets
setup_storage() {
    print_header "Setting up Storage Buckets"
    
    # Create storage buckets
    print_status "Creating storage buckets..."
    
    # Product images bucket
    supabase storage create product-images --public
    
    # User avatars bucket
    supabase storage create avatars --public
    
    # Documents bucket (private)
    supabase storage create documents
    
    print_status "Storage buckets created successfully"
}

# Configure realtime
configure_realtime() {
    print_header "Configuring Realtime"
    
    print_status "Enabling realtime for tables..."
    
    # Enable realtime for specific tables
    supabase sql --file - <<EOF
-- Enable realtime for balances table
ALTER PUBLICATION supabase_realtime ADD TABLE balances;

-- Enable realtime for transactions table
ALTER PUBLICATION supabase_realtime ADD TABLE transactions;

-- Enable realtime for escrows table
ALTER PUBLICATION supabase_realtime ADD TABLE escrows;

-- Enable realtime for commissions table
ALTER PUBLICATION supabase_realtime ADD TABLE commissions;

-- Enable realtime for notifications table (if exists)
-- ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
EOF
    
    print_status "Realtime configuration completed"
}

# Set up monitoring
setup_monitoring() {
    print_header "Setting up Monitoring"
    
    print_status "Configuring database monitoring..."
    
    # Enable pg_stat_statements for query monitoring
    supabase sql --file - <<EOF
-- Enable pg_stat_statements extension
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Create monitoring views
CREATE OR REPLACE VIEW public.query_stats AS
SELECT 
    query,
    calls,
    total_time,
    mean_time,
    rows
FROM pg_stat_statements
WHERE query NOT LIKE '%pg_stat_statements%'
ORDER BY total_time DESC
LIMIT 50;

-- Grant access to monitoring views
GRANT SELECT ON public.query_stats TO authenticated;
EOF
    
    print_status "Monitoring setup completed"
}

# Generate production configuration
generate_config() {
    print_header "Generating Production Configuration"
    
    # Get project details
    PROJECT_URL=$(supabase status | grep "API URL" | awk '{print $3}')
    ANON_KEY=$(supabase status | grep "anon key" | awk '{print $3}')
    SERVICE_KEY=$(supabase status | grep "service_role key" | awk '{print $3}')
    
    # Create production config file
    cat > .env.supabase.production << EOF
# Supabase Production Configuration
# Generated by setup-supabase-production.sh

SUPABASE_URL=$PROJECT_URL
SUPABASE_ANON_KEY=$ANON_KEY
SUPABASE_SERVICE_KEY=$SERVICE_KEY

# Database Configuration
DATABASE_URL=$PROJECT_URL
DATABASE_DIRECT_URL=$PROJECT_URL

# Auth Configuration
SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=false
SUPABASE_AUTH_EXTERNAL_GITHUB_ENABLED=false
SUPABASE_AUTH_EXTERNAL_FACEBOOK_ENABLED=false

# Storage Configuration
SUPABASE_STORAGE_FILE_SIZE_LIMIT=52428800
SUPABASE_STORAGE_FILE_TYPES=image/jpeg,image/png,image/gif,image/webp

# Realtime Configuration
SUPABASE_REALTIME_ENABLED=true
SUPABASE_REALTIME_MAX_CONNECTIONS=100

# Security Configuration
SUPABASE_RLS_ENABLED=true
SUPABASE_AUTH_ENABLE_SIGNUP=true
SUPABASE_AUTH_ENABLE_CONFIRMATIONS=true
EOF
    
    # Set secure permissions
    chmod 600 .env.supabase.production
    
    print_status "Production configuration saved to .env.supabase.production"
    print_warning "Please review and update the configuration as needed"
}

# Validate deployment
validate_deployment() {
    print_header "Validating Deployment"
    
    print_status "Running deployment validation..."
    
    # Check database connectivity
    if supabase db ping; then
        print_status "✅ Database connectivity: OK"
    else
        print_error "❌ Database connectivity: FAILED"
        return 1
    fi
    
    # Check auth configuration
    if supabase auth status; then
        print_status "✅ Auth configuration: OK"
    else
        print_error "❌ Auth configuration: FAILED"
        return 1
    fi
    
    # Check storage buckets
    if supabase storage list; then
        print_status "✅ Storage buckets: OK"
    else
        print_error "❌ Storage buckets: FAILED"
        return 1
    fi
    
    print_status "✅ Deployment validation completed successfully"
}

# Backup current configuration
backup_config() {
    print_header "Creating Configuration Backup"
    
    BACKUP_DIR="backups/$(date +%Y%m%d_%H%M%S)"
    mkdir -p "$BACKUP_DIR"
    
    # Backup database schema
    supabase db dump --file "$BACKUP_DIR/schema.sql"
    
    # Backup configuration
    if [ -f .supabase/config.toml ]; then
        cp .supabase/config.toml "$BACKUP_DIR/"
    fi
    
    print_status "Configuration backup created in $BACKUP_DIR"
}

# Main execution
main() {
    print_header "Supabase Production Setup"
    
    echo "This script will set up Supabase for production deployment."
    echo "Make sure you have:"
    echo "  - Supabase account with appropriate permissions"
    echo "  - Database migrations in database/migrations/"
    echo "  - Database functions in database/functions/"
    echo "  - RLS policies in database/policies/"
    echo
    
    read -p "Do you want to continue? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Setup cancelled"
        exit 0
    fi
    
    check_supabase_cli
    login_supabase
    setup_project
    backup_config
    deploy_schema
    deploy_functions
    deploy_policies
    configure_production
    setup_storage
    configure_realtime
    setup_monitoring
    generate_config
    validate_deployment
    
    print_header "Setup Complete!"
    print_status "Supabase production environment has been configured successfully"
    print_warning "Next steps:"
    echo "  1. Review the generated .env.supabase.production file"
    echo "  2. Update your application's environment variables"
    echo "  3. Test the deployment with your application"
    echo "  4. Set up monitoring and alerts"
    echo "  5. Configure backup schedules"
    echo
    print_status "Your Supabase project is ready for production!"
}

# Run main function
main "$@"