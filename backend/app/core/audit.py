"""
Comprehensive audit logging system for security and compliance
"""
import logging
import json
from typing import Any, Dict, Optional, List
from datetime import datetime
from enum import Enum
from pydantic import BaseModel
from fastapi import Request
from supabase import Client
from app.core.supabase import supabase_client

# Configure audit logger
audit_logger = logging.getLogger('audit')
audit_logger.setLevel(logging.INFO)

# Create audit log handler if not exists
if not audit_logger.handlers:
    handler = logging.StreamHandler()
    formatter = logging.Formatter(
        '%(asctime)s - AUDIT - %(levelname)s - %(message)s'
    )
    handler.setFormatter(formatter)
    audit_logger.addHandler(handler)

class AuditEventType(str, Enum):
    """Types of audit events"""
    # Authentication events
    LOGIN_SUCCESS = "login_success"
    LOGIN_FAILURE = "login_failure"
    LOGOUT = "logout"
    TOKEN_REFRESH = "token_refresh"
    PASSWORD_CHANGE = "password_change"
    
    # Transaction events
    TRANSFER_INITIATED = "transfer_initiated"
    TRANSFER_COMPLETED = "transfer_completed"
    TRANSFER_FAILED = "transfer_failed"
    BALANCE_UPDATE = "balance_update"
    
    # Escrow events
    ESCROW_CREATED = "escrow_created"
    ESCROW_RELEASED = "escrow_released"
    ESCROW_DISPUTED = "escrow_disputed"
    ESCROW_EXPIRED = "escrow_expired"
    PIN_VERIFICATION_SUCCESS = "pin_verification_success"
    PIN_VERIFICATION_FAILURE = "pin_verification_failure"
    
    # Marketplace events
    PRODUCT_CREATED = "product_created"
    PRODUCT_UPDATED = "product_updated"
    PRODUCT_DELETED = "product_deleted"
    PURCHASE_INITIATED = "purchase_initiated"
    
    # Referral events
    REFERRAL_CODE_GENERATED = "referral_code_generated"
    REFERRAL_SIGNUP = "referral_signup"
    COMMISSION_AWARDED = "commission_awarded"
    
    # Crypto events
    CRYPTO_SWAP_INITIATED = "crypto_swap_initiated"
    CRYPTO_SWAP_COMPLETED = "crypto_swap_completed"
    CRYPTO_SWAP_FAILED = "crypto_swap_failed"
    
    # Security events
    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"
    INVALID_TOKEN = "invalid_token"
    SUSPICIOUS_ACTIVITY = "suspicious_activity"
    CSRF_VIOLATION = "csrf_violation"
    INPUT_VALIDATION_FAILURE = "input_validation_failure"
    
    # Admin events
    ADMIN_ACTION = "admin_action"
    DATA_EXPORT = "data_export"
    CONFIGURATION_CHANGE = "configuration_change"

class AuditSeverity(str, Enum):
    """Severity levels for audit events"""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

class AuditEvent(BaseModel):
    """Audit event model"""
    event_type: AuditEventType
    severity: AuditSeverity
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    resource_id: Optional[str] = None
    resource_type: Optional[str] = None
    action: str
    details: Dict[str, Any] = {}
    timestamp: datetime
    request_id: Optional[str] = None
    endpoint: Optional[str] = None
    method: Optional[str] = None
    status_code: Optional[int] = None

