from typing import Optional, List
from decimal import Decimal
from datetime import datetime, timedelta
import logging
from supabase import Client
from app.core.supabase import supabase_client
from app.core.security import generate_secure_pin, hash_pin, verify_pin
from app.models.escrow import Escrow, EscrowStatus
from app.models.wallet import TransactionType, TransactionStatus
from app.services.wallet import wallet_service
from app.services.sms import sms_service

logger = logging.getLogger(__name__)

class EscrowService:
    """Service for escrow transaction management with secure PIN handling"""
    
    def __init__(self):
        self.client: Client = supabase_client.service_client
    
    async def create_escrow(
        self,
        buyer_id: str,
        seller_id: str,
        amount: Decimal,
        expires_in_hours: int = 72,
        product_id: Optional[str] = None,
        description: Optional[str] = None
    ) -> Optional[dict]:
        """Create escrow transaction with fund locking"""
        try:
            # Validate users exist
            buyer_result = self.client.table("profiles").select("id").eq("id", buyer_id).single().execute()
            seller_result = self.client.table("profiles").select("id").eq("id", seller_id).single().execute()
            
            if not buyer_result.data or not seller_result.data:
                return {"success": False, "error": "Invalid buyer or seller ID"}
            
            # Check buyer has sufficient balance
            buyer_balance = await wallet_service.get_balance(buyer_id)
            if not buyer_balance or buyer_balance.amount < amount:
                return {"success": False, "error": "Insufficient balance"}
            
            # Generate secure PIN for seller
            pin = generate_secure_pin(6)
            pin_hash, salt = hash_pin(pin)
            
            # Calculate expiration time
            expires_at = datetime.utcnow() + timedelta(hours=expires_in_hours)
            
            # Create transaction record
            transaction_id = await wallet_service.create_transaction(
                transaction_type=TransactionType.PURCHASE,
                amount=amount,
                from_user_id=buyer_id,
                to_user_id=seller_id,
                metadata={
                    "description": description,
                    "product_id": product_id,
                    "escrow_protected": True
                }
            )
            
            if not transaction_id:
                return {"success": False, "error": "Failed to create transaction"}
            
            # Create escrow record with secure PIN hash and salt
            escrow_data = {
                "transaction_id": transaction_id,
                "buyer_id": buyer_id,
                "seller_id": seller_id,
                "amount": float(amount),
                "pin_hash": pin_hash,
                "pin_salt": salt,  # Store salt for verification
                "status": EscrowStatus.LOCKED.value,
                "expires_at": expires_at.isoformat()
            }
            
            escrow_result = self.client.table("escrows").insert(escrow_data).execute()
            
            if not escrow_result.data or len(escrow_result.data) == 0:
                return {"success": False, "error": "Failed to create escrow"}
            
            escrow_id = escrow_result.data[0]["id"]
            
            # Lock buyer's balance using database function
            try:
                lock_result = self.client.rpc("lock_balance_for_escrow", {
                    "p_user_id": buyer_id,
                    "p_amount": float(amount),
                    "p_escrow_id": escrow_id
                }).execute()
                
                if not lock_result.data:
                    # Cleanup on failure
                    self.client.table("escrows").delete().eq("id", escrow_id).execute()
                    await wallet_service.update_transaction_status(transaction_id, TransactionStatus.FAILED)
                    return {"success": False, "error": "Failed to lock balance"}
                
            except Exception as e:
                # Cleanup on failure
                self.client.table("escrows").delete().eq("id", escrow_id).execute()
                await wallet_service.update_transaction_status(transaction_id, TransactionStatus.FAILED)
                logger.error(f"Error locking balance for escrow: {e}")
                return {"success": False, "error": "Failed to lock balance"}
            
            # Get seller phone for SMS notification
            seller_profile = self.client.table("profiles").select("phone").eq("id", seller_id).single().execute()
            seller_phone = seller_profile.data.get("phone") if seller_profile.data else None
            
            # Send SMS notification to seller with PIN
            if seller_phone:
                await sms_service.send_escrow_notification(
                    to_phone=seller_phone,
                    notification_type="created",
                    amount=float(amount),
                    pin=pin
                )
            
            return {
                "success": True,
                "escrow_id": escrow_id,
                "transaction_id": transaction_id,
                "pin": pin,  # Return PIN to seller
                "expires_at": expires_at.isoformat(),
                "message": f"Escrow created successfully. Funds locked until {expires_at.strftime('%Y-%m-%d %H:%M UTC')}"
            }
            
        except Exception as e:
            logger.error(f"Error creating escrow: {e}")
            return {"success": False, "error": "Internal server error"}
    
    async def release_escrow(self, escrow_id: str, pin: str) -> dict:
        """Release escrowed funds with secure PIN verification"""
        try:
            # Get escrow details including salt
            escrow_result = self.client.table("escrows").select("*").eq("id", escrow_id).single().execute()
            
            if not escrow_result.data:
                return {"success": False, "error": "Escrow not found"}
            
            escrow_data = escrow_result.data
            stored_pin_hash = escrow_data.get("pin_hash")
            pin_salt = escrow_data.get("pin_salt")
            
            if not stored_pin_hash or not pin_salt:
                return {"success": False, "error": "Invalid escrow data"}
            
            # Verify PIN using secure comparison
            if not verify_pin(pin, stored_pin_hash, pin_salt):
                logger.warning(f"Invalid PIN attempt for escrow {escrow_id}")
                return {"success": False, "error": "Invalid PIN"}
            
            # Use database function to release escrow
            result = self.client.rpc("release_escrow_balance", {
                "p_escrow_id": escrow_id,
                "p_pin_hash": stored_pin_hash
            }).execute()
            
            if result.data is True:
                # Get seller phone for SMS notification
                seller_profile = self.client.table("profiles").select("phone").eq("id", escrow_data["seller_id"]).single().execute()
                seller_phone = seller_profile.data.get("phone") if seller_profile.data else None
                
                # Send SMS notification to seller
                if seller_phone:
                    await sms_service.send_escrow_notification(
                        to_phone=seller_phone,
                        notification_type="released",
                        amount=float(escrow_data["amount"])
                    )
                
                return {
                    "success": True,
                    "message": "Escrow released successfully. Funds transferred to seller."
                }
            elif result.data is False:
                return {
                    "success": False,
                    "error": "Escrow has expired. Funds returned to buyer."
                }
            else:
                return {
                    "success": False,
                    "error": "Failed to release escrow"
                }
                
        except Exception as e:
            logger.error(f"Error releasing escrow {escrow_id}: {e}")
            if "Invalid PIN" in str(e):
                return {"success": False, "error": "Invalid PIN"}
            elif "Escrow not found" in str(e):
                return {"success": False, "error": "Escrow not found or already processed"}
            return {"success": False, "error": "Internal server error"}
    
    async def get_escrow(self, escrow_id: str, user_id: str) -> Optional[Escrow]:
        """Get escrow details if user has access"""
        try:
            result = self.client.table("escrows").select("*").eq("id", escrow_id).or_(
                f"buyer_id.eq.{user_id},seller_id.eq.{user_id}"
            ).single().execute()
            
            if result.data:
                return Escrow(
                    id=result.data["id"],
                    transaction_id=result.data["transaction_id"],
                    buyer_id=result.data["buyer_id"],
                    seller_id=result.data["seller_id"],
                    amount=Decimal(str(result.data["amount"])),
                    pin_hash=result.data.get("pin_hash"),
                    status=EscrowStatus(result.data["status"]),
                    expires_at=datetime.fromisoformat(result.data["expires_at"].replace('Z', '+00:00')) if result.data.get("expires_at") else None,
                    created_at=datetime.fromisoformat(result.data["created_at"].replace('Z', '+00:00')),
                    updated_at=datetime.fromisoformat(result.data["updated_at"].replace('Z', '+00:00'))
                )
            return None
        except Exception as e:
            logger.error(f"Error getting escrow {escrow_id}: {e}")
            return None
    
    async def get_user_escrows(
        self, 
        user_id: str, 
        status: Optional[EscrowStatus] = None,
        as_buyer: bool = True,
        as_seller: bool = True
    ) -> List[Escrow]:
        """Get escrows for a user as buyer and/or seller"""
        try:
            query = self.client.table("escrows").select("*")
            
            # Build user filter
            user_filters = []
            if as_buyer:
                user_filters.append(f"buyer_id.eq.{user_id}")
            if as_seller:
                user_filters.append(f"seller_id.eq.{user_id}")
            
            if user_filters:
                query = query.or_(",".join(user_filters))
            else:
                return []  # No role specified
            
            # Apply status filter
            if status:
                query = query.eq("status", status.value)
            
            result = query.order("created_at", desc=True).execute()
            
            escrows = []
            if result.data:
                for escrow_data in result.data:
                    escrows.append(Escrow(
                        id=escrow_data["id"],
                        transaction_id=escrow_data["transaction_id"],
                        buyer_id=escrow_data["buyer_id"],
                        seller_id=escrow_data["seller_id"],
                        amount=Decimal(str(escrow_data["amount"])),
                        pin_hash=escrow_data.get("pin_hash"),
                        status=EscrowStatus(escrow_data["status"]),
                        expires_at=datetime.fromisoformat(escrow_data["expires_at"].replace('Z', '+00:00')) if escrow_data.get("expires_at") else None,
                        created_at=datetime.fromisoformat(escrow_data["created_at"].replace('Z', '+00:00')),
                        updated_at=datetime.fromisoformat(escrow_data["updated_at"].replace('Z', '+00:00'))
                    ))
            
            return escrows
        except Exception as e:
            logger.error(f"Error getting user escrows for {user_id}: {e}")
            return []
    
    async def dispute_escrow(self, escrow_id: str, user_id: str, reason: str) -> dict:
        """Mark escrow as disputed"""
        try:
            # Verify user has access to this escrow
            escrow = await self.get_escrow(escrow_id, user_id)
            if not escrow:
                return {"success": False, "error": "Escrow not found or access denied"}
            
            # Only allow disputes on locked escrows
            if escrow.status != EscrowStatus.LOCKED:
                return {"success": False, "error": "Can only dispute locked escrows"}
            
            # Update escrow status
            result = self.client.table("escrows").update({
                "status": EscrowStatus.DISPUTED.value,
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", escrow_id).execute()
            
            if result.data and len(result.data) > 0:
                # Update transaction metadata with dispute info
                await wallet_service.update_transaction_status(escrow.transaction_id, TransactionStatus.PENDING)
                
                return {
                    "success": True,
                    "message": "Escrow marked as disputed. Admin review required."
                }
            
            return {"success": False, "error": "Failed to update escrow status"}
            
        except Exception as e:
            logger.error(f"Error disputing escrow {escrow_id}: {e}")
            return {"success": False, "error": "Internal server error"}
    
    async def process_expired_escrows(self) -> int:
        """Process expired escrows and return funds to buyers"""
        try:
            # Find expired locked escrows
            result = self.client.table("escrows").select("*").eq(
                "status", EscrowStatus.LOCKED.value
            ).lt("expires_at", datetime.utcnow().isoformat()).execute()
            
            processed_count = 0
            
            if result.data:
                for escrow_data in result.data:
                    escrow_id = escrow_data["id"]
                    buyer_id = escrow_data["buyer_id"]
                    amount = Decimal(str(escrow_data["amount"]))
                    transaction_id = escrow_data["transaction_id"]
                    
                    try:
                        # Return funds to buyer
                        refund_success = await wallet_service.update_balance(buyer_id, amount)
                        
                        if refund_success:
                            # Update escrow status
                            self.client.table("escrows").update({
                                "status": EscrowStatus.EXPIRED.value,
                                "updated_at": datetime.utcnow().isoformat()
                            }).eq("id", escrow_id).execute()
                            
                            # Update transaction status
                            await wallet_service.update_transaction_status(transaction_id, TransactionStatus.CANCELLED)
                            
                            # Send SMS notification to buyer about expiration
                            buyer_profile = self.client.table("profiles").select("phone").eq("id", buyer_id).single().execute()
                            buyer_phone = buyer_profile.data.get("phone") if buyer_profile.data else None
                            
                            if buyer_phone:
                                await sms_service.send_escrow_notification(
                                    to_phone=buyer_phone,
                                    notification_type="expired",
                                    amount=float(amount)
                                )
                            
                            processed_count += 1
                            logger.info(f"Processed expired escrow {escrow_id}, refunded {amount} to buyer {buyer_id}")
                        
                    except Exception as e:
                        logger.error(f"Error processing expired escrow {escrow_id}: {e}")
                        continue
            
            return processed_count
            
        except Exception as e:
            logger.error(f"Error processing expired escrows: {e}")
            return 0

# Global escrow service instance
escrow_service = EscrowService()