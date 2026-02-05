from fastapi import APIRouter, HTTPException, Depends, Query
from typing import Optional, List
from decimal import Decimal
import logging
from datetime import datetime
from app.core.auth import get_current_user, get_current_user_profile
from app.services.referral import referral_service
from app.models.referral import (
    ReferralCodeRequest, ReferralCodeResponse, ReferralSignupRequest,
    ReferralTreeResponse, ReferralStats, ReferralEarnings,
    CommissionCalculationRequest, CommissionCalculationResponse,
    ReferralAnalytics, ReferralLeaderboard, ReferralLinkValidation,
    Commission
)

logger = logging.getLogger(__name__)
router = APIRouter()

@router.post("/generate-code", response_model=ReferralCodeResponse)
async def generate_referral_code(
    request: ReferralCodeRequest,
    current_user: dict = Depends(get_current_user_profile)
):
    """Generate a unique referral code for the current user"""
    try:
        # Check if user already has a referral code
        existing_code = await referral_service.get_user_referral_code(current_user["id"])
        
        if existing_code:
            return ReferralCodeResponse(
                referral_code=existing_code,
                referral_link=f"https://swubs.app/signup?ref={existing_code}",
                created_at=datetime.now()  # This should be the actual creation date
            )
        
        # Generate new code
        referral_code = await referral_service.create_referral_code_for_user(
            user_id=current_user["id"],
            custom_code=request.custom_code
        )
        
        if not referral_code:
            if request.custom_code:
                raise HTTPException(
                    status_code=400, 
                    detail="Custom referral code is already taken"
                )
            else:
                raise HTTPException(
                    status_code=500, 
                    detail="Failed to generate referral code"
                )
        
        return ReferralCodeResponse(
            referral_code=referral_code,
            referral_link=f"https://swubs.app/signup?ref={referral_code}",
            created_at=datetime.now()
        )
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating referral code for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/validate-code/{referral_code}", response_model=ReferralLinkValidation)
async def validate_referral_code(referral_code: str):
    """Validate a referral code and return referrer information"""
    try:
        validation_result = await referral_service.validate_referral_code(referral_code)
        
        return ReferralLinkValidation(
            is_valid=validation_result["is_valid"],
            referrer_id=validation_result["referrer_id"],
            referrer_phone=validation_result["referrer_phone"],
            commission_rate=validation_result["commission_rate"],
            error_message=validation_result["error_message"]
        )
    
    except Exception as e:
        logger.error(f"Error validating referral code {referral_code}: {e}")
        return ReferralLinkValidation(
            is_valid=False,
            error_message="Validation error occurred"
        )

@router.post("/signup-with-code")
async def signup_with_referral_code(
    request: ReferralSignupRequest,
    current_user: dict = Depends(get_current_user_profile)
):
    """Process signup with referral code"""
    try:
        # Validate referral code
        validation = await referral_service.validate_referral_code(request.referral_code)
        
        if not validation["is_valid"]:
            raise HTTPException(
                status_code=400, 
                detail=validation["error_message"] or "Invalid referral code"
            )
        
        referrer_id = validation["referrer_id"]
        
        # Prevent self-referral
        if referrer_id == current_user["id"]:
            raise HTTPException(status_code=400, detail="Cannot refer yourself")
        
        # Create referral relationship
        referral_id = await referral_service.create_referral_relationship(
            referrer_id=referrer_id,
            referred_id=current_user["id"],
            referral_code=request.referral_code
        )
        
        if not referral_id:
            raise HTTPException(
                status_code=400, 
                detail="Failed to create referral relationship. You may already be referred by someone else."
            )
        
        return {
            "success": True,
            "referral_id": referral_id,
            "referrer_id": referrer_id,
            "message": "Successfully signed up with referral code"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing signup with referral code: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/stats", response_model=ReferralStats)
async def get_referral_stats(current_user: dict = Depends(get_current_user_profile)):
    """Get referral statistics for the current user"""
    try:
        stats = await referral_service.get_referral_stats(current_user["id"])
        
        if not stats:
            # Return empty stats if user has no referrals
            return ReferralStats(
                total_referrals=0,
                direct_referrals=0,
                total_commissions=Decimal('0'),
                this_month_commissions=Decimal('0'),
                active_referrals=0
            )
        
        return stats
    
    except Exception as e:
        logger.error(f"Error getting referral stats for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/earnings", response_model=ReferralEarnings)
async def get_referral_earnings(current_user: dict = Depends(get_current_user_profile)):
    """Get detailed referral earnings breakdown"""
    try:
        earnings = await referral_service.get_referral_earnings_breakdown(current_user["id"])
        
        if not earnings:
            # Return empty earnings if user has no commissions
            return ReferralEarnings(
                level_1_earnings=Decimal('0'),
                level_2_earnings=Decimal('0'),
                level_3_earnings=Decimal('0'),
                total_earnings=Decimal('0'),
                pending_payouts=Decimal('0')
            )
        
        return earnings
    
    except Exception as e:
        logger.error(f"Error getting referral earnings for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/tree", response_model=ReferralTreeResponse)
async def get_referral_tree(
    max_depth: int = Query(3, ge=1, le=5),
    current_user: dict = Depends(get_current_user_profile)
):
    """Get referral tree for the current user"""
    try:
        tree_nodes = await referral_service.get_referral_tree(
            user_id=current_user["id"],
            max_depth=max_depth
        )
        
        total_levels = max((node.level for node in tree_nodes), default=0)
        total_referrals = len(tree_nodes)
        total_commissions = sum(node.total_commissions for node in tree_nodes)
        
        return ReferralTreeResponse(
            tree=tree_nodes,
            total_levels=total_levels,
            total_referrals=total_referrals,
            total_commissions=total_commissions
        )
    
    except Exception as e:
        logger.error(f"Error getting referral tree for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/commissions")
async def get_commission_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    level: Optional[int] = Query(None, ge=1, le=3),
    current_user: dict = Depends(get_current_user_profile)
):
    """Get paginated commission history for the current user"""
    try:
        commissions, total_count = await referral_service.get_commission_history(
            user_id=current_user["id"],
            page=page,
            page_size=page_size,
            level_filter=level
        )
        
        has_next = (page * page_size) < total_count
        
        return {
            "commissions": commissions,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "has_next": has_next
        }
    
    except Exception as e:
        logger.error(f"Error getting commission history for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/calculate-commission", response_model=CommissionCalculationResponse)
