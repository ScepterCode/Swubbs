from typing import Optional, List, Tuple
from decimal import Decimal
from datetime import datetime
import logging
from supabase import Client
from app.core.supabase import supabase_client
from app.models.wallet import Balance, Transaction, TransactionType, TransactionStatus
from app.services.sms import sms_service
from app.services.referral import referral_service

logger = logging.getLogger(__name__)

class WalletService:
    """Service for wallet balance management with atomic operations"""
    
    def __init__(self):
        self.client: Client = supabase_client.service_client
    
    async def get_balance(self, user_id: str) -> Optional[Balance]:
        """Get current balance for a user"""
        try:
            result = self.client.table("balances").select("*").eq("user_id", user_id).single().execute()
            
            if result.data:
                return Balance(
                    user_id=result.data["user_id"],
                    amount=Decimal(str(result.data["amount"])),
                    updated_at=datetime.fromisoformat(result.data["updated_at"].replace('Z', '+00:00'))
                )
            return None
        except Exception as e:
            logger.error(f"Error getting balance for user {user_id}: {e}")
            return None
    
    async def update_balance(self, user_id: str, amount: Decimal) -> bool:
        """Update balance atomically using database function"""
        try:
            # Use the database function for atomic balance updates
            result = self.client.rpc("update_balance", {
                "p_user_id": user_id,
                "p_amount": float(amount)
            }).execute()
            
            return result.data is True
        except Exception as e:
            logger.error(f"Error updating balance for user {user_id}: {e}")
            return False
    
    async def transfer_balance(
        self, 
        from_user_id: str, 
        to_user_id: str, 
        amount: Decimal,
        transaction_id: Optional[str] = None
    ) -> bool:
        """Transfer balance between users atomically"""
        try:
            # Use the database function for atomic transfers
            result = self.client.rpc("transfer_balance", {
                "p_from_user_id": from_user_id,
                "p_to_user_id": to_user_id,
                "p_amount": float(amount),
                "p_transaction_id": transaction_id
            }).execute()
            
            return result.data is True
        except Exception as e:
            logger.error(f"Error transferring balance from {from_user_id} to {to_user_id}: {e}")
            return False
    
    async def create_transaction(
        self,
        transaction_type: TransactionType,
        amount: Decimal,
        from_user_id: Optional[str] = None,
        to_user_id: Optional[str] = None,
        metadata: Optional[dict] = None
    ) -> Optional[str]:
        """Create a new transaction record"""
        try:
            transaction_data = {
                "type": transaction_type.value,
                "amount": float(amount),
                "status": TransactionStatus.PENDING.value,
                "metadata": metadata or {}
            }
            
            if from_user_id:
                transaction_data["from_user_id"] = from_user_id
            if to_user_id:
                transaction_data["to_user_id"] = to_user_id
            
            result = self.client.table("transactions").insert(transaction_data).execute()
            
            if result.data and len(result.data) > 0:
                return result.data[0]["id"]
            return None
        except Exception as e:
            logger.error(f"Error creating transaction: {e}")
            return None
    
    async def update_transaction_status(
        self, 
        transaction_id: str, 
        status: TransactionStatus
    ) -> bool:
        """Update transaction status"""
        try:
            result = self.client.table("transactions").update({
                "status": status.value,
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", transaction_id).execute()
            
            return len(result.data) > 0
        except Exception as e:
            logger.error(f"Error updating transaction {transaction_id} status: {e}")
            return False
    
    async def get_transaction_history(
        self, 
        user_id: str, 
        page: int = 1, 
        page_size: int = 20,
        transaction_type: Optional[TransactionType] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None
    ) -> Tuple[List[Transaction], int]:
        """Get paginated and filtered transaction history for a user"""
        try:
            # Calculate offset
            offset = (page - 1) * page_size
            
            # Build base query
            query = self.client.table("transactions").select("*")
            count_query = self.client.table("transactions").select("id", count="exact")
            
            # Filter by user (sender or receiver)
            user_filter = f"from_user_id.eq.{user_id},to_user_id.eq.{user_id}"
            query = query.or_(user_filter)
            count_query = count_query.or_(user_filter)
            
            # Apply filters
            if transaction_type:
                query = query.eq("type", transaction_type.value)
                count_query = count_query.eq("type", transaction_type.value)
            
            if status:
                query = query.eq("status", status)
                count_query = count_query.eq("status", status)
            
            if date_from:
                query = query.gte("created_at", f"{date_from}T00:00:00Z")
                count_query = count_query.gte("created_at", f"{date_from}T00:00:00Z")
            
            if date_to:
                query = query.lte("created_at", f"{date_to}T23:59:59Z")
                count_query = count_query.lte("created_at", f"{date_to}T23:59:59Z")
            
            # Apply search filter (search in metadata description and recipient phone)
            if search:
                # Use ilike for case-insensitive search in JSONB metadata
                search_filter = f"metadata->>description.ilike.%{search}%,metadata->>recipient_phone.ilike.%{search}%"
                query = query.or_(search_filter)
                count_query = count_query.or_(search_filter)
            
            # Execute queries
            result = query.order("created_at", desc=True).range(offset, offset + page_size - 1).execute()
            count_result = count_query.execute()
            
            transactions = []
            if result.data:
                for tx_data in result.data:
                    transactions.append(Transaction(
                        id=tx_data["id"],
                        type=TransactionType(tx_data["type"]),
                        from_user_id=tx_data.get("from_user_id"),
                        to_user_id=tx_data.get("to_user_id"),
                        amount=Decimal(str(tx_data["amount"])),
                        status=TransactionStatus(tx_data["status"]),
                        metadata=tx_data.get("metadata", {}),
                        created_at=datetime.fromisoformat(tx_data["created_at"].replace('Z', '+00:00')),
                        updated_at=datetime.fromisoformat(tx_data["updated_at"].replace('Z', '+00:00'))
                    ))
            
            total_count = count_result.count if count_result.count else 0
            
            return transactions, total_count
        except Exception as e:
            logger.error(f"Error getting transaction history for user {user_id}: {e}")
            return [], 0
    
    async def get_user_by_phone(self, phone: str) -> Optional[str]:
        """Get user ID by phone number"""
        try:
            result = self.client.table("profiles").select("id").eq("phone", phone).single().execute()
            
            if result.data:
                return result.data["id"]
            return None
        except Exception as e:
            logger.error(f"Error getting user by phone {phone}: {e}")
            return None
    
    async def create_pending_transfer(
        self,
        from_user_id: str,
        to_phone: str,
        amount: Decimal,
        description: Optional[str] = None
    ) -> Optional[str]:
        """Create a pending transfer for unregistered user"""
        try:
            transaction_data = {
                "type": TransactionType.TRANSFER.value,
                "from_user_id": from_user_id,
                "amount": float(amount),
                "status": TransactionStatus.PENDING.value,
                "metadata": {
                    "recipient_phone": to_phone,
                    "description": description,
                    "pending_registration": True
                }
            }
            
            result = self.client.table("transactions").insert(transaction_data).execute()
            
            if result.data and len(result.data) > 0:
                return result.data[0]["id"]
            return None
        except Exception as e:
            logger.error(f"Error creating pending transfer: {e}")
            return None
    
    async def process_pending_transfers_for_user(self, user_id: str, phone: str) -> int:
        """Process all pending transfers for a newly registered user"""
        try:
            # Find all pending transfers for this phone number
            result = self.client.table("transactions").select("*").eq(
                "status", TransactionStatus.PENDING.value
            ).contains(
                "metadata", {"recipient_phone": phone, "pending_registration": True}
            ).execute()
            
            processed_count = 0
            
            if result.data:
                for tx_data in result.data:
                    transaction_id = tx_data["id"]
                    from_user_id = tx_data["from_user_id"]
                    amount = Decimal(str(tx_data["amount"]))
                    
                    # Update transaction with recipient user ID
                    update_result = self.client.table("transactions").update({
                        "to_user_id": user_id,
                        "metadata": {
                            **tx_data["metadata"],
                            "pending_registration": False
                        }
                    }).eq("id", transaction_id).execute()
                    
                    if update_result.data:
                        # Execute the transfer
                        transfer_success = await self.transfer_balance(
                            from_user_id=from_user_id,
                            to_user_id=user_id,
                            amount=amount,
                            transaction_id=transaction_id
                        )
                        
                        if transfer_success:
                            # Complete transaction and award commissions
                            await self.complete_transaction_with_commission(
                                transaction_id=transaction_id,
                                to_user_id=user_id,
                                amount=amount
                            )
                            processed_count += 1
                            logger.info(f"Processed pending transfer {transaction_id} for user {user_id}")
                        else:
                            # Mark transaction as failed
                            await self.update_transaction_status(transaction_id, TransactionStatus.FAILED)
                            logger.error(f"Failed to process pending transfer {transaction_id}")
            
            return processed_count
        except Exception as e:
            logger.error(f"Error processing pending transfers for user {user_id}: {e}")
            return 0
    
    async def initiate_transfer_with_invitation(
        self,
        from_user_id: str,
        from_phone: str,
        to_phone: str,
        amount: Decimal,
        description: Optional[str] = None
    ) -> dict:
        """Initiate transfer with SMS invitation if recipient not registered"""
        try:
            # Check if recipient exists
            recipient_id = await self.get_user_by_phone(to_phone)
            
            if recipient_id:
                # Direct transfer to registered user
                transaction_id = await self.create_transaction(
                    transaction_type=TransactionType.TRANSFER,
                    amount=amount,
                    from_user_id=from_user_id,
                    to_user_id=recipient_id,
                    metadata={
                        "description": description,
                        "recipient_phone": to_phone
                    }
                )
                
                if not transaction_id:
                    return {"success": False, "error": "Failed to create transaction"}
                
                # Execute transfer
                transfer_success = await self.transfer_balance(
                    from_user_id=from_user_id,
                    to_user_id=recipient_id,
                    amount=amount,
                    transaction_id=transaction_id
                )
                
                if transfer_success:
                    # Complete transaction and award commissions
                    await self.complete_transaction_with_commission(
                        transaction_id=transaction_id,
                        to_user_id=recipient_id,
                        amount=amount
                    )
                    
                    # Send notification SMS
                    sms_result = await sms_service.send_transfer_notification(
                        to_phone=to_phone,
                        sender_phone=from_phone,
                        amount=float(amount)
                    )
                    
                    return {
                        "success": True,
                        "transaction_id": transaction_id,
                        "message": f"Successfully transferred {amount} tokens to {to_phone}",
                        "recipient_registered": True
                    }
                else:
                    await self.update_transaction_status(transaction_id, TransactionStatus.FAILED)
                    return {"success": False, "error": "Transfer failed"}
            
            else:
                # Create pending transfer and send invitation
                # First deduct from sender's balance
                sender_balance = await self.get_balance(from_user_id)
                if not sender_balance or sender_balance.amount < amount:
                    return {"success": False, "error": "Insufficient balance"}
                
                # Deduct amount from sender (will be held until recipient registers)
                deduct_success = await self.update_balance(from_user_id, -amount)
                if not deduct_success:
                    return {"success": False, "error": "Failed to deduct balance"}
                
                # Create pending transfer record
                transaction_id = await self.create_pending_transfer(
                    from_user_id=from_user_id,
                    to_phone=to_phone,
                    amount=amount,
                    description=description
                )
                
                if not transaction_id:
                    # Refund the amount
                    await self.update_balance(from_user_id, amount)
                    return {"success": False, "error": "Failed to create pending transfer"}
                
                # Send SMS invitation
                sms_result = await sms_service.send_invitation_sms(
                    to_phone=to_phone,
                    sender_phone=from_phone,
                    amount=float(amount)
                )
                
                return {
                    "success": True,
                    "transaction_id": transaction_id,
                    "message": f"Transfer initiated. SMS invitation sent to {to_phone}",
                    "recipient_registered": False,
                    "sms_sent": sms_result.get("success", False),
                    "sms_details": sms_result
                }
                
        except Exception as e:
            logger.error(f"Error initiating transfer with invitation: {e}")
            return {"success": False, "error": "Internal server error"}

    async def get_transaction_by_id(self, transaction_id: str, user_id: str) -> Optional[Transaction]:
        """Get a specific transaction by ID if user has access to it"""
        try:
            result = self.client.table("transactions").select("*").eq("id", transaction_id).or_(
                f"from_user_id.eq.{user_id},to_user_id.eq.{user_id}"
            ).single().execute()
            
            if result.data:
                return Transaction(
                    id=result.data["id"],
                    type=TransactionType(result.data["type"]),
                    from_user_id=result.data.get("from_user_id"),
                    to_user_id=result.data.get("to_user_id"),
                    amount=Decimal(str(result.data["amount"])),
                    status=TransactionStatus(result.data["status"]),
                    metadata=result.data.get("metadata", {}),
                    created_at=datetime.fromisoformat(result.data["created_at"].replace('Z', '+00:00')),
                    updated_at=datetime.fromisoformat(result.data["updated_at"].replace('Z', '+00:00'))
                )
            return None
        except Exception as e:
            logger.error(f"Error getting transaction {transaction_id}: {e}")
            return None
    
    async def complete_transaction_with_commission(
        self,
        transaction_id: str,
        to_user_id: str,
        amount: Decimal
    ) -> bool:
        """Complete a transaction and award referral commissions"""
        try:
            # Update transaction status to completed
            success = await self.update_transaction_status(transaction_id, TransactionStatus.COMPLETED)
            
            if success:
                # Award referral commissions
                commission_result = await referral_service.calculate_and_award_commission(
                    transaction_id=transaction_id,
                    referred_user_id=to_user_id,
                    transaction_amount=amount
                )
                
                if commission_result["success"]:
                    logger.info(f"Awarded {commission_result['total_commission_amount']} in commissions for transaction {transaction_id}")
                else:
                    logger.warning(f"Failed to award commissions for transaction {transaction_id}: {commission_result.get('error')}")
            
            return success
        except Exception as e:
            logger.error(f"Error completing transaction with commission {transaction_id}: {e}")
            return False

    async def cancel_transaction(self, transaction_id: str) -> bool:
        """Cancel a pending transaction and refund the sender"""
        try:
            # Get transaction details
            result = self.client.table("transactions").select("*").eq("id", transaction_id).single().execute()
            
            if not result.data:
                return False
            
            transaction = result.data
            
            # Only cancel pending transactions
            if transaction["status"] != TransactionStatus.PENDING.value:
                return False
            
            # If it's a pending transfer with deducted balance, refund the sender
            if (transaction["type"] == TransactionType.TRANSFER.value and 
                transaction.get("metadata", {}).get("pending_registration")):
                
                # Refund the sender
                refund_success = await self.update_balance(
                    transaction["from_user_id"], 
                    Decimal(str(transaction["amount"]))
                )
                
                if not refund_success:
                    return False
            
            # Update transaction status to cancelled
            update_result = self.client.table("transactions").update({
                "status": TransactionStatus.CANCELLED.value,
                "updated_at": datetime.utcnow().isoformat()
            }).eq("id", transaction_id).execute()
            
            return len(update_result.data) > 0
            
        except Exception as e:
            logger.error(f"Error cancelling transaction {transaction_id}: {e}")
            return False

# Global wallet service instance
wallet_service = WalletService()