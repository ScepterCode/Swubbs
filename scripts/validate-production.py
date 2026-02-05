#!/usr/bin/env python3
"""
Production Deployment Validation Script for Swubs
This script validates that all production components are properly configured and running.
"""

import os
import sys
import json
import time
import requests
import subprocess
from typing import Dict, List, Any, Optional
from dataclasses import dataclass
from datetime import datetime

# Colors for output
class Colors:
    RED = '\033[0;31m'
    GREEN = '\033[0;32m'
    YELLOW = '\033[1;33m'
    BLUE = '\033[0;34m'
    NC = '\033[0m'  # No Color

@dataclass
class ValidationResult:
    name: str
    status: str  # 'pass', 'fail', 'warning', 'skip'
    message: str
    details: Optional[Dict[str, Any]] = None

class ProductionValidator:
    def __init__(self):
        self.results: List[ValidationResult] = []
        self.api_url = os.getenv('API_URL', 'http://localhost:8000')
        self.frontend_url = os.getenv('FRONTEND_URL', 'http://localhost:3000')
        
    def print_status(self, message: str, color: str = Colors.GREEN):
        print(f"{color}[INFO]{Colors.NC} {message}")
    
    def print_warning(self, message: str):
        print(f"{Colors.YELLOW}[WARNING]{Colors.NC} {message}")
    
    def print_error(self, message: str):
        print(f"{Colors.RED}[ERROR]{Colors.NC} {message}")
    
    def print_header(self, message: str):
        print(f"{Colors.BLUE}=== {message} ==={Colors.NC}")
    
    def add_result(self, name: str, status: str, message: str, details: Optional[Dict] = None):
        self.results.append(ValidationResult(name, status, message, details))
    
    def validate_environment_variables(self) -> None:
        """Validate required environment variables"""
        self.print_header("Validating Environment Variables")
        
        required_vars = [
            'SUPABASE_URL',
            'SUPABASE_SERVICE_KEY',
            'JWT_SECRET_KEY',
            'CSRF_SECRET_KEY',
            'ENCRYPTION_KEY'
        ]
        
        optional_vars = [
            'TWILIO_ACCOUNT_SID',
            'TWILIO_AUTH_TOKEN',
            'CRYPTO_API_KEY',
            'SENTRY_DSN'
        ]
        
        missing_required = []
        missing_optional = []
        
        for var in required_vars:
            if not os.getenv(var):
                missing_required.append(var)
        
        for var in optional_vars:
            if not os.getenv(var):
                missing_optional.append(var)
        
        if missing_required:
            self.add_result(
                "Environment Variables",
                "fail",
                f"Missing required variables: {', '.join(missing_required)}"
            )
        elif missing_optional:
            self.add_result(
                "Environment Variables",
                "warning",
                f"Missing optional variables: {', '.join(missing_optional)}"
            )
        else:
            self.add_result(
                "Environment Variables",
                "pass",
                "All required environment variables are set"
            )
    
    def validate_api_health(self) -> None:
        """Validate API health endpoints"""
        self.print_header("Validating API Health")
        
        endpoints = [
            ('/api/v1/health', 'Basic Health Check'),
            ('/api/v1/health/ready', 'Readiness Check'),
            ('/api/v1/health/live', 'Liveness Check'),
            ('/api/v1/health/detailed', 'Detailed Health Check')
        ]
        
        for endpoint, name in endpoints:
            try:
                response = requests.get(f"{self.api_url}{endpoint}", timeout=10)
                if response.status_code == 200:
                    self.add_result(
                        f"API {name}",
                        "pass",
                        f"Endpoint responding correctly ({response.status_code})",
                        {"response_time": response.elapsed.total_seconds()}
                    )
                else:
                    self.add_result(
                        f"API {name}",
                        "fail",
                        f"Endpoint returned {response.status_code}"
                    )
            except requests.exceptions.RequestException as e:
                self.add_result(
                    f"API {name}",
                    "fail",
                    f"Request failed: {str(e)}"
                )
    
    def validate_database_connectivity(self) -> None:
        """Validate database connectivity"""
        self.print_header("Validating Database Connectivity")
        
        try:
            # Test database connection using the backend validation script
            result = subprocess.run(
                [sys.executable, 'backend/validate_setup.py'],
                capture_output=True,
                text=True,
                timeout=30
            )
            
            if result.returncode == 0:
                self.add_result(
                    "Database Connectivity",
                    "pass",
                    "Database connection successful"
                )
            else:
                self.add_result(
                    "Database Connectivity",
                    "fail",
                    f"Database validation failed: {result.stderr}"
                )
        except subprocess.TimeoutExpired:
            self.add_result(
                "Database Connectivity",
                "fail",
                "Database validation timed out"
            )
        except Exception as e:
            self.add_result(
                "Database Connectivity",
                "fail",
                f"Database validation error: {str(e)}"
            )
    
    def validate_external_services(self) -> None:
        """Validate external service connectivity"""
        self.print_header("Validating External Services")
        
        # Test Supabase connectivity
        supabase_url = os.getenv('SUPABASE_URL')
        if supabase_url:
            try:
                response = requests.get(f"{supabase_url}/rest/v1/", timeout=10)
                if response.status_code in [200, 401]:  # 401 is expected without auth
                    self.add_result(
                        "Supabase API",
                        "pass",
                        "Supabase API is accessible"
                    )
                else:
                    self.add_result(
                        "Supabase API",
                        "fail",
                        f"Supabase API returned {response.status_code}"
                    )
            except requests.exceptions.RequestException as e:
                self.add_result(
                    "Supabase API",
                    "fail",
                    f"Supabase API request failed: {str(e)}"
                )
        else:
            self.add_result(
                "Supabase API",
                "skip",
                "SUPABASE_URL not configured"
            )
        
        # Test Twilio connectivity
        twilio_sid = os.getenv('TWILIO_ACCOUNT_SID')
        twilio_token = os.getenv('TWILIO_AUTH_TOKEN')
        
        if twilio_sid and twilio_token:
            try:
                response = requests.get(
                    f"https://api.twilio.com/2010-04-01/Accounts/{twilio_sid}.json",
                    auth=(twilio_sid, twilio_token),
                    timeout=10
                )
                if response.status_code == 200:
                    self.add_result(
                        "Twilio API",
                        "pass",
                        "Twilio API is accessible"
                    )
                else:
                    self.add_result(
                        "Twilio API",
                        "fail",
                        f"Twilio API returned {response.status_code}"
                    )
            except requests.exceptions.RequestException as e:
                self.add_result(
                    "Twilio API",
                    "fail",
                    f"Twilio API request failed: {str(e)}"
                )
        else:
            self.add_result(
                "Twilio API",
                "skip",
                "Twilio credentials not configured"
            )
    
    def validate_security_configuration(self) -> None:
        """Validate security configuration"""
        self.print_header("Validating Security Configuration")
        
        # Check security headers
        try:
            response = requests.get(f"{self.api_url}/api/v1/health", timeout=10)
            headers = response.headers
            
            security_headers = {
                'Strict-Transport-Security': 'HSTS header',
                'X-Content-Type-Options': 'Content type options',
                'X-Frame-Options': 'Frame options',
                'X-XSS-Protection': 'XSS protection'
            }
            
            missing_headers = []
            for header, description in security_headers.items():
                if header not in headers:
                    missing_headers.append(description)
            
            if missing_headers:
                self.add_result(
                    "Security Headers",
                    "warning",
                    f"Missing security headers: {', '.join(missing_headers)}"
                )
            else:
                self.add_result(
                    "Security Headers",
                    "pass",
                    "All security headers are present"
                )
        except requests.exceptions.RequestException:
            self.add_result(
                "Security Headers",
                "skip",
                "Could not check security headers (API not accessible)"
            )
        
        # Check secret key lengths
        jwt_secret = os.getenv('JWT_SECRET_KEY', '')
        csrf_secret = os.getenv('CSRF_SECRET_KEY', '')
        encryption_key = os.getenv('ENCRYPTION_KEY', '')
        
        weak_secrets = []
        if len(jwt_secret) < 32:
            weak_secrets.append('JWT_SECRET_KEY')
        if len(csrf_secret) < 32:
            weak_secrets.append('CSRF_SECRET_KEY')
        if len(encryption_key) < 32:
            weak_secrets.append('ENCRYPTION_KEY')
        
        if weak_secrets:
            self.add_result(
                "Secret Key Strength",
                "fail",
                f"Weak secret keys (< 32 chars): {', '.join(weak_secrets)}"
            )
        else:
            self.add_result(
                "Secret Key Strength",
                "pass",
                "All secret keys meet minimum length requirements"
            )
    
    def validate_performance_configuration(self) -> None:
        """Validate performance configuration"""
        self.print_header("Validating Performance Configuration")
        
        # Check API response times
        try:
            start_time = time.time()
            response = requests.get(f"{self.api_url}/api/v1/health", timeout=10)
            response_time = time.time() - start_time
            
            if response_time < 1.0:
                self.add_result(
                    "API Response Time",
                    "pass",
                    f"Good response time: {response_time:.3f}s"
                )
            elif response_time < 3.0:
                self.add_result(
                    "API Response Time",
                    "warning",
                    f"Acceptable response time: {response_time:.3f}s"
                )
            else:
                self.add_result(
                    "API Response Time",
                    "fail",
                    f"Slow response time: {response_time:.3f}s"
                )
        except requests.exceptions.RequestException:
            self.add_result(
                "API Response Time",
                "skip",
                "Could not measure response time (API not accessible)"
            )
        
        # Check database pool configuration
        pool_size = os.getenv('DATABASE_POOL_SIZE', '10')
        try:
            pool_size_int = int(pool_size)
            if pool_size_int >= 10:
                self.add_result(
                    "Database Pool Size",
                    "pass",
                    f"Database pool size is adequate: {pool_size_int}"
                )
            else:
                self.add_result(
                    "Database Pool Size",
                    "warning",
                    f"Database pool size may be too small: {pool_size_int}"
                )
        except ValueError:
            self.add_result(
                "Database Pool Size",
                "warning",
                f"Invalid database pool size: {pool_size}"
            )
    
    def validate_monitoring_setup(self) -> None:
        """Validate monitoring setup"""
        self.print_header("Validating Monitoring Setup")
        
        # Check if metrics endpoint is available
        try:
            response = requests.get(f"{self.api_url}/api/v1/metrics", timeout=10)
            if response.status_code == 200:
                self.add_result(
                    "Metrics Endpoint",
                    "pass",
                    "Metrics endpoint is accessible"
                )
            else:
                self.add_result(
                    "Metrics Endpoint",
                    "warning",
                    f"Metrics endpoint returned {response.status_code}"
                )
        except requests.exceptions.RequestException:
            self.add_result(
                "Metrics Endpoint",
                "warning",
                "Metrics endpoint not accessible"
            )
        
        # Check Sentry configuration
        sentry_dsn = os.getenv('SENTRY_DSN')
        if sentry_dsn:
            self.add_result(
                "Error Tracking",
                "pass",
                "Sentry DSN is configured"
            )
        else:
            self.add_result(
                "Error Tracking",
                "warning",
                "Sentry DSN not configured"
            )
    
    def validate_ssl_configuration(self) -> None:
        """Validate SSL/TLS configuration"""
        self.print_header("Validating SSL Configuration")
        
        if self.api_url.startswith('https://'):
            try:
                response = requests.get(f"{self.api_url}/api/v1/health", timeout=10)
                self.add_result(
                    "SSL Certificate",
                    "pass",
                    "SSL certificate is valid and accessible"
                )
            except requests.exceptions.SSLError as e:
                self.add_result(
                    "SSL Certificate",
                    "fail",
                    f"SSL certificate error: {str(e)}"
                )
            except requests.exceptions.RequestException:
                self.add_result(
                    "SSL Certificate",
                    "warning",
                    "Could not validate SSL certificate (API not accessible)"
                )
        else:
            self.add_result(
                "SSL Certificate",
                "warning",
                "API URL is not using HTTPS"
            )
    
    def run_all_validations(self) -> None:
        """Run all validation checks"""
        self.print_header("Starting Production Deployment Validation")
        
        validations = [
            self.validate_environment_variables,
            self.validate_api_health,
            self.validate_database_connectivity,
            self.validate_external_services,
            self.validate_security_configuration,
            self.validate_performance_configuration,
            self.validate_monitoring_setup,
            self.validate_ssl_configuration
        ]
        
        for validation in validations:
            try:
                validation()
            except Exception as e:
                self.add_result(
                    validation.__name__.replace('validate_', '').replace('_', ' ').title(),
                    "fail",
                    f"Validation failed with error: {str(e)}"
                )
    
    def generate_report(self) -> Dict[str, Any]:
        """Generate validation report"""
        passed = len([r for r in self.results if r.status == 'pass'])
        failed = len([r for r in self.results if r.status == 'fail'])
        warnings = len([r for r in self.results if r.status == 'warning'])
        skipped = len([r for r in self.results if r.status == 'skip'])
        
        report = {
            'timestamp': datetime.now().isoformat(),
            'summary': {
                'total': len(self.results),
                'passed': passed,
                'failed': failed,
                'warnings': warnings,
                'skipped': skipped
            },
            'results': [
                {
                    'name': r.name,
                    'status': r.status,
                    'message': r.message,
                    'details': r.details
                }
                for r in self.results
            ]
        }
        
        return report
    
    def print_summary(self) -> None:
        """Print validation summary"""
        self.print_header("Validation Summary")
        
        passed = len([r for r in self.results if r.status == 'pass'])
        failed = len([r for r in self.results if r.status == 'fail'])
        warnings = len([r for r in self.results if r.status == 'warning'])
        skipped = len([r for r in self.results if r.status == 'skip'])
        
        print(f"Total checks: {len(self.results)}")
        print(f"{Colors.GREEN}✅ Passed: {passed}{Colors.NC}")
        print(f"{Colors.RED}❌ Failed: {failed}{Colors.NC}")
        print(f"{Colors.YELLOW}⚠️  Warnings: {warnings}{Colors.NC}")
        print(f"{Colors.BLUE}⏭️  Skipped: {skipped}{Colors.NC}")
        
        if failed > 0:
            print(f"\n{Colors.RED}❌ Deployment validation FAILED{Colors.NC}")
            print("Please fix the failed checks before deploying to production.")
            return False
        elif warnings > 0:
            print(f"\n{Colors.YELLOW}⚠️  Deployment validation completed with warnings{Colors.NC}")
            print("Consider addressing the warnings for optimal production deployment.")
            return True
        else:
            print(f"\n{Colors.GREEN}✅ Deployment validation PASSED{Colors.NC}")
            print("Your application is ready for production deployment!")
            return True

def main():
    """Main function"""
    validator = ProductionValidator()
    
    # Run all validations
    validator.run_all_validations()
    
    # Generate and save report
    report = validator.generate_report()
    
    # Save report to file
    with open('production-validation-report.json', 'w') as f:
        json.dump(report, f, indent=2)
    
    # Print summary
    success = validator.print_summary()
    
    print(f"\nDetailed report saved to: production-validation-report.json")
    
    # Exit with appropriate code
    sys.exit(0 if success else 1)

if __name__ == '__main__':
    main()