#!/usr/bin/env python3
"""
Validate the API setup without requiring database connection
"""

import sys
import os
import importlib.util

def validate_imports():
    """Validate that all modules can be imported"""
    modules_to_test = [
        'app.core.config',
        'app.core.exceptions', 
        'app.core.logging_config',
        'app.core.docs',
        'app.core.production',
        'app.services.sms'
    ]
    
    print("🔍 Validating module imports...")
    
    for module_name in modules_to_test:
        try:
            # Add backend directory to path
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            
            # Import module
            module = importlib.import_module(module_name)
            print(f"✅ {module_name}")
            
        except ImportError as e:
            print(f"❌ {module_name}: {e}")
            return False
        except Exception as e:
            print(f"⚠️  {module_name}: {e}")
    
    return True

def validate_configuration():
    """Validate configuration setup"""
    print("\n🔧 Validating configuration...")
    
    try:
        from app.core.config import settings
        print(f"✅ Environment: {settings.ENVIRONMENT}")
        print(f"✅ Rate limiting: {settings.RATE_LIMIT_ENABLED}")
        print(f"✅ Security headers: {settings.SECURITY_HEADERS_ENABLED}")
        print(f"✅ Audit logging: {settings.AUDIT_LOG_ENABLED}")
        return True
    except Exception as e:
        print(f"❌ Configuration error: {e}")
        return False

def validate_sms_service():
    """Validate SMS service setup"""
    print("\n📱 Validating SMS service...")
    
    try:
        from app.services.sms import SMSService
        sms = SMSService()
        print(f"✅ SMS service initialized")
        print(f"✅ SMS enabled: {sms.enabled}")
        return True
    except Exception as e:
        print(f"❌ SMS service error: {e}")
        return False

def validate_documentation():
    """Validate documentation setup"""
    print("\n📚 Validating documentation...")
    
    try:
        from app.core.docs import TAGS_METADATA, COMMON_RESPONSES
        print(f"✅ API tags: {len(TAGS_METADATA)} defined")
        print(f"✅ Common responses: {len(COMMON_RESPONSES)} defined")
        return True
    except Exception as e:
        print(f"❌ Documentation error: {e}")
        return False

def validate_production_readiness():
    """Validate production readiness"""
    print("\n🚀 Validating production readiness...")
    
    try:
        from app.core.production import ProductionReadinessChecker
        checker = ProductionReadinessChecker()
        print("✅ Production readiness checker initialized")
        return True
    except Exception as e:
        print(f"❌ Production readiness error: {e}")
        return False

def main():
    """Main validation function"""
    print("🔍 Swubs API Setup Validation")
    print("=" * 40)
    
    all_passed = True
    
    # Run all validations
    validations = [
        validate_imports,
        validate_configuration,
        validate_sms_service,
        validate_documentation,
        validate_production_readiness
    ]
    
    for validation in validations:
        if not validation():
            all_passed = False
    
    print("\n" + "=" * 40)
    
    if all_passed:
        print("🎉 All validations passed! API setup is ready.")
        print("\n📋 Next steps:")
        print("1. Set up environment variables (.env file)")
        print("2. Configure Supabase database")
        print("3. Set up Twilio SMS service")
        print("4. Run the development server: uvicorn app.main:app --reload")
        return 0
    else:
        print("❌ Some validations failed. Please fix the issues above.")
        return 1

if __name__ == "__main__":
    sys.exit(main())