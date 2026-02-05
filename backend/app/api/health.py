from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from typing import Dict, Any, Optional
from datetime import datetime, timedelta
import asyncio
import logging
import psutil
import time
from app.core.supabase import supabase_client
from app.services.sms import sms_service
from app.core.config import settings

router = APIRouter()
logger = logging.getLogger(__name__)

class HealthChecker:
    """Comprehensive health check system"""
    
    def __init__(self):
        self.start_time = datetime.utcnow()
        self.last_health_check = None
        self.health_status = {}
    
    async def check_database_health(self) -> Dict[str, Any]:
        """Check database connectivity and performance"""
        try:
            start_time = time.time()
            
            # Simple connectivity test
            result = supabase_client.service_client.table("profiles").select("id").limit(1).execute()
            
            response_time = (time.time() - start_time) * 1000  # Convert to milliseconds
            
            return {
                "status": "healthy",
                "response_time_ms": round(response_time, 2),
                "connection": "active",
                "last_checked": datetime.utcnow().isoformat()
            }
        except Exception as e:
            logger.error(f"Database health check failed: {e}")
            return {
                "status": "unhealthy",
                "error": str(e),
                "connection": "failed",
                "last_checked": datetime.utcnow().isoformat()
            }
    
    async def check_sms_service_health(self) -> Dict[str, Any]:
        """Check SMS service availability"""
        try:
            if not sms_service.enabled:
                return {
                    "status": "disabled",
                    "message": "SMS service not configured",
                    "last_checked": datetime.utcnow().isoformat()
                }
            
            # Check Twilio credentials are configured
            if not all([sms_service.account_sid, sms_service.auth_token, sms_service.phone_number]):
                return {
                    "status": "misconfigured",
                    "message": "SMS credentials incomplete",
                    "last_checked": datetime.utcnow().isoformat()
                }
            
            return {
                "status": "healthy",
                "provider": "twilio",
                "configured": True,
                "last_checked": datetime.utcnow().isoformat()
            }
        except Exception as e:
            logger.error(f"SMS service health check failed: {e}")
            return {
                "status": "unhealthy",
                "error": str(e),
                "last_checked": datetime.utcnow().isoformat()
            }
    
    async def check_system_resources(self) -> Dict[str, Any]:
        """Check system resource usage"""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=1)
            
            # Memory usage
            memory = psutil.virtual_memory()
            memory_percent = memory.percent
            memory_available_gb = memory.available / (1024**3)
            
            # Disk usage
            disk = psutil.disk_usage('/')
            disk_percent = (disk.used / disk.total) * 100
            disk_free_gb = disk.free / (1024**3)
            
            # Determine overall status
            status = "healthy"
            warnings = []
            
            if cpu_percent > 80:
                status = "warning"
                warnings.append(f"High CPU usage: {cpu_percent}%")
            
            if memory_percent > 85:
                status = "warning"
                warnings.append(f"High memory usage: {memory_percent}%")
            
            if disk_percent > 90:
                status = "critical"
                warnings.append(f"Low disk space: {disk_percent}% used")
            
            return {
                "status": status,
                "cpu_percent": round(cpu_percent, 1),
                "memory_percent": round(memory_percent, 1),
                "memory_available_gb": round(memory_available_gb, 2),
                "disk_percent": round(disk_percent, 1),
                "disk_free_gb": round(disk_free_gb, 2),
                "warnings": warnings,
                "last_checked": datetime.utcnow().isoformat()
            }
        except Exception as e:
            logger.error(f"System resources health check failed: {e}")
            return {
                "status": "unhealthy",
                "error": str(e),
                "last_checked": datetime.utcnow().isoformat()
            }
    
    async def check_external_services(self) -> Dict[str, Any]:
        """Check external service dependencies"""
        services = {}
        
        # Check crypto API if enabled
        if settings.ENABLE_CRYPTO_SWAPS and settings.CRYPTO_API_BASE_URL:
            try:
                import httpx
                async with httpx.AsyncClient(timeout=5.0) as client:
                    response = await client.get(f"{settings.CRYPTO_API_BASE_URL}/health")
                    services["crypto_api"] = {
                        "status": "healthy" if response.status_code == 200 else "unhealthy",
                        "response_code": response.status_code,
                        "last_checked": datetime.utcnow().isoformat()
                    }
            except Exception as e:
                services["crypto_api"] = {
                    "status": "unhealthy",
                    "error": str(e),
                    "last_checked": datetime.utcnow().isoformat()
                }
        
        return services
    
    async def get_application_info(self) -> Dict[str, Any]:
        """Get application information"""
        uptime = datetime.utcnow() - self.start_time
        
        return {
            "name": "Swubs API",
            "version": "1.0.0",
            "environment": settings.ENVIRONMENT,
            "uptime_seconds": int(uptime.total_seconds()),
            "uptime_human": str(uptime).split('.')[0],  # Remove microseconds
            "started_at": self.start_time.isoformat(),
            "features": {
                "crypto_swaps": settings.ENABLE_CRYPTO_SWAPS,
                "referral_system": settings.ENABLE_REFERRAL_SYSTEM,
                "marketplace": settings.ENABLE_MARKETPLACE,
                "rate_limiting": settings.RATE_LIMIT_ENABLED,
                "security_headers": settings.SECURITY_HEADERS_ENABLED,
                "audit_logging": settings.AUDIT_LOG_ENABLED
            }
        }
    
    async def perform_comprehensive_health_check(self) -> Dict[str, Any]:
        """Perform comprehensive health check"""
        start_time = time.time()
        
        # Run all health checks concurrently
        database_task = asyncio.create_task(self.check_database_health())
        sms_task = asyncio.create_task(self.check_sms_service_health())
        system_task = asyncio.create_task(self.check_system_resources())
        external_task = asyncio.create_task(self.check_external_services())
        
        # Wait for all checks to complete
        database_health = await database_task
        sms_health = await sms_task
        system_health = await system_task
        external_health = await external_task
        
        # Get application info
        app_info = await self.get_application_info()
        
        # Determine overall status
        overall_status = "healthy"
        critical_issues = []
        warnings = []
        
        if database_health["status"] == "unhealthy":
            overall_status = "critical"
            critical_issues.append("Database connectivity failed")
        
        if system_health["status"] == "critical":
            overall_status = "critical"
            critical_issues.extend(system_health.get("warnings", []))
        elif system_health["status"] == "warning":
            if overall_status != "critical":
                overall_status = "warning"
            warnings.extend(system_health.get("warnings", []))
        
        if sms_health["status"] == "unhealthy":
            warnings.append("SMS service unavailable")
        
        # Check external services
        for service_name, service_health in external_health.items():
            if service_health["status"] == "unhealthy":
                warnings.append(f"{service_name} unavailable")
        
        check_duration = (time.time() - start_time) * 1000
        
        health_report = {
            "status": overall_status,
            "timestamp": datetime.utcnow().isoformat(),
            "check_duration_ms": round(check_duration, 2),
            "application": app_info,
            "services": {
                "database": database_health,
                "sms": sms_health,
                "system": system_health,
                "external": external_health
            }
        }
        
        if critical_issues:
            health_report["critical_issues"] = critical_issues
        
        if warnings:
            health_report["warnings"] = warnings
        
        # Cache the result
        self.last_health_check = datetime.utcnow()
        self.health_status = health_report
        
        return health_report

# Global health checker instance
health_checker = HealthChecker()

@router.get("/health", summary="Basic health check")
async def health_check():
    """Basic health check endpoint"""
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "service": "Swubs API",
        "version": "1.0.0"
    }

@router.get("/health/detailed", summary="Detailed health check")
async def detailed_health_check():
    """Detailed health check with all service dependencies"""
    try:
        health_report = await health_checker.perform_comprehensive_health_check()
        
        # Return appropriate HTTP status based on health
        if health_report["status"] == "critical":
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=health_report
            )
        elif health_report["status"] == "warning":
            return JSONResponse(
                status_code=status.HTTP_200_OK,
                content=health_report
            )
        else:
            return JSONResponse(
                status_code=status.HTTP_200_OK,
                content=health_report
            )
    
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "critical",
                "timestamp": datetime.utcnow().isoformat(),
                "error": "Health check system failure",
                "details": str(e) if not settings.is_production() else None
            }
        )

@router.get("/health/ready", summary="Readiness probe")
async def readiness_check():
    """Kubernetes readiness probe endpoint"""
    try:
        # Check critical dependencies
        database_health = await health_checker.check_database_health()
        
        if database_health["status"] == "unhealthy":
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "ready": False,
                    "reason": "Database unavailable",
                    "timestamp": datetime.utcnow().isoformat()
                }
            )
        
        return {
            "ready": True,
            "timestamp": datetime.utcnow().isoformat()
        }
    
    except Exception as e:
        logger.error(f"Readiness check failed: {e}")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "ready": False,
                "reason": "Readiness check failed",
                "timestamp": datetime.utcnow().isoformat()
            }
        )

@router.get("/health/live", summary="Liveness probe")
async def liveness_check():
    """Kubernetes liveness probe endpoint"""
    return {
        "alive": True,
        "timestamp": datetime.utcnow().isoformat(),
        "uptime_seconds": int((datetime.utcnow() - health_checker.start_time).total_seconds())
    }

@router.get("/metrics", summary="Application metrics")
async def get_metrics():
    """Get application metrics for monitoring"""
    try:
        system_health = await health_checker.check_system_resources()
        app_info = await health_checker.get_application_info()
        
        return {
            "timestamp": datetime.utcnow().isoformat(),
            "application": {
                "uptime_seconds": app_info["uptime_seconds"],
                "version": app_info["version"],
                "environment": app_info["environment"]
            },
            "system": {
                "cpu_percent": system_health.get("cpu_percent", 0),
                "memory_percent": system_health.get("memory_percent", 0),
                "disk_percent": system_health.get("disk_percent", 0)
            },
            "features": app_info["features"]
        }
    
    except Exception as e:
        logger.error(f"Metrics collection failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Metrics collection failed"
        )

@router.get("/ping")
async def ping():
    """Simple ping endpoint"""
    return {"message": "pong", "timestamp": datetime.utcnow()}