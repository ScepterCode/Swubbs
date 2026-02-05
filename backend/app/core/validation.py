"""
Comprehensive input validation utilities and middleware
"""
import re
import html
import bleach
from typing import Any, Dict, List, Optional, Union
from pydantic import BaseModel, Field, validator
from fastapi import HTTPException, status
from decimal import Decimal, InvalidOperation
import logging

logger = logging.getLogger(__name__)

# Security patterns
PHONE_PATTERN = r'^\+234\d{10}$'
EMAIL_PATTERN = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
UUID_PATTERN = r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
ALPHANUMERIC_PATTERN = r'^[a-zA-Z0-9]+$'
SAFE_STRING_PATTERN = r'^[a-zA-Z0-9\s\-_.,!?()]+$'
PIN_PATTERN = r'^\d{4,8}$'
REFERRAL_CODE_PATTERN = r'^[A-Z0-9]{4,12}$'

# Dangerous patterns to block
SQL_INJECTION_PATTERNS = [
    r'(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION|SCRIPT)\b)',
    r'(--|#|/\*|\*/)',
    r'(\bOR\b.*=.*\bOR\b)',
    r'(\bAND\b.*=.*\bAND\b)',
    r'(\'.*\'|\".*\")',
    r'(\bxp_cmdshell\b|\bsp_executesql\b)',
]

XSS_PATTERNS = [
    r'<script[^>]*>.*?</script>',
    r'javascript:',
    r'on\w+\s*=',
    r'<iframe[^>]*>.*?</iframe>',
    r'<object[^>]*>.*?</object>',
    r'<embed[^>]*>.*?</embed>',
]

class ValidationError(HTTPException):
    """Custom validation error"""
    def __init__(self, detail: str, field: Optional[str] = None):
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Validation error{f' in field {field}' if field else ''}: {detail}"
        )

class SecurityValidator:
    """Security validation utilities"""
    
    @staticmethod
    def sanitize_string(value: str, max_length: int = 1000) -> str:
        """Sanitize string input to prevent XSS and injection attacks"""
        if not isinstance(value, str):
            raise ValidationError("Value must be a string")
        
        if len(value) > max_length:
            raise ValidationError(f"String too long (max {max_length} characters)")
        
        # Check for SQL injection patterns
        for pattern in SQL_INJECTION_PATTERNS:
            if re.search(pattern, value, re.IGNORECASE):
                logger.warning(f"Potential SQL injection attempt blocked: {value[:50]}...")
                raise ValidationError("Invalid characters detected")
        
        # Check for XSS patterns
        for pattern in XSS_PATTERNS:
            if re.search(pattern, value, re.IGNORECASE):
                logger.warning(f"Potential XSS attempt blocked: {value[:50]}...")
                raise ValidationError("Invalid HTML/JavaScript detected")
        
        # HTML escape and clean with bleach
        sanitized = html.escape(value)
        sanitized = bleach.clean(sanitized, tags=[], attributes={}, strip=True)
        
        return sanitized.strip()
    
    @staticmethod
    def validate_phone_number(phone: str) -> str:
        """Validate and normalize phone number"""
        if not isinstance(phone, str):
            raise ValidationError("Phone number must be a string")
        
        phone = phone.strip()
        if not re.match(PHONE_PATTERN, phone):
            raise ValidationError("Invalid phone number format. Use +234XXXXXXXXXX")
        
        return phone
    
    @staticmethod
    def validate_email(email: str) -> str:
        """Validate email format"""
        if not isinstance(email, str):
            raise ValidationError("Email must be a string")
        
        email = email.strip().lower()
        if not re.match(EMAIL_PATTERN, email):
            raise ValidationError("Invalid email format")
        
        return email
    
    @staticmethod
    def validate_uuid(uuid_str: str) -> str:
        """Validate UUID format"""
        if not isinstance(uuid_str, str):
            raise ValidationError("UUID must be a string")
        
        uuid_str = uuid_str.strip().lower()
        if not re.match(UUID_PATTERN, uuid_str):
            raise ValidationError("Invalid UUID format")
        
        return uuid_str
    
    @staticmethod
    def validate_decimal_amount(amount: Union[str, int, float, Decimal], min_value: Decimal = Decimal('0.01'), max_value: Decimal = Decimal('1000000.00')) -> Decimal:
        """Validate decimal amount with precision"""
        try:
            if isinstance(amount, str):
                amount = Decimal(amount)
            elif isinstance(amount, (int, float)):
                amount = Decimal(str(amount))
            elif not isinstance(amount, Decimal):
                raise ValidationError("Amount must be a valid number")
            
            # Check precision (max 2 decimal places)
            if amount.as_tuple().exponent < -2:
                raise ValidationError("Amount cannot have more than 2 decimal places")
            
            # Check range
            if amount < min_value:
                raise ValidationError(f"Amount must be at least {min_value}")
            
            if amount > max_value:
                raise ValidationError(f"Amount cannot exceed {max_value}")
            
            return amount
            
        except (InvalidOperation, ValueError) as e:
            raise ValidationError(f"Invalid amount format: {str(e)}")
    
    @staticmethod
    def validate_pin(pin: str) -> str:
        """Validate PIN format"""
        if not isinstance(pin, str):
            raise ValidationError("PIN must be a string")
        
        pin = pin.strip()
        if not re.match(PIN_PATTERN, pin):
            raise ValidationError("PIN must be 4-8 digits")
        
        return pin
    
    @staticmethod
    def validate_referral_code(code: str) -> str:
        """Validate referral code format"""
        if not isinstance(code, str):
            raise ValidationError("Referral code must be a string")
        
        code = code.strip().upper()
        if not re.match(REFERRAL_CODE_PATTERN, code):
            raise ValidationError("Referral code must be 4-12 alphanumeric characters")
        
        return code

