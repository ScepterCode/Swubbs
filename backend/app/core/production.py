"""
Production deployment configuration and utilities
"""

import os
import logging
from typing import Dict, Any, List
from app.core.config import settings

logger = logging.getLogger(__name__)

def validate_production_environment() -> List[str]:
    """Validate production environment configuration"""
    issues = []
    
    # Check required environment variables
    required_vars = [
        "SUPABASE_URL",
        "SUPABASE_SERVICE_KEY", 
        "JWT_SECRET_KEY",
        "CSRF_SECRET_KEY",
        "ENCRYPTION_KEY"
    ]
    
    for var in required_vars:
        if not os.getenv(var):
            issues.append(f"Missing required environment variable: {var}")
    
    # Check security configurations
    if settings.JWT_SECRET_KEY and len(settings.JWT_SECRET_KEY) < 32:
        issues.append("JWT_SECRET_KEY must be at least 32 characters long")
    
    if settings.CSRF_SECRET_KEY and len(settings.CSRF_SECRET_KEY) < 32:
        issues.append("CSRF_SECRET_KEY must be at least 32 characters long")
    
    if settings.ENCRYPTION_KEY and len(settings.ENCRYPTION_KEY) < 32:
        issues.append("ENCRYPTION_KEY must be at least 32 characters long")
    
    # Check security features are enabled
    if not settings.RATE_LIMIT_ENABLED:
        issues.append("Rate limiting should be enabled in production")
    
    if not settings.SECURITY_HEADERS_ENABLED:
        issues.append("Security headers should be enabled in production")
    
    if not settings.AUDIT_LOG_ENABLED:
        issues.append("Audit logging should be enabled in production")
    
    # Check CORS configuration
    if "*" in settings.get_cors_origins():
        issues.append("CORS should not allow all origins in production")
    
    # Check logging configuration
    if settings.LOG_LEVEL.upper() == "DEBUG":
        issues.append("Log level should not be DEBUG in production")
    
    return issues

def get_production_cors_origins() -> List[str]:
    """Get production CORS origins"""
    return [
        "https://swubs.app",
        "https://www.swubs.app",
        "https://app.swubs.com"
    ]

def get_production_allowed_hosts() -> List[str]:
    """Get production allowed hosts"""
    return [
        "api.swubs.app",
        "swubs-api.herokuapp.com",  # Example Heroku deployment
        "swubs-api.railway.app",    # Example Railway deployment
        "swubs-api.vercel.app"      # Example Vercel deployment
    ]

def get_production_security_headers() -> Dict[str, str]:
    """Get production security headers"""
    return {
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "X-XSS-Protection": "1; mode=block",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; "
            "font-src 'self'; "
            "connect-src 'self' https://api.swubs.app wss://api.swubs.app; "
            "frame-ancestors 'none';"
        ),
        "Permissions-Policy": (
            "geolocation=(), "
            "microphone=(), "
            "camera=(), "
            "payment=(), "
            "usb=(), "
            "magnetometer=(), "
            "gyroscope=(), "
            "speaker=()"
        )
    }

def setup_production_logging():
    """Setup production logging configuration"""
    # Ensure log directory exists
    log_dir = "/var/log/swubs"
    if not os.path.exists(log_dir):
        try:
            os.makedirs(log_dir, mode=0o755)
            logger.info(f"Created log directory: {log_dir}")
        except PermissionError:
            logger.warning(f"Cannot create log directory {log_dir}. Using current directory.")
            log_dir = "."
    
    return log_dir

def get_deployment_info() -> Dict[str, Any]:
    """Get deployment information"""
    return {
        "environment": settings.ENVIRONMENT,
        "version": "1.0.0",
        "deployment_time": os.getenv("DEPLOYMENT_TIME"),
        "git_commit": os.getenv("GIT_COMMIT"),
        "build_number": os.getenv("BUILD_NUMBER"),
        "platform": os.getenv("PLATFORM", "unknown"),
        "region": os.getenv("REGION", "unknown")
    }

def check_external_dependencies() -> Dict[str, str]:
    """Check external service dependencies"""
    dependencies = {}
    
    # Check Supabase
    if settings.SUPABASE_URL:
        dependencies["supabase"] = "configured"
    else:
        dependencies["supabase"] = "not_configured"
    
    # Check Twilio
    if all([settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN, settings.TWILIO_PHONE_NUMBER]):
        dependencies["twilio"] = "configured"
    else:
        dependencies["twilio"] = "not_configured"
    
    # Check Crypto API
    if settings.CRYPTO_API_KEY and settings.CRYPTO_API_BASE_URL:
        dependencies["crypto_api"] = "configured"
    else:
        dependencies["crypto_api"] = "not_configured"
    
    return dependencies

def get_performance_recommendations() -> List[str]:
    """Get performance optimization recommendations"""
    recommendations = []
    
    # Database connection pooling
    if settings.DATABASE_POOL_SIZE < 10:
        recommendations.append("Consider increasing DATABASE_POOL_SIZE for better performance")
    
    # Caching recommendations
    if not settings.REDIS_URL:
        recommendations.append("Consider adding Redis for caching and session storage")
    
    # File upload limits
    if settings.MAX_FILE_SIZE > 50 * 1024 * 1024:  # 50MB
        recommendations.append("Consider reducing MAX_FILE_SIZE for better performance")
    
    return recommendations

def validate_ssl_configuration() -> List[str]:
    """Validate SSL/TLS configuration"""
    issues = []
    
    # Check if running behind a proxy
    if not os.getenv("FORWARDED_ALLOW_IPS"):
        issues.append("Consider setting FORWARDED_ALLOW_IPS when running behind a proxy")
    
    # Check HTTPS enforcement
    if not os.getenv("FORCE_HTTPS"):
        issues.append("Consider enforcing HTTPS in production")
    
    return issues

def get_monitoring_endpoints() -> List[str]:
    """Get endpoints that should be monitored"""
    return [
        "/api/v1/health",
        "/api/v1/health/detailed", 
        "/api/v1/health/ready",
        "/api/v1/health/live",
        "/api/v1/metrics"
    ]

def get_backup_recommendations() -> List[str]:
    """Get backup and disaster recovery recommendations"""
    return [
        "Set up automated database backups with point-in-time recovery",
        "Configure log aggregation and retention policies",
        "Implement monitoring and alerting for critical metrics",
        "Set up automated deployment rollback procedures",
        "Configure health check endpoints for load balancers",
        "Implement graceful shutdown handling",
        "Set up distributed tracing for request monitoring"
    ]

class ProductionReadinessChecker:
    """Check production readiness"""
    
    def __init__(self):
        self.checks = []
    
    def run_all_checks(self) -> Dict[str, Any]:
        """Run all production readiness checks"""
        results = {
            "ready": True,
            "issues": [],
            "warnings": [],
            "recommendations": [],
            "deployment_info": get_deployment_info(),
            "dependencies": check_external_dependencies()
        }
        
        # Environment validation
        env_issues = validate_production_environment()
        if env_issues:
            results["ready"] = False
            results["issues"].extend(env_issues)
        
        # SSL validation
        ssl_issues = validate_ssl_configuration()
        if ssl_issues:
            results["warnings"].extend(ssl_issues)
        
        # Performance recommendations
        perf_recommendations = get_performance_recommendations()
        results["recommendations"].extend(perf_recommendations)
        
        # Backup recommendations
        backup_recommendations = get_backup_recommendations()
        results["recommendations"].extend(backup_recommendations)
        
        return results

# Global production readiness checker
production_checker = ProductionReadinessChecker()