class AuditLogger:
    """Centralized audit logging service"""
    
    def __init__(self):
        self.client: Client = supabase_client.service_client
    
    async def log_event(
        self,
        event_type: AuditEventType,
        severity: AuditSeverity,
        action: str,
        user_id: Optional[str] = None,
        resource_id: Optional[str] = None,
        resource_type: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        request: Optional[Request] = None
    ) -> bool:
        """Log an audit event"""
        try:
            # Extract request information if available
            ip_address = None
            user_agent = None
            session_id = None
            request_id = None
            endpoint = None
            method = None
            
            if request:
                ip_address = request.client.host if request.client else None
                user_agent = request.headers.get("user-agent")
                session_id = request.headers.get("x-session-id")
                request_id = getattr(request.state, 'request_id', None)
                endpoint = str(request.url.path)
                method = request.method
            
            # Create audit event
            event = AuditEvent(
                event_type=event_type,
                severity=severity,
                user_id=user_id,
                session_id=session_id,
                ip_address=ip_address,
                user_agent=user_agent,
                resource_id=resource_id,
                resource_type=resource_type,
                action=action,
                details=details or {},
                timestamp=datetime.utcnow(),
                request_id=request_id,
                endpoint=endpoint,
                method=method
            )
            
            # Log to structured logger
            audit_logger.info(
                f"AUDIT: {event_type.value} | User: {user_id or 'anonymous'} | "
                f"Action: {action} | IP: {ip_address or 'unknown'} | "
                f"Details: {json.dumps(details or {}, default=str)}"
            )
            
            # Store in database for long-term retention
            await self._store_audit_event(event)
            
            # Check for critical events that need immediate attention
            if severity == AuditSeverity.CRITICAL:
                await self._handle_critical_event(event)
            
            return True
            
        except Exception as e:
            # Never let audit logging break the main application
            audit_logger.error(f"Failed to log audit event: {e}")
            return False
    
    async def _store_audit_event(self, event: AuditEvent) -> bool:
        """Store audit event in database"""
        try:
            audit_data = {
                "event_type": event.event_type.value,
                "severity": event.severity.value,
                "user_id": event.user_id,
                "session_id": event.session_id,
                "ip_address": event.ip_address,
                "user_agent": event.user_agent,
                "resource_id": event.resource_id,
                "resource_type": event.resource_type,
                "action": event.action,
                "details": event.details,
                "timestamp": event.timestamp.isoformat(),
                "request_id": event.request_id,
                "endpoint": event.endpoint,
                "method": event.method,
                "status_code": event.status_code
            }
            
            result = self.client.table("audit_logs").insert(audit_data).execute()
            return bool(result.data)
            
        except Exception as e:
            audit_logger.error(f"Failed to store audit event in database: {e}")
            return False
    
    async def _handle_critical_event(self, event: AuditEvent):
        """Handle critical security events"""
        try:
            # Log critical event with special formatting
            audit_logger.critical(
                f"CRITICAL SECURITY EVENT: {event.event_type.value} | "
                f"User: {event.user_id} | IP: {event.ip_address} | "
                f"Action: {event.action} | Details: {json.dumps(event.details, default=str)}"
            )
            
            # In production, you might want to:
            # - Send alerts to security team
            # - Trigger automated responses
            # - Update threat detection systems
            
        except Exception as e:
            audit_logger.error(f"Failed to handle critical event: {e}")
    
    async def get_audit_logs(
        self,
        user_id: Optional[str] = None,
        event_type: Optional[AuditEventType] = None,
        severity: Optional[AuditSeverity] = None,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
        limit: int = 100,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """Retrieve audit logs with filtering"""
        try:
            query = self.client.table("audit_logs").select("*")
            
            if user_id:
                query = query.eq("user_id", user_id)
            
            if event_type:
                query = query.eq("event_type", event_type.value)
            
            if severity:
                query = query.eq("severity", severity.value)
            
            if start_date:
                query = query.gte("timestamp", start_date.isoformat())
            
            if end_date:
                query = query.lte("timestamp", end_date.isoformat())
            
            result = query.order("timestamp", desc=True).range(offset, offset + limit - 1).execute()
            
            return result.data or []
            
        except Exception as e:
            audit_logger.error(f"Failed to retrieve audit logs: {e}")
            return []
    
    async def get_security_summary(
        self,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None
    ) -> Dict[str, Any]:
        """Get security event summary"""
        try:
            query = self.client.table("audit_logs").select("event_type, severity, count(*)")
            
            if start_date:
                query = query.gte("timestamp", start_date.isoformat())
            
            if end_date:
                query = query.lte("timestamp", end_date.isoformat())
            
            # Group by event type and severity
            result = query.group_by("event_type, severity").execute()
            
            summary = {
                "total_events": 0,
                "by_severity": {"low": 0, "medium": 0, "high": 0, "critical": 0},
                "by_type": {},
                "security_events": 0
            }
            
            if result.data:
                for row in result.data:
                    event_type = row["event_type"]
                    severity = row["severity"]
                    count = row["count"]
                    
                    summary["total_events"] += count
                    summary["by_severity"][severity] += count
                    
                    if event_type not in summary["by_type"]:
                        summary["by_type"][event_type] = 0
                    summary["by_type"][event_type] += count
                    
                    # Count security-related events
                    if event_type in [
                        "rate_limit_exceeded", "invalid_token", "suspicious_activity",
                        "csrf_violation", "input_validation_failure"
                    ]:
                        summary["security_events"] += count
            
            return summary
            
        except Exception as e:
            audit_logger.error(f"Failed to get security summary: {e}")
            return {}

# Global audit logger instance
audit_service = AuditLogger()

# Convenience functions for common audit events
async def log_authentication_event(
    event_type: AuditEventType,
    user_id: Optional[str],
    success: bool,
    details: Optional[Dict[str, Any]] = None,
    request: Optional[Request] = None
):
    """Log authentication-related events"""
    severity = AuditSeverity.MEDIUM if success else AuditSeverity.HIGH
    action = "Authentication successful" if success else "Authentication failed"
    
    await audit_service.log_event(
        event_type=event_type,
        severity=severity,
        action=action,
        user_id=user_id,
        details=details,
        request=request
    )

async def log_transaction_event(
    event_type: AuditEventType,
    user_id: str,
    transaction_id: str,
    amount: float,
    success: bool,
    details: Optional[Dict[str, Any]] = None,
    request: Optional[Request] = None
):
    """Log transaction-related events"""
    severity = AuditSeverity.MEDIUM if success else AuditSeverity.HIGH
    action = f"Transaction {event_type.value}"
    
    transaction_details = {
        "transaction_id": transaction_id,
        "amount": amount,
        "success": success,
        **(details or {})
    }
    
    await audit_service.log_event(
        event_type=event_type,
        severity=severity,
        action=action,
        user_id=user_id,
        resource_id=transaction_id,
        resource_type="transaction",
        details=transaction_details,
        request=request
    )

async def log_security_event(
    event_type: AuditEventType,
    action: str,
    severity: AuditSeverity = AuditSeverity.HIGH,
    user_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    request: Optional[Request] = None
):
    """Log security-related events"""
    await audit_service.log_event(
        event_type=event_type,
        severity=severity,
        action=action,
        user_id=user_id,
        details=details,
        request=request
    )

async def log_admin_event(
    action: str,
    user_id: str,
    resource_id: Optional[str] = None,
    resource_type: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    request: Optional[Request] = None
):
    """Log administrative actions"""
    await audit_service.log_event(
        event_type=AuditEventType.ADMIN_ACTION,
        severity=AuditSeverity.MEDIUM,
        action=action,
        user_id=user_id,
        resource_id=resource_id,
        resource_type=resource_type,
        details=details,
        request=request
    )