class BaseValidatedModel(BaseModel):
    """Base model with enhanced validation"""
    
    class Config:
        # Validate on assignment
        validate_assignment = True
        # Use enum values
        use_enum_values = True
        # Allow population by field name
        allow_population_by_field_name = True
        # Strict validation
        anystr_strip_whitespace = True
        max_anystr_length = 10000

# Enhanced request models with comprehensive validation
class ValidatedTransferRequest(BaseValidatedModel):
    """Enhanced transfer request with comprehensive validation"""
    to_phone: str = Field(..., description="Recipient phone number")
    amount: Decimal = Field(..., description="Transfer amount", decimal_places=2, gt=0)
    description: Optional[str] = Field(None, max_length=500, description="Transfer description")
    
    @validator('to_phone')
    def validate_phone(cls, v):
        return SecurityValidator.validate_phone_number(v)
    
    @validator('amount')
    def validate_amount(cls, v):
        return SecurityValidator.validate_decimal_amount(v, Decimal('0.01'), Decimal('100000.00'))
    
    @validator('description')
    def validate_description(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 500)
        return v

class ValidatedEscrowCreateRequest(BaseValidatedModel):
    """Enhanced escrow creation request with comprehensive validation"""
    seller_id: str = Field(..., description="Seller user ID")
    amount: Decimal = Field(..., description="Escrow amount", decimal_places=2, gt=0)
    product_id: Optional[str] = Field(None, description="Product ID")
    expires_in_hours: int = Field(default=72, ge=1, le=168, description="Expiry in hours")
    description: Optional[str] = Field(None, max_length=1000, description="Escrow description")
    
    @validator('seller_id')
    def validate_seller_id(cls, v):
        return SecurityValidator.validate_uuid(v)
    
    @validator('amount')
    def validate_amount(cls, v):
        return SecurityValidator.validate_decimal_amount(v, Decimal('1.00'), Decimal('500000.00'))
    
    @validator('product_id')
    def validate_product_id(cls, v):
        if v is not None:
            return SecurityValidator.validate_uuid(v)
        return v
    
    @validator('description')
    def validate_description(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 1000)
        return v

class ValidatedEscrowReleaseRequest(BaseValidatedModel):
    """Enhanced escrow release request with comprehensive validation"""
    escrow_id: str = Field(..., description="Escrow ID")
    pin: str = Field(..., description="Release PIN")
    
    @validator('escrow_id')
    def validate_escrow_id(cls, v):
        return SecurityValidator.validate_uuid(v)
    
    @validator('pin')
    def validate_pin(cls, v):
        return SecurityValidator.validate_pin(v)

