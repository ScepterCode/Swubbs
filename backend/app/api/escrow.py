from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from app.core.auth import get_current_user
from app.core.validation import ValidatedEscrowCreateRequest, ValidatedEscrowReleaseRequest, ValidationError
from app.core.rate_limiting import rate_limit
from app.models.escrow import (
    EscrowStatusUpdate,
    EscrowResponse,
    Escrow,
    EscrowStatus
)
from app.services.escrow import escrow_service
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

@router.post("/create", response_model=dict)
@rate_limit("escrow_create")
async def create_escrow(
    request: ValidatedEscrowCreateRequest,
    current_user: dict = Depends(get_current_user)
):
    """Create a new escrow transaction"""
    try:
        buyer_id = current_user["id"]
        
        result = await escrow_service.create_escrow(
            buyer_id=buyer_id,
            seller_id=request.seller_id,
            amount=request.amount,
            expires_in_hours=request.expires_in_hours,
            product_id=request.product_id,
            description=request.description
        )
        
        if not result:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to create escrow"
            )
        
        if not result.get("success"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result.get("error", "Unknown error")
            )
        
        return {
            "success": True,
            "escrow_id": result["escrow_id"],
            "transaction_id": result["transaction_id"],
            "pin": result["pin"],
            "expires_at": result["expires_at"],
            "message": result["message"]
        }
        
    except ValidationError:
        raise
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in create_escrow endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )

@router.post("/release", response_model=dict)
@rate_limit("escrow_release")
async def release_escrow(
    request: ValidatedEscrowReleaseRequest,
    current_user: dict = Depends(get_current_user)
):
    """Release escrowed funds with PIN verification"""
    try:
        user_id = current_user["id"]
        
        # Verify user has access to this escrow
        escrow = await escrow_service.get_escrow(request.escrow_id, user_id)
        if not escrow:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Escrow not found or access denied"
            )
        
        # Only seller can release escrow
        if escrow.seller_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only seller can release escrow"
            )
        
        result = await escrow_service.release_escrow(request.escrow_id, request.pin)
        
        if not result.get("success"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result.get("error", "Failed to release escrow")
            )
        
        return {
            "success": True,
            "message": result["message"]
        }
        
    except ValidationError:
        raise
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in release_escrow endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )

@router.get("/{escrow_id}", response_model=Escrow)
async def get_escrow(
    escrow_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Get escrow details"""
    try:
        user_id = current_user["id"]
        
        escrow = await escrow_service.get_escrow(escrow_id, user_id)
        if not escrow:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Escrow not found or access denied"
            )
        
        return escrow
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in get_escrow endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )

@router.get("/", response_model=List[Escrow])
async def get_user_escrows(
    status: Optional[EscrowStatus] = None,
    as_buyer: bool = True,
    as_seller: bool = True,
    current_user: dict = Depends(get_current_user)
):
    """Get user's escrows as buyer and/or seller"""
    try:
        user_id = current_user["id"]
        
        escrows = await escrow_service.get_user_escrows(
            user_id=user_id,
            status=status,
            as_buyer=as_buyer,
            as_seller=as_seller
        )
        
        return escrows
        
    except Exception as e:
        logger.error(f"Error in get_user_escrows endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )

@router.post("/{escrow_id}/dispute", response_model=dict)
async def dispute_escrow(
    escrow_id: str,
    reason: str,
    current_user: dict = Depends(get_current_user)
):
    """Mark escrow as disputed"""
    try:
        user_id = current_user["id"]
        
        result = await escrow_service.dispute_escrow(escrow_id, user_id, reason)
        
        if not result.get("success"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=result.get("error", "Failed to dispute escrow")
            )
        
        return {
            "success": True,
            "message": result["message"]
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in dispute_escrow endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )

@router.get("/status/{escrow_id}", response_model=dict)
async def get_escrow_status(
    escrow_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Get escrow status and basic info"""
    try:
        user_id = current_user["id"]
        
        escrow = await escrow_service.get_escrow(escrow_id, user_id)
        if not escrow:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Escrow not found or access denied"
            )
        
        return {
            "escrow_id": escrow.id,
            "status": escrow.status,
            "amount": escrow.amount,
            "expires_at": escrow.expires_at.isoformat() if escrow.expires_at else None,
            "buyer_id": escrow.buyer_id,
            "seller_id": escrow.seller_id,
            "created_at": escrow.created_at.isoformat()
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in get_escrow_status endpoint: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )