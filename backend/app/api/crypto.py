from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional, List
from decimal import Decimal
from app.core.auth import get_current_user
from app.models.crypto import (
    CryptoType, SwapStatus, SwapRequest, SwapQuote, SwapExecutionResult,
    SwapHistoryResponse, SwapHistoryFilter, SupportedCurrency, ExchangeRateResponse
)
from app.services.crypto import crypto_service

router = APIRouter(prefix="/crypto", tags=["crypto"])

@router.get("/currencies", response_model=List[SupportedCurrency])
async def get_supported_currencies():
    """Get list of supported currencies for swapping"""
    return await crypto_service.get_supported_currencies()

@router.get("/rates/{from_currency}/{to_currency}")
async def get_exchange_rate(
    from_currency: CryptoType,
    to_currency: CryptoType,
    force_refresh: bool = Query(False, description="Force refresh rate from external APIs")
):
    """Get current exchange rate between two currencies"""
    rate = await crypto_service.get_exchange_rates(from_currency, to_currency, force_refresh)
    
    if not rate:
        raise HTTPException(
            status_code=404,
            detail=f"Exchange rate not available for {from_currency.value} to {to_currency.value}"
        )
    
    return {
        "from_currency": rate.from_currency,
        "to_currency": rate.to_currency,
        "rate": rate.rate,
        "provider": rate.provider,
        "timestamp": rate.timestamp,
        "expires_at": rate.expires_at
    }

@router.post("/quote", response_model=SwapQuote)
async def get_swap_quote(
    from_currency: CryptoType,
    to_currency: CryptoType,
    from_amount: Decimal = Query(..., decimal_places=8, gt=0),
    current_user: dict = Depends(get_current_user)
):
    """Get a swap quote with current rates and fees"""
    quote = await crypto_service.get_swap_quote(from_currency, to_currency, from_amount)
    
    if not quote:
        raise HTTPException(
            status_code=400,
            detail="Unable to generate quote. Check currency pair and amount limits."
        )
    
    return quote

@router.post("/swap", response_model=SwapExecutionResult)
async def execute_swap(
    swap_request: SwapRequest,
    current_user: dict = Depends(get_current_user)
):
    """Execute a cryptocurrency swap"""
    user_id = current_user["id"]
    
    result = await crypto_service.execute_swap(user_id, swap_request)
    
    if not result.success:
        # Return the error details without raising HTTP exception
        # so the client can handle the error gracefully
        return result
    
    return result

@router.get("/swaps", response_model=SwapHistoryResponse)
async def get_swap_history(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status: Optional[SwapStatus] = Query(None, description="Filter by swap status"),
    from_currency: Optional[CryptoType] = Query(None, description="Filter by source currency"),
    to_currency: Optional[CryptoType] = Query(None, description="Filter by target currency"),
    date_from: Optional[str] = Query(None, description="Filter from date (YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Filter to date (YYYY-MM-DD)"),
    current_user: dict = Depends(get_current_user)
):
    """Get paginated swap history for the current user"""
    user_id = current_user["id"]
    
    swaps, total_count = await crypto_service.get_swap_history(
        user_id=user_id,
        page=page,
        page_size=page_size,
        status=status,
        from_currency=from_currency,
        to_currency=to_currency,
        date_from=date_from,
        date_to=date_to
    )
    
    has_next = (page * page_size) < total_count
    
    return SwapHistoryResponse(
        swaps=swaps,
        total_count=total_count,
        page=page,
        page_size=page_size,
        has_next=has_next
    )

@router.get("/swaps/{swap_id}")
async def get_swap_details(
    swap_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Get details of a specific swap"""
    user_id = current_user["id"]
    
    swap = await crypto_service.get_swap_by_id(swap_id, user_id)
    
    if not swap:
        raise HTTPException(
            status_code=404,
            detail="Swap not found or access denied"
        )
    
    return swap

@router.get("/rates/all")
async def get_all_exchange_rates(
    base_currency: CryptoType = Query(CryptoType.SWUBS, description="Base currency for rates"),
    force_refresh: bool = Query(False, description="Force refresh rates from external APIs")
):
    """Get exchange rates for all supported currencies against a base currency"""
    currencies = await crypto_service.get_supported_currencies()
    rates = []
    
    for currency in currencies:
        if currency.currency != base_currency and currency.is_available:
            rate = await crypto_service.get_exchange_rates(
                base_currency, 
                currency.currency, 
                force_refresh
            )
            if rate:
                rates.append(rate)
    
    return {
        "base_currency": base_currency,
        "rates": rates,
        "last_updated": rates[0].timestamp if rates else None,
        "cache_expires_at": rates[0].expires_at if rates else None
    }

@router.post("/swap/{swap_id}/cancel")
async def cancel_swap(
    swap_id: str,
    current_user: dict = Depends(get_current_user)
):
    """Cancel a pending swap (if possible)"""
    user_id = current_user["id"]
    
    # Get swap details
    swap = await crypto_service.get_swap_by_id(swap_id, user_id)
    
    if not swap:
        raise HTTPException(
            status_code=404,
            detail="Swap not found or access denied"
        )
    
    if swap.status not in [SwapStatus.PENDING, SwapStatus.PROCESSING]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot cancel swap with status: {swap.status.value}"
        )
    
    # For now, we'll just mark as cancelled
    # In a real implementation, you'd need to handle refunds and external API cancellations
    success = await crypto_service._update_swap_status(
        swap_id, 
        SwapStatus.CANCELLED, 
        "Cancelled by user"
    )
    
    if not success:
        raise HTTPException(
            status_code=500,
            detail="Failed to cancel swap"
        )
    
    return {
        "success": True,
        "message": "Swap cancelled successfully",
        "swap_id": swap_id
    }