class ValidatedProductCreateRequest(BaseValidatedModel):
    """Enhanced product creation request with comprehensive validation"""
    name: str = Field(..., min_length=1, max_length=200, description="Product name")
    description: Optional[str] = Field(None, max_length=2000, description="Product description")
    price: Decimal = Field(..., description="Product price", decimal_places=2, gt=0)
    category: Optional[str] = Field(None, max_length=100, description="Product category")
    sub_brand: Optional[str] = Field(None, max_length=100, description="Sub-brand")
    image_urls: List[str] = Field(default_factory=list, max_items=10, description="Product images")
    
    @validator('name')
    def validate_name(cls, v):
        return SecurityValidator.sanitize_string(v, 200)
    
    @validator('description')
    def validate_description(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 2000)
        return v
    
    @validator('price')
    def validate_price(cls, v):
        return SecurityValidator.validate_decimal_amount(v, Decimal('0.01'), Decimal('10000000.00'))
    
    @validator('category')
    def validate_category(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 100)
        return v
    
    @validator('sub_brand')
    def validate_sub_brand(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 100)
        return v
    
    @validator('image_urls')
    def validate_image_urls(cls, v):
        if v:
            for url in v:
                if not isinstance(url, str) or len(url) > 2000:
                    raise ValidationError("Invalid image URL")
                # Basic URL validation
                if not url.startswith(('http://', 'https://')):
                    raise ValidationError("Image URL must start with http:// or https://")
        return v

class ValidatedReferralCodeRequest(BaseValidatedModel):
    """Enhanced referral code request with comprehensive validation"""
    custom_code: Optional[str] = Field(None, min_length=4, max_length=12, description="Custom referral code")
    
    @validator('custom_code')
    def validate_custom_code(cls, v):
        if v is not None:
            return SecurityValidator.validate_referral_code(v)
        return v

class ValidatedSwapRequest(BaseValidatedModel):
    """Enhanced crypto swap request with comprehensive validation"""
    from_currency: str = Field(..., description="Source currency")
    to_currency: str = Field(..., description="Target currency")
    from_amount: Decimal = Field(..., description="Amount to swap", decimal_places=8, gt=0)
    quote_id: Optional[str] = Field(None, description="Quote ID")
    user_notes: Optional[str] = Field(None, max_length=500, description="User notes")
    
    @validator('from_currency', 'to_currency')
    def validate_currency(cls, v):
        allowed_currencies = ['bitcoin', 'ethereum', 'usdt', 'naira', 'swubs']
        if v.lower() not in allowed_currencies:
            raise ValidationError(f"Currency must be one of: {', '.join(allowed_currencies)}")
        return v.lower()
    
    @validator('from_amount')
    def validate_amount(cls, v):
        return SecurityValidator.validate_decimal_amount(v, Decimal('0.00000001'), Decimal('1000000.00'))
    
    @validator('quote_id')
    def validate_quote_id(cls, v):
        if v is not None:
            return SecurityValidator.validate_uuid(v)
        return v
    
    @validator('user_notes')
    def validate_notes(cls, v):
        if v is not None:
            return SecurityValidator.sanitize_string(v, 500)
        return v

def validate_pagination_params(page: int = 1, page_size: int = 20) -> tuple[int, int]:
    """Validate pagination parameters"""
    if page < 1:
        raise ValidationError("Page must be >= 1")
    
    if page_size < 1 or page_size > 100:
        raise ValidationError("Page size must be between 1 and 100")
    
    return page, page_size

def validate_date_range(date_from: Optional[str] = None, date_to: Optional[str] = None) -> tuple[Optional[str], Optional[str]]:
    """Validate date range parameters"""
    date_pattern = r'^\d{4}-\d{2}-\d{2}$'
    
    if date_from and not re.match(date_pattern, date_from):
        raise ValidationError("date_from must be in YYYY-MM-DD format")
    
    if date_to and not re.match(date_pattern, date_to):
        raise ValidationError("date_to must be in YYYY-MM-DD format")
    
    return date_from, date_to