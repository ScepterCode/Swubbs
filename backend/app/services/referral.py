from typing import Optional, List, Tuple, Dict, Any
from decimal import Decimal
from datetime import datetime, timedelta
import logging
import secrets
import string
from supabase import Client
from app.core.supabase import supabase_client
from app.services.sms import sms_service
from app.models.referral import (
    Referral, Commission, ReferralStats, ReferralTreeNode, 
    ReferralEarnings, ReferralAnalytics, ReferralPerformanceMetrics,
    ReferralLeaderboard, ReferralCampaign
)

logger = logging.getLogger(__name__)

class ReferralService:
    """Service for referral and affiliate system management"""
    
    def __init__(self):
        self.client: Client = supabase_client.service_client
        self.max_referral_levels = 3
        self.commission_rates = {
            1: Decimal('0.05'),  # 5% for direct referrals
            2: Decimal('0.03'),  # 3% for second level
            3: Decimal('0.02'),  # 2% for third level
        }
    
    async def generate_referral_code(self, user_id: str, custom_code: Optional[str] = None) -> Optional[str]:
        """Generate unique referral code for a user"""
        try:
            if custom_code:
                # Check if custom code is available
                existing = self.client.table("referrals").select("id").eq("referral_code", custom_code.upper()).execute()
                if existing.data:
                    return None  # Code already exists
                return custom_code.upper()
            
            # Use database function to generate unique code
            result = self.client.rpc("generate_referral_code", {"p_user_id": user_id}).execute()
            
            if result.data:
                return result.data
            return None
        except Exception as e:
            logger.error(f"Error generating referral code for user {user_id}: {e}")
            return None
    
    async def create_referral_code_for_user(self, user_id: str, custom_code: Optional[str] = None) -> Optional[str]:
        """Create a referral code entry for a user (for code generation)"""
        try:
            # Use the new database function
            result = self.client.rpc("create_referral_code_only", {
                "p_user_id": user_id,
                "p_custom_code": custom_code
            }).execute()
            
            if result.data:
                return result.data
            return None
        except Exception as e:
            logger.error(f"Error creating referral code for user {user_id}: {e}")
            return None
    
    async def create_referral_relationship(
        self, 
        referrer_id: str, 
        referred_id: str, 
        referral_code: str
    ) -> Optional[str]:
        """Create referral relationship between users"""
        try:
            # Use database function to create referral
            result = self.client.rpc("create_referral", {
                "p_referrer_id": referrer_id,
                "p_referred_id": referred_id,
                "p_referral_code": referral_code
            }).execute()
            
            if result.data:
                return result.data
            return None
        except Exception as e:
            logger.error(f"Error creating referral relationship: {e}")
            return None
    
    async def get_referrer_by_code(self, referral_code: str) -> Optional[str]:
        """Get referrer user ID by referral code"""
        try:
            result = self.client.table("referrals").select("referrer_id").eq(
                "referral_code", referral_code.upper()
            ).limit(1).execute()
            
            if result.data and len(result.data) > 0:
                return result.data[0]["referrer_id"]
            return None
        except Exception as e:
            logger.error(f"Error getting referrer by code {referral_code}: {e}")
            return None
    
    async def validate_referral_code(self, referral_code: str) -> Dict[str, Any]:
        """Validate referral code and return referrer information"""
        try:
            result = self.client.table("referrals").select(
                "referrer_id, commission_rate, profiles!referrals_referrer_id_fkey(phone, role)"
            ).eq("referral_code", referral_code.upper()).limit(1).execute()
            
            if result.data and len(result.data) > 0:
                referral_data = result.data[0]
                return {
                    "is_valid": True,
                    "referrer_id": referral_data["referrer_id"],
                    "referrer_phone": referral_data["profiles"]["phone"] if referral_data["profiles"] else None,
                    "commission_rate": Decimal(str(referral_data["commission_rate"])),
                    "error_message": None
                }
            
            return {
                "is_valid": False,
                "referrer_id": None,
                "referrer_phone": None,
                "commission_rate": None,
                "error_message": "Invalid referral code"
            }
        except Exception as e:
            logger.error(f"Error validating referral code {referral_code}: {e}")
            return {
                "is_valid": False,
                "referrer_id": None,
                "referrer_phone": None,
                "commission_rate": None,
                "error_message": "Validation error"
            }
    
    async def calculate_and_award_commission(
        self, 
        transaction_id: str, 
        referred_user_id: str, 
        transaction_amount: Decimal
    ) -> Dict[str, Any]:
        """Calculate and award commission for a transaction"""
        try:
            # Use database function to award commission
            result = self.client.rpc("award_commission", {
                "p_transaction_id": transaction_id,
                "p_referred_user_id": referred_user_id,
                "p_transaction_amount": float(transaction_amount)
            }).execute()
            
            if result.data:
                # Get the commissions that were awarded
                commissions_result = self.client.table("commissions").select("*").eq(
                    "transaction_id", transaction_id
                ).execute()
                
                commissions = []
                total_amount = Decimal('0')
                
                if commissions_result.data:
                    for comm_data in commissions_result.data:
                        commission = Commission(
                            id=comm_data["id"],
                            referrer_id=comm_data["referrer_id"],
                            referred_id=comm_data["referred_id"],
                            transaction_id=comm_data["transaction_id"],
                            amount=Decimal(str(comm_data["amount"])),
                            level=comm_data["level"],
                            created_at=datetime.fromisoformat(comm_data["created_at"].replace('Z', '+00:00'))
                        )
                        commissions.append(commission)
                        total_amount += commission.amount
                        
                        # Send SMS notification to referrer for level 1 commissions
                        if commission.level == 1:
                            referrer_profile = self.client.table("profiles").select("phone").eq("id", commission.referrer_id).single().execute()
                            referred_profile = self.client.table("profiles").select("phone").eq("id", commission.referred_id).single().execute()
                            
                            if referrer_profile.data and referred_profile.data:
                                await sms_service.send_referral_notification(
                                    to_phone=referrer_profile.data["phone"],
                                    referred_phone=referred_profile.data["phone"],
                                    commission_amount=float(commission.amount)
                                )
                
                return {
                    "success": True,
                    "commissions_awarded": commissions,
                    "total_commission_amount": total_amount,
                    "levels_processed": len(commissions)
                }
            
            return {
                "success": False,
                "commissions_awarded": [],
                "total_commission_amount": Decimal('0'),
                "levels_processed": 0,
                "error": "Failed to award commission"
            }
        except Exception as e:
            logger.error(f"Error calculating commission for transaction {transaction_id}: {e}")
            return {
                "success": False,
                "commissions_awarded": [],
                "total_commission_amount": Decimal('0'),
                "levels_processed": 0,
                "error": str(e)
            }
    
    async def get_referral_tree(self, user_id: str, max_depth: int = 3) -> List[ReferralTreeNode]:
        """Get referral tree for a user"""
        try:
            # Use database function to get referral tree
            result = self.client.rpc("get_referral_tree", {
                "p_user_id": user_id,
                "p_max_depth": max_depth
            }).execute()
            
            tree_nodes = []
            if result.data:
                for node_data in result.data:
                    # Get user profile information
                    profile_result = self.client.table("profiles").select("phone, role").eq(
                        "id", node_data["referred_id"]
                    ).single().execute()
                    
                    user_phone = None
                    user_role = None
                    if profile_result.data:
                        user_phone = profile_result.data["phone"]
                        user_role = profile_result.data["role"]
                    
                    tree_node = ReferralTreeNode(
                        level=node_data["level"],
                        referrer_id=node_data["referrer_id"],
                        referred_id=node_data["referred_id"],
                        referral_code=node_data["referral_code"],
                        created_at=datetime.fromisoformat(node_data["created_at"].replace('Z', '+00:00')),
                        total_commissions=Decimal(str(node_data["total_commissions"])),
                        user_phone=user_phone,
                        user_role=user_role
                    )
                    tree_nodes.append(tree_node)
            
            return tree_nodes
        except Exception as e:
            logger.error(f"Error getting referral tree for user {user_id}: {e}")
            return []
    
    async def get_referral_stats(self, user_id: str) -> Optional[ReferralStats]:
        """Get referral statistics for a user"""
        try:
            # Use database function to get referral stats
            result = self.client.rpc("get_referral_stats", {"p_user_id": user_id}).execute()
            
            if result.data and len(result.data) > 0:
                stats_data = result.data[0]
                return ReferralStats(
                    total_referrals=stats_data["total_referrals"],
                    direct_referrals=stats_data["direct_referrals"],
                    total_commissions=Decimal(str(stats_data["total_commissions"])),
                    this_month_commissions=Decimal(str(stats_data["this_month_commissions"])),
                    active_referrals=stats_data["active_referrals"]
                )
            return None
        except Exception as e:
            logger.error(f"Error getting referral stats for user {user_id}: {e}")
            return None
    
    async def get_referral_earnings_breakdown(self, user_id: str) -> Optional[ReferralEarnings]:
        """Get detailed earnings breakdown by level"""
        try:
            # Get earnings by level
            level_1_result = self.client.table("commissions").select("amount").eq(
                "referrer_id", user_id
            ).eq("level", 1).execute()
            
            level_2_result = self.client.table("commissions").select("amount").eq(
                "referrer_id", user_id
            ).eq("level", 2).execute()
            
            level_3_result = self.client.table("commissions").select("amount").eq(
                "referrer_id", user_id
            ).eq("level", 3).execute()
            
            level_1_earnings = sum(Decimal(str(c["amount"])) for c in level_1_result.data) if level_1_result.data else Decimal('0')
            level_2_earnings = sum(Decimal(str(c["amount"])) for c in level_2_result.data) if level_2_result.data else Decimal('0')
            level_3_earnings = sum(Decimal(str(c["amount"])) for c in level_3_result.data) if level_3_result.data else Decimal('0')
            
            total_earnings = level_1_earnings + level_2_earnings + level_3_earnings
            
            # For now, assume no pending payouts (would need separate payout tracking)
            pending_payouts = Decimal('0')
            
            return ReferralEarnings(
                level_1_earnings=level_1_earnings,
                level_2_earnings=level_2_earnings,
                level_3_earnings=level_3_earnings,
                total_earnings=total_earnings,
                pending_payouts=pending_payouts
            )
        except Exception as e:
            logger.error(f"Error getting earnings breakdown for user {user_id}: {e}")
            return None
    
    async def get_commission_history(
        self, 
        user_id: str, 
        page: int = 1, 
        page_size: int = 20,
        level_filter: Optional[int] = None
    ) -> Tuple[List[Commission], int]:
        """Get paginated commission history for a user"""
        try:
            offset = (page - 1) * page_size
            
            # Build query
            query = self.client.table("commissions").select("*").eq("referrer_id", user_id)
            count_query = self.client.table("commissions").select("id", count="exact").eq("referrer_id", user_id)
            
            if level_filter:
                query = query.eq("level", level_filter)
                count_query = count_query.eq("level", level_filter)
            
            # Execute queries
            result = query.order("created_at", desc=True).range(offset, offset + page_size - 1).execute()
            count_result = count_query.execute()
            
            commissions = []
            if result.data:
                for comm_data in result.data:
                    commission = Commission(
                        id=comm_data["id"],
                        referrer_id=comm_data["referrer_id"],
                        referred_id=comm_data["referred_id"],
                        transaction_id=comm_data["transaction_id"],
                        amount=Decimal(str(comm_data["amount"])),
                        level=comm_data["level"],
                        created_at=datetime.fromisoformat(comm_data["created_at"].replace('Z', '+00:00'))
                    )
                    commissions.append(commission)
            
            total_count = count_result.count if count_result.count else 0
            return commissions, total_count
        except Exception as e:
            logger.error(f"Error getting commission history for user {user_id}: {e}")
            return [], 0
    
    async def get_referral_analytics(
        self, 
        user_id: str, 
        period: str = "monthly",
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None
    ) -> Optional[ReferralAnalytics]:
        """Get referral analytics for a specific period"""
        try:
            if not start_date:
                if period == "daily":
                    start_date = datetime.now() - timedelta(days=1)
                elif period == "weekly":
                    start_date = datetime.now() - timedelta(weeks=1)
                else:  # monthly
                    start_date = datetime.now() - timedelta(days=30)
            
            if not end_date:
                end_date = datetime.now()
            
            # Get new referrals in period
            new_referrals_result = self.client.table("referrals").select("id", count="exact").eq(
                "referrer_id", user_id
            ).gte("created_at", start_date.isoformat()).lte("created_at", end_date.isoformat()).execute()
            
            # Get active referrals (those who made transactions in period)
            active_referrals_result = self.client.table("commissions").select(
                "referred_id", count="exact"
            ).eq("referrer_id", user_id).gte("created_at", start_date.isoformat()).lte(
                "created_at", end_date.isoformat()
            ).execute()
            
            # Get commission earned in period
            commission_result = self.client.table("commissions").select("amount").eq(
                "referrer_id", user_id
            ).gte("created_at", start_date.isoformat()).lte("created_at", end_date.isoformat()).execute()
            
            new_referrals = new_referrals_result.count if new_referrals_result.count else 0
            active_referrals = len(set(c["referred_id"] for c in active_referrals_result.data)) if active_referrals_result.data else 0
            commission_earned = sum(Decimal(str(c["amount"])) for c in commission_result.data) if commission_result.data else Decimal('0')
            
            # Calculate conversion rate
            conversion_rate = (active_referrals / new_referrals) if new_referrals > 0 else 0.0
            
            return ReferralAnalytics(
                period=period,
                new_referrals=new_referrals,
                active_referrals=active_referrals,
                commission_earned=commission_earned,
                conversion_rate=conversion_rate,
                top_performers=[]  # Could be implemented with additional queries
            )
        except Exception as e:
            logger.error(f"Error getting referral analytics for user {user_id}: {e}")
            return None
    
    async def get_leaderboard(self, limit: int = 10, period: str = "all_time") -> List[ReferralLeaderboard]:
        """Get referral leaderboard"""
        try:
            if period == "monthly":
                start_date = datetime.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
                date_filter = f"created_at.gte.{start_date.isoformat()}"
            else:
                date_filter = None
            
            # Get top referrers by total commissions
            query = """
                SELECT 
                    r.referrer_id,
                    p.phone,
                    COUNT(DISTINCT r.referred_id) as total_referrals,
                    COALESCE(SUM(c.amount), 0) as total_commissions,
                    COUNT(DISTINCT CASE WHEN c.created_at >= date_trunc('month', CURRENT_DATE) THEN r.referred_id END) as this_month_referrals,
                    COALESCE(SUM(CASE WHEN c.created_at >= date_trunc('month', CURRENT_DATE) THEN c.amount ELSE 0 END), 0) as this_month_commissions
                FROM referrals r
                LEFT JOIN commissions c ON c.referrer_id = r.referrer_id
                LEFT JOIN profiles p ON p.id = r.referrer_id
                GROUP BY r.referrer_id, p.phone
                ORDER BY total_commissions DESC
                LIMIT %s
            """
            
            # Note: This would need to be implemented as a stored procedure or using raw SQL
            # For now, we'll use a simpler approach with multiple queries
            
            # Get all referrers with their stats
            referrers_result = self.client.table("referrals").select(
                "referrer_id"
            ).execute()
            
            if not referrers_result.data:
                return []
            
            # Get unique referrers
            unique_referrers = list(set(r["referrer_id"] for r in referrers_result.data))
            
            leaderboard_data = []
            for referrer_id in unique_referrers[:limit]:
                stats = await self.get_referral_stats(referrer_id)
                if stats:
                    # Get user phone
                    profile_result = self.client.table("profiles").select("phone").eq("id", referrer_id).single().execute()
                    user_phone = profile_result.data["phone"] if profile_result.data else None
                    
                    leaderboard_data.append({
                        "user_id": referrer_id,
                        "user_phone": user_phone,
                        "total_referrals": stats.total_referrals,
                        "total_commissions": stats.total_commissions,
                        "this_month_referrals": stats.active_referrals,  # Approximation
                        "this_month_commissions": stats.this_month_commissions
                    })
            
            # Sort by total commissions
            leaderboard_data.sort(key=lambda x: x["total_commissions"], reverse=True)
            
            # Create leaderboard entries
            leaderboard = []
            for rank, data in enumerate(leaderboard_data, 1):
                entry = ReferralLeaderboard(
                    rank=rank,
                    user_id=data["user_id"],
                    user_phone=data["user_phone"],
                    total_referrals=data["total_referrals"],
                    total_commissions=data["total_commissions"],
                    this_month_referrals=data["this_month_referrals"],
                    this_month_commissions=data["this_month_commissions"]
                )
                leaderboard.append(entry)
            
            return leaderboard
        except Exception as e:
            logger.error(f"Error getting referral leaderboard: {e}")
            return []
    
    async def get_user_referral_code(self, user_id: str) -> Optional[str]:
        """Get existing referral code for a user"""
        try:
            result = self.client.rpc("get_user_referral_code", {"p_user_id": user_id}).execute()
            
            if result.data:
                return result.data
            return None
        except Exception as e:
            logger.error(f"Error getting referral code for user {user_id}: {e}")
            return None
    
    async def check_referral_eligibility(self, user_id: str, referred_user_id: str) -> Dict[str, Any]:
        """Check if a user is eligible for referral commission"""
        try:
            # Check if referral relationship exists
            result = self.client.table("referrals").select("*").eq(
                "referrer_id", user_id
            ).eq("referred_id", referred_user_id).execute()
            
            if result.data and len(result.data) > 0:
                return {
                    "eligible": True,
                    "relationship_exists": True,
                    "referral_data": result.data[0]
                }
            
            return {
                "eligible": False,
                "relationship_exists": False,
                "referral_data": None
            }
        except Exception as e:
            logger.error(f"Error checking referral eligibility: {e}")
            return {
                "eligible": False,
                "relationship_exists": False,
                "referral_data": None,
                "error": str(e)
            }

# Global referral service instance
referral_service = ReferralService()