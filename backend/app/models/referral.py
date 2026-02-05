from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from decimal import Decimal
from enum import Enum

class ReferralLevel(int, Enum):
    """Referral levels for multi-level tracking"""
    DIRECT = 1
    SECOND_LEVEL = 2
    THIRD_LEVEL = 3

class Referral(BaseModel):
    """Referral relationship model"""
    id: str
    referrer_id: str
    referred_id: str
    referral_code: str
    level: int = Field(..., ge=1, le=3)
    commission_rate: Decimal = Field(..., decimal_places=4, ge=0, le=1)
    created_at: datetime

class Commission(BaseModel):
    """Commission earnings model"""
    id: str
    referrer_id: str
    referred_id: str
    transaction_id: str
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    level: int = Field(..., ge=1, le=3)
    created_at: datetime

class ReferralCodeRequest(BaseModel):
    """Request model for generating referral code"""
    custom_code: Optional[str] = Field(None, min_length=4, max_length=12, pattern=r'^[A-Z0-9]+$')

class ReferralCodeResponse(BaseModel):
    """Response model for referral code generation"""
    referral_code: str
    referral_link: str
    created_at: datetime

class ReferralSignupRequest(BaseModel):
    """Request model for signing up with referral code"""
    referral_code: str = Field(..., min_length=4, max_length=12)
    phone: str = Field(..., pattern=r'^\+234\d{10}$')

class ReferralTreeNode(BaseModel):
    """Node in referral tree structure"""
    level: int
    referrer_id: str
    referred_id: str
    referral_code: str
    created_at: datetime
    total_commissions: Decimal = Field(..., decimal_places=2)
    user_phone: Optional[str] = None
    user_role: Optional[str] = None

class ReferralTreeResponse(BaseModel):
    """Response model for referral tree"""
    tree: List[ReferralTreeNode]
    total_levels: int
    total_referrals: int
    total_commissions: Decimal = Field(..., decimal_places=2)

class ReferralStats(BaseModel):
    """Referral statistics model"""
    total_referrals: int
    direct_referrals: int
    total_commissions: Decimal = Field(..., decimal_places=2)
    this_month_commissions: Decimal = Field(..., decimal_places=2)
    active_referrals: int

class ReferralEarnings(BaseModel):
    """Referral earnings breakdown"""
    level_1_earnings: Decimal = Field(..., decimal_places=2)
    level_2_earnings: Decimal = Field(..., decimal_places=2)
    level_3_earnings: Decimal = Field(..., decimal_places=2)
    total_earnings: Decimal = Field(..., decimal_places=2)
    pending_payouts: Decimal = Field(..., decimal_places=2)

class CommissionCalculationRequest(BaseModel):
    """Request model for commission calculation"""
    transaction_id: str
    referred_user_id: str
    transaction_amount: Decimal = Field(..., decimal_places=2, gt=0)

class CommissionCalculationResponse(BaseModel):
    """Response model for commission calculation"""
    commissions_awarded: List[Commission]
    total_commission_amount: Decimal = Field(..., decimal_places=2)
    levels_processed: int

class ReferralAnalytics(BaseModel):
    """Referral analytics model"""
    period: str  # 'daily', 'weekly', 'monthly'
    new_referrals: int
    active_referrals: int
    commission_earned: Decimal = Field(..., decimal_places=2)
    conversion_rate: float = Field(..., ge=0, le=1)
    top_performers: List[dict]

class ReferralPerformanceMetrics(BaseModel):
    """Performance metrics for referral system"""
    total_users_referred: int
    successful_conversions: int
    conversion_rate: float = Field(..., ge=0, le=1)
    average_commission_per_referral: Decimal = Field(..., decimal_places=2)
    lifetime_value: Decimal = Field(..., decimal_places=2)
    rank: Optional[int] = None

class PayoutRequest(BaseModel):
    """Request model for commission payout"""
    amount: Decimal = Field(..., decimal_places=2, gt=0)
    payout_method: str = Field(..., pattern=r'^(wallet|bank|crypto)$')
    bank_details: Optional[dict] = None

class PayoutResponse(BaseModel):
    """Response model for payout processing"""
    payout_id: str
    amount: Decimal = Field(..., decimal_places=2)
    status: str
    estimated_completion: datetime
    transaction_fee: Decimal = Field(..., decimal_places=2)

class ReferralLinkValidation(BaseModel):
    """Validation response for referral links"""
    is_valid: bool
    referrer_id: Optional[str] = None
    referrer_phone: Optional[str] = None
    commission_rate: Optional[Decimal] = None
    expires_at: Optional[datetime] = None
    error_message: Optional[str] = None

class BulkReferralImport(BaseModel):
    """Model for bulk referral import"""
    referrals: List[dict] = Field(..., min_items=1, max_items=100)
    validate_only: bool = False

class ReferralCampaign(BaseModel):
    """Referral campaign model for promotional periods"""
    id: str
    name: str
    description: Optional[str] = None
    bonus_commission_rate: Decimal = Field(..., decimal_places=4, ge=0, le=1)
    start_date: datetime
    end_date: datetime
    is_active: bool
    target_referrals: Optional[int] = None
    current_referrals: int = 0

class ReferralLeaderboard(BaseModel):
    """Leaderboard entry for top referrers"""
    rank: int
    user_id: str
    user_phone: Optional[str] = None
    total_referrals: int
    total_commissions: Decimal = Field(..., decimal_places=2)
    this_month_referrals: int
    this_month_commissions: Decimal = Field(..., decimal_places=2)