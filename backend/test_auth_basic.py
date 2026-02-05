"""
Basic test to verify authentication middleware functionality
"""
import pytest
from app.core.auth import validate_phone_number, normalize_phone_number

def test_phone_validation():
    """Test phone number validation"""
    # Valid Nigerian phone numbers
    assert validate_phone_number("+2348012345678") == True
    assert validate_phone_number("2348012345678") == True
    assert validate_phone_number("08012345678") == True
    
    # Invalid phone numbers
    assert validate_phone_number("1234567890") == False
    assert validate_phone_number("+1234567890") == False
    assert validate_phone_number("") == False

def test_phone_normalization():
    """Test phone number normalization"""
    assert normalize_phone_number("+2348012345678") == "+2348012345678"
    assert normalize_phone_number("2348012345678") == "+2348012345678"
    assert normalize_phone_number("08012345678") == "+2348012345678"
    
    # Test with spaces and dashes
    assert normalize_phone_number("0801 234 5678") == "+2348012345678"
    assert normalize_phone_number("0801-234-5678") == "+2348012345678"

if __name__ == "__main__":
    test_phone_validation()
    test_phone_normalization()
    print("All basic auth tests passed!")