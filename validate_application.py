#!/usr/bin/env python3
"""
Application Validation Script
Tests the complete Swubs application functionality
"""

import requests
import json
import time
import sys
from typing import Dict, Any

class ApplicationValidator:
    def __init__(self):
        self.backend_url = "http://localhost:8000"
        self.frontend_url = "http://localhost:3005"
        self.results = []
    
    def log_result(self, test_name: str, success: bool, message: str = ""):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}: {message}")
        self.results.append({
            "test": test_name,
            "success": success,
            "message": message
        })
    
    def test_backend_health(self) -> bool:
        """Test backend health endpoint"""
        try:
            response = requests.get(f"{self.backend_url}/api/v1/health", timeout=5)
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "healthy":
                    self.log_result("Backend Health", True, f"Service: {data.get('service')}")
                    return True
            self.log_result("Backend Health", False, f"Status: {response.status_code}")
            return False
        except Exception as e:
            self.log_result("Backend Health", False, f"Error: {str(e)}")
            return False
    
    def test_backend_root(self) -> bool:
        """Test backend root endpoint"""
        try:
            response = requests.get(f"{self.backend_url}/", timeout=5)
            if response.status_code == 200:
                data = response.json()
                if "Swubs API" in data.get("message", ""):
                    self.log_result("Backend Root", True, f"Version: {data.get('version')}")
                    return True
            self.log_result("Backend Root", False, f"Status: {response.status_code}")
            return False
        except Exception as e:
            self.log_result("Backend Root", False, f"Error: {str(e)}")
            return False
    
    def test_backend_api_info(self) -> bool:
        """Test backend API info endpoint"""
        try:
            response = requests.get(f"{self.backend_url}/api", timeout=5)
            if response.status_code == 200:
                data = response.json()
                if data.get("service") == "Swubs API":
                    self.log_result("Backend API Info", True, f"API Version: {data.get('api_version')}")
                    return True
            self.log_result("Backend API Info", False, f"Status: {response.status_code}")
            return False
        except Exception as e:
            self.log_result("Backend API Info", False, f"Error: {str(e)}")
            return False
    
    def test_frontend_loading(self) -> bool:
        """Test frontend loading"""
        try:
            response = requests.get(self.frontend_url, timeout=5)
            if response.status_code == 200:
                content = response.text
                if "<!doctype html>" in content.lower() and "swubs" in content.lower():
                    self.log_result("Frontend Loading", True, "HTML page loads successfully")
                    return True
            self.log_result("Frontend Loading", False, f"Status: {response.status_code}")
            return False
        except Exception as e:
            self.log_result("Frontend Loading", False, f"Error: {str(e)}")
            return False
    
    def test_cors_configuration(self) -> bool:
        """Test CORS configuration"""
        try:
            headers = {"Origin": "http://localhost:3005"}
            response = requests.options(f"{self.backend_url}/api/v1/health", headers=headers, timeout=5)
            cors_headers = response.headers.get("Access-Control-Allow-Origin", "")
            if "localhost:3005" in cors_headers or "*" in cors_headers:
                self.log_result("CORS Configuration", True, "CORS properly configured")
                return True
            self.log_result("CORS Configuration", False, f"CORS headers: {cors_headers}")
            return False
        except Exception as e:
            self.log_result("CORS Configuration", False, f"Error: {str(e)}")
            return False
    
    def test_security_headers(self) -> bool:
        """Test security headers"""
        try:
            response = requests.get(f"{self.backend_url}/api/v1/health", timeout=5)
            headers = response.headers
            
            security_headers = [
                "x-content-type-options",
                "x-frame-options", 
                "x-xss-protection",
                "strict-transport-security"
            ]
            
            missing_headers = []
            for header in security_headers:
                if header not in headers:
                    missing_headers.append(header)
            
            if not missing_headers:
                self.log_result("Security Headers", True, "All security headers present")
                return True
            else:
                self.log_result("Security Headers", False, f"Missing: {', '.join(missing_headers)}")
                return False
        except Exception as e:
            self.log_result("Security Headers", False, f"Error: {str(e)}")
            return False
    
    def test_environment_configuration(self) -> bool:
        """Test environment configuration"""
        try:
            response = requests.get(f"{self.backend_url}/", timeout=5)
            if response.status_code == 200:
                data = response.json()
                features = data.get("features", {})
                environment = data.get("environment", "")
                
                if environment == "development":
                    enabled_features = [k for k, v in features.items() if v]
                    self.log_result("Environment Config", True, f"Dev mode, Features: {len(enabled_features)}")
                    return True
            self.log_result("Environment Config", False, "Invalid environment response")
            return False
        except Exception as e:
            self.log_result("Environment Config", False, f"Error: {str(e)}")
            return False
    
    def run_all_tests(self) -> Dict[str, Any]:
        """Run all validation tests"""
        print("🚀 Starting Swubs Application Validation...")
        print("=" * 50)
        
        # Test backend
        print("\n📡 Backend Tests:")
        backend_tests = [
            self.test_backend_health(),
            self.test_backend_root(),
            self.test_backend_api_info(),
            self.test_security_headers(),
            self.test_environment_configuration()
        ]
        
        # Test frontend
        print("\n🌐 Frontend Tests:")
        frontend_tests = [
            self.test_frontend_loading()
        ]
        
        # Test integration
        print("\n🔗 Integration Tests:")
        integration_tests = [
            self.test_cors_configuration()
        ]
        
        # Calculate results
        all_tests = backend_tests + frontend_tests + integration_tests
        passed = sum(all_tests)
        total = len(all_tests)
        
        print("\n" + "=" * 50)
        print(f"📊 Test Results: {passed}/{total} tests passed")
        
        if passed == total:
            print("🎉 All tests passed! Application is ready for development.")
            status = "success"
        else:
            print("⚠️  Some tests failed. Check the issues above.")
            status = "partial"
        
        return {
            "status": status,
            "passed": passed,
            "total": total,
            "success_rate": (passed / total) * 100,
            "results": self.results
        }

if __name__ == "__main__":
    validator = ApplicationValidator()
    results = validator.run_all_tests()
    
    # Exit with appropriate code
    if results["status"] == "success":
        sys.exit(0)
    else:
        sys.exit(1)