async def calculate_commission(
    request: CommissionCalculationRequest,
    current_user: dict = Depends(get_current_user_profile)
):
    """Calculate and award commission for a transaction (internal use)"""
    try:
        # This endpoint should typically be called internally by the system
        # For security, we might want to restrict this to admin users or internal services
        
        result = await referral_service.calculate_and_award_commission(
            transaction_id=request.transaction_id,
            referred_user_id=request.referred_user_id,
            transaction_amount=request.transaction_amount
        )
        
        if not result["success"]:
            raise HTTPException(
                status_code=400, 
                detail=result.get("error", "Failed to calculate commission")
            )
        
        return CommissionCalculationResponse(
            commissions_awarded=result["commissions_awarded"],
            total_commission_amount=result["total_commission_amount"],
            levels_processed=result["levels_processed"]
        )
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error calculating commission: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/analytics", response_model=ReferralAnalytics)
async def get_referral_analytics(
    period: str = Query("monthly", regex="^(daily|weekly|monthly)$"),
    current_user: dict = Depends(get_current_user_profile)
):
    """Get referral analytics for the current user"""
    try:
        analytics = await referral_service.get_referral_analytics(
            user_id=current_user["id"],
            period=period
        )
        
        if not analytics:
            # Return empty analytics
            return ReferralAnalytics(
                period=period,
                new_referrals=0,
                active_referrals=0,
                commission_earned=Decimal('0'),
                conversion_rate=0.0,
                top_performers=[]
            )
        
        return analytics
    
    except Exception as e:
        logger.error(f"Error getting referral analytics for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/leaderboard")
async def get_referral_leaderboard(
    limit: int = Query(10, ge=1, le=50),
    period: str = Query("all_time", regex="^(all_time|monthly)$")
):
    """Get referral leaderboard"""
    try:
        leaderboard = await referral_service.get_leaderboard(
            limit=limit,
            period=period
        )
        
        return {
            "leaderboard": leaderboard,
            "period": period,
            "total_entries": len(leaderboard)
        }
    
    except Exception as e:
        logger.error(f"Error getting referral leaderboard: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/my-code")
async def get_my_referral_code(current_user: dict = Depends(get_current_user_profile)):
    """Get the current user's referral code"""
    try:
        referral_code = await referral_service.get_user_referral_code(current_user["id"])
        
        if not referral_code:
            return {
                "has_code": False,
                "referral_code": None,
                "referral_link": None,
                "message": "No referral code generated yet"
            }
        
        return {
            "has_code": True,
            "referral_code": referral_code,
            "referral_link": f"https://swubs.app/signup?ref={referral_code}",
            "message": "Referral code found"
        }
    
    except Exception as e:
        logger.error(f"Error getting referral code for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/eligibility/{referred_user_id}")
async def check_referral_eligibility(
    referred_user_id: str,
    current_user: dict = Depends(get_current_user_profile)
):
    """Check if current user is eligible for commission from a referred user"""
    try:
        eligibility = await referral_service.check_referral_eligibility(
            user_id=current_user["id"],
            referred_user_id=referred_user_id
        )
        
        return eligibility
    
    except Exception as e:
        logger.error(f"Error checking referral eligibility: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/dashboard")
async def get_referral_dashboard(current_user: dict = Depends(get_current_user_profile)):
    """Get comprehensive referral dashboard data"""
    try:
        # Get all dashboard data in parallel
        stats = await referral_service.get_referral_stats(current_user["id"])
        earnings = await referral_service.get_referral_earnings_breakdown(current_user["id"])
        analytics = await referral_service.get_referral_analytics(current_user["id"], "monthly")
        referral_code = await referral_service.get_user_referral_code(current_user["id"])
        
        # Get recent commissions
        recent_commissions, _ = await referral_service.get_commission_history(
            user_id=current_user["id"],
            page=1,
            page_size=5
        )
        
        return {
            "stats": stats or ReferralStats(
                total_referrals=0,
                direct_referrals=0,
                total_commissions=Decimal('0'),
                this_month_commissions=Decimal('0'),
                active_referrals=0
            ),
            "earnings": earnings or ReferralEarnings(
                level_1_earnings=Decimal('0'),
                level_2_earnings=Decimal('0'),
                level_3_earnings=Decimal('0'),
                total_earnings=Decimal('0'),
                pending_payouts=Decimal('0')
            ),
            "analytics": analytics or ReferralAnalytics(
                period="monthly",
                new_referrals=0,
                active_referrals=0,
                commission_earned=Decimal('0'),
                conversion_rate=0.0,
                top_performers=[]
            ),
            "referral_code": referral_code,
            "referral_link": f"https://swubs.app/signup?ref={referral_code}" if referral_code else None,
            "recent_commissions": recent_commissions
        }
    
    except Exception as e:
        logger.error(f"Error getting referral dashboard for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")