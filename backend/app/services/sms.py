from typing import Optional, Dict, Any
import logging
import os
import asyncio
from datetime import datetime, timedelta
from twilio.rest import Client
from twilio.base.exceptions import TwilioException

logger = logging.getLogger(__name__)

class SMSService:
    """Service for sending SMS messages via Twilio with retry mechanisms"""
    
    def __init__(self):
        self.account_sid = os.getenv("TWILIO_ACCOUNT_SID")
        self.auth_token = os.getenv("TWILIO_AUTH_TOKEN")
        self.phone_number = os.getenv("TWILIO_PHONE_NUMBER")
        self.max_retries = int(os.getenv("SMS_MAX_RETRIES", "3"))
        self.retry_delay = int(os.getenv("SMS_RETRY_DELAY_SECONDS", "5"))
        
        if self.account_sid and self.auth_token and self.phone_number:
            self.client = Client(self.account_sid, self.auth_token)
            self.enabled = True
            logger.info("SMS service initialized with Twilio")
        else:
            logger.warning("Twilio credentials not configured. SMS functionality disabled.")
            self.client = None
            self.enabled = False
    
    
    async def _send_sms_with_retry(
        self, 
        to_phone: str, 
        message_body: str,
        retry_count: int = 0
    ) -> Dict[str, Any]:
        """Send SMS with retry mechanism"""
        if not self.enabled:
            logger.warning(f"SMS not enabled. Would send message to {to_phone}")
            return {"success": False, "error": "SMS service not enabled"}
        
        try:
            message = self.client.messages.create(
                body=message_body,
                from_=self.phone_number,
                to=to_phone
            )
            
            logger.info(f"SMS sent successfully to {to_phone}. Message SID: {message.sid}")
            return {
                "success": True, 
                "message_sid": message.sid,
                "status": message.status
            }
            
        except TwilioException as e:
            logger.error(f"Twilio error sending SMS to {to_phone} (attempt {retry_count + 1}): {e}")
            
            # Retry logic for recoverable errors
            if retry_count < self.max_retries and self._is_retryable_error(e):
                logger.info(f"Retrying SMS to {to_phone} in {self.retry_delay} seconds...")
                await asyncio.sleep(self.retry_delay)
                return await self._send_sms_with_retry(to_phone, message_body, retry_count + 1)
            
            return {"success": False, "error": str(e), "retry_count": retry_count}
            
        except Exception as e:
            logger.error(f"Unexpected error sending SMS to {to_phone}: {e}")
            return {"success": False, "error": str(e)}
    
    def _is_retryable_error(self, error: TwilioException) -> bool:
        """Determine if a Twilio error is retryable"""
        # Retry on temporary network issues, rate limits, etc.
        retryable_codes = [20429, 20003, 21610, 30001, 30002, 30003]
        return hasattr(error, 'code') and error.code in retryable_codes
    
    async def send_otp_sms(
        self, 
        to_phone: str, 
        otp_code: str,
        expires_in_minutes: int = 10
    ) -> Dict[str, Any]:
        """Send OTP verification code via SMS"""
        message_body = (
            f"🔐 Your Swubs verification code is: {otp_code}\n"
            f"This code expires in {expires_in_minutes} minutes. "
            f"Don't share this code with anyone."
        )
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"OTP sent to {to_phone}")
        else:
            logger.error(f"Failed to send OTP to {to_phone}: {result.get('error')}")
        
        return result
    
    async def send_invitation_sms(
        self, 
        to_phone: str, 
        sender_phone: str, 
        amount: float,
        app_url: str = "https://swubs.app"
    ) -> Dict[str, Any]:
        """Send SMS invitation to unregistered user"""
        message_body = (
            f"🎉 You've received {amount} Swubs tokens from {sender_phone}! "
            f"Join Swubs to claim your tokens: {app_url}"
        )
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"Invitation SMS sent to {to_phone}")
        else:
            logger.error(f"Failed to send invitation to {to_phone}: {result.get('error')}")
        
        return result
    
    
    async def send_transfer_notification(
        self, 
        to_phone: str, 
        sender_phone: str, 
        amount: float
    ) -> Dict[str, Any]:
        """Send SMS notification for completed transfer"""
        message_body = (
            f"💰 You received {amount} Swubs tokens from {sender_phone}. "
            f"Check your wallet for the updated balance."
        )
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"Transfer notification sent to {to_phone}")
        else:
            logger.error(f"Failed to send transfer notification to {to_phone}: {result.get('error')}")
        
        return result
    
    async def send_escrow_notification(
        self, 
        to_phone: str, 
        notification_type: str,
        amount: float,
        pin: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send SMS notification for escrow events"""
        if notification_type == "created":
            message_body = (
                f"🔒 Escrow created for {amount} Swubs tokens. "
                f"Your PIN is: {pin}. Share this with the buyer when you deliver the item."
            )
        elif notification_type == "released":
            message_body = (
                f"✅ Escrow released! You received {amount} Swubs tokens. "
                f"Check your wallet for the updated balance."
            )
        elif notification_type == "expired":
            message_body = (
                f"⏰ Escrow expired. {amount} Swubs tokens returned to buyer. "
                f"Contact support if you need assistance."
            )
        else:
            message_body = f"📦 Escrow update: {notification_type} for {amount} Swubs tokens."
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"Escrow notification ({notification_type}) sent to {to_phone}")
        else:
            logger.error(f"Failed to send escrow notification to {to_phone}: {result.get('error')}")
        
        return result
    
    async def send_security_alert(
        self, 
        to_phone: str, 
        alert_type: str,
        details: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send SMS for critical security events"""
        if alert_type == "login_attempt":
            message_body = (
                f"🚨 New login attempt on your Swubs account. "
                f"If this wasn't you, secure your account immediately."
            )
        elif alert_type == "password_change":
            message_body = (
                f"🔐 Your Swubs account password was changed. "
                f"If you didn't make this change, contact support immediately."
            )
        elif alert_type == "large_transaction":
            message_body = (
                f"💸 Large transaction alert: {details}. "
                f"If you didn't authorize this, contact support immediately."
            )
        else:
            message_body = f"🚨 Security alert: {alert_type}. {details or 'Check your account.'}"
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"Security alert ({alert_type}) sent to {to_phone}")
        else:
            logger.error(f"Failed to send security alert to {to_phone}: {result.get('error')}")
        
        return result
    
    async def send_referral_notification(
        self, 
        to_phone: str, 
        referred_phone: str,
        commission_amount: float
    ) -> Dict[str, Any]:
        """Send SMS notification for referral commissions"""
        message_body = (
            f"🎯 Great news! {referred_phone} joined through your referral. "
            f"You earned {commission_amount} Swubs tokens commission!"
        )
        
        result = await self._send_sms_with_retry(to_phone, message_body)
        if result["success"]:
            logger.info(f"Referral notification sent to {to_phone}")
        else:
            logger.error(f"Failed to send referral notification to {to_phone}: {result.get('error')}")
        
        return result

# Global SMS service instance
sms_service = SMSService()