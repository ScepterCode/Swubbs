from fastapi import APIRouter, HTTPException, Depends, Query
from typing import Optional
from decimal import Decimal
import logging
from app.core.auth import get_current_user
from app.core.validation import (
    ValidatedTransferRequest, 
    validate_pagination_params, 
    validate_date_range,
    ValidationError
)
from app.core.rate_limiting import rate_limit
from app.services.wallet import wallet_service
from app.models.wallet import (
    Balance, 
    TransactionHistoryResponse,
    TransactionType
)

logger = logging.getLogger(__name__)
router = APIRouter()

@router.get("/balance", response_model=Balance)
@rate_limit("wallet_balance")
async def get_balance(current_user: dict = Depends(get_current_user)):
    """Get current user's wallet balance"""
    try:
        balance = await wallet_service.get_balance(current_user["id"])
        
        if balance is None:
            raise HTTPException(status_code=404, detail="Balance not found")
        
        return balance
    except ValidationError:
        raise
    except Exception as e:
        logger.error(f"Error getting balance for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/transfer")
@rate_limit("wallet_transfer")
async def transfer_tokens(
    transfer_request: ValidatedTransferRequest,
    current_user: dict = Depends(get_current_user)
):
    """Transfer tokens to another user by phone number"""
    try:
        # Prevent self-transfer
        if transfer_request.to_phone == current_user.get("phone"):
            raise HTTPException(status_code=400, detail="Cannot transfer to yourself")
        
        # Check sender balance
        sender_balance = await wallet_service.get_balance(current_user["id"])
        if not sender_balance or sender_balance.amount < transfer_request.amount:
            raise HTTPException(status_code=400, detail="Insufficient balance")
        
        # Initiate transfer with invitation logic
        result = await wallet_service.initiate_transfer_with_invitation(
            from_user_id=current_user["id"],
            from_phone=current_user.get("phone", ""),
            to_phone=transfer_request.to_phone,
            amount=transfer_request.amount,
            description=transfer_request.description
        )
        
        if result["success"]:
            return {
                "success": True,
                "transaction_id": result["transaction_id"],
                "message": result["message"],
                "recipient_registered": result["recipient_registered"],
                "sms_sent": result.get("sms_sent", False)
            }
        else:
            raise HTTPException(status_code=400, detail=result["error"])
    
    except ValidationError:
        raise
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing transfer: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/history", response_model=TransactionHistoryResponse)
async def get_transaction_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    transaction_type: Optional[TransactionType] = Query(None, description="Filter by transaction type"),
    status: Optional[str] = Query(None, description="Filter by transaction status"),
    search: Optional[str] = Query(None, description="Search in transaction metadata and descriptions"),
    date_from: Optional[str] = Query(None, description="Filter transactions from date (YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Filter transactions to date (YYYY-MM-DD)"),
    current_user: dict = Depends(get_current_user)
):
    """Get paginated and filtered transaction history for current user"""
    try:
        # Validate pagination and date parameters
        page, page_size = validate_pagination_params(page, page_size)
        date_from, date_to = validate_date_range(date_from, date_to)
        
        transactions, total_count = await wallet_service.get_transaction_history(
            user_id=current_user["id"],
            page=page,
            page_size=page_size,
            transaction_type=transaction_type,
            status=status,
            search=search,
            date_from=date_from,
            date_to=date_to
        )
        
        has_next = (page * page_size) < total_count
        
        return TransactionHistoryResponse(
            transactions=transactions,
            total_count=total_count,
            page=page,
            page_size=page_size,
            has_next=has_next
        )
    
    except ValidationError:
        raise
    except Exception as e:
        logger.error(f"Error getting transaction history for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/balance/sync")
async def sync_balance(current_user: dict = Depends(get_current_user)):
    """Force balance synchronization - useful for real-time updates"""
    try:
        balance = await wallet_service.get_balance(current_user["id"])
        
        if balance is None:
            raise HTTPException(status_code=404, detail="Balance not found")
        
        return {
            "success": True,
            "balance": balance,
            "synced_at": balance.updated_at
        }
    
    except Exception as e:
        logger.error(f"Error syncing balance for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/process-pending-transfers")
async def process_pending_transfers(current_user: dict = Depends(get_current_user)):
    """Process pending transfers for newly registered user"""
    try:
        user_phone = current_user.get("phone")
        if not user_phone:
            raise HTTPException(status_code=400, detail="User phone number not found")
        
        processed_count = await wallet_service.process_pending_transfers_for_user(
            user_id=current_user["id"],
            phone=user_phone
        )
        
        return {
            "success": True,
            "processed_transfers": processed_count,
            "message": f"Processed {processed_count} pending transfers"
        }
    
    except Exception as e:
        logger.error(f"Error processing pending transfers for user {current_user['id']}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get("/transaction/{transaction_id}")
async def get_transaction_details(
    transaction_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Get detailed information about a specific transaction"""
    try:
        transaction = await wallet_service.get_transaction_by_id(
            transaction_id=transaction_id,
            user_id=current_user["id"]
        )
        
        if not transaction:
            raise HTTPException(status_code=404, detail="Transaction not found")
        
        return transaction
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting transaction details {transaction_id}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/transaction/{transaction_id}/update-status")
async def update_transaction_status(
    transaction_id: str,
    status_update: dict,
    current_user: dict = Depends(get_current_user)
):
    """Update transaction status and metadata (admin only for now)"""
    try:
        # For now, only allow users to cancel their own pending transactions
        transaction = await wallet_service.get_transaction_by_id(
            transaction_id=transaction_id,
            user_id=current_user["id"]
        )
        
        if not transaction:
            raise HTTPException(status_code=404, detail="Transaction not found")
        
        # Only allow cancellation of pending transactions by the sender
        if (status_update.get("status") == "cancelled" and 
            transaction.status == TransactionStatus.PENDING and
            transaction.from_user_id == current_user["id"]):
            
            success = await wallet_service.cancel_transaction(transaction_id)
            if success:
                return {"success": True, "message": "Transaction cancelled successfully"}
            else:
                raise HTTPException(status_code=400, detail="Failed to cancel transaction")
        
        raise HTTPException(status_code=403, detail="Not authorized to update this transaction")
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating transaction status {transaction_id}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")