# Registration Flow Testing Guide

## Prerequisites
- Backend server running on `http://localhost:8000`
- Frontend server running on `http://localhost:3005`
- SMTP configured in `backend/.env` (optional for now, can test without emails)

## Test Scenarios

### 1. Enhanced Registration Flow (Without Email)

**Steps:**
1. Navigate to `http://localhost:3005/auth`
2. Click "Sign up" or ensure you're on the signup form
3. Select a user type:
   - Click on "Buyer" card
   - Click on "Seller" card
   - Click on "Affiliate" card
4. Fill in the form:
   - First Name: "Test"
   - Last Name: "User"
   - Email: "test@example.com"
   - Phone: "+234 801 234 5678" (optional)
   - Password: "Test1234"
   - Confirm Password: "Test1234"
5. Click "Create Account"

**Expected Results:**
- ✅ User type cards should highlight when selected
- ✅ Password strength indicator should show
- ✅ Form validation should work
- ✅ On submit, should show "Check Your Email" message
- ✅ Backend should create user in database
- ✅ Backend should generate verification token

**Check Backend:**
```bash
# Check if user was created
curl http://localhost:8000/api/v1/health
```

### 2. Email Verification Flow (With SMTP Configured)

**Steps:**
1. Complete registration (step 1)
2. Check email inbox for verification email
3. Click verification link in email
4. Should redirect to `/verify-email?token=...`

**Expected Results:**
- ✅ Verification email received with branded template
- ✅ Clicking link verifies email
- ✅ Auto-login after verification
- ✅ Welcome email received
- ✅ Redirect to dashboard

### 3. Password Recovery Flow (With SMTP Configured)

**Steps:**
1. Navigate to login page
2. Click "Forgot password?" link
3. Enter email address
4. Click "Send Reset Link"
5. Check email for reset link
6. Click reset link
7. Enter new password
8. Click "Reset Password"
9. Try logging in with new password

**Expected Results:**
- ✅ Forgot password form appears
- ✅ Reset email received
- ✅ Reset link works
- ✅ Password successfully reset
- ✅ Can login with new password

### 4. User Type Selection Validation

**Test Each Role:**

**Buyer:**
- Benefits shown: "Send and receive money instantly", "Shop with escrow protection", "Swap cryptocurrencies"
- Icon: 🛍️

**Seller:**
- Benefits shown: "List and sell products online", "Secure payments via escrow", "Track sales and inventory"
- Icon: 🏪

**Affiliate:**
- Benefits shown: "Earn on every referrals", "Build your network", "Track earnings in real-time"
- Icon: 💰

### 5. Form Validation Tests

**Test Invalid Inputs:**
- Empty fields → Should show validation errors
- Invalid email format → "Please enter a valid email address"
- Weak password → Password strength indicator shows "Weak"
- Mismatched passwords → "Passwords do not match"
- Password < 8 characters → "Password must be at least 8 characters long"

### 6. API Endpoint Tests

**Test Backend Endpoints:**

```bash
# 1. Register new user
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test1234",
    "confirm_password": "Test1234",
    "first_name": "Test",
    "last_name": "User",
    "role": "buyer"
  }'

# Expected: {"success": true, "message": "Registration successful..."}

# 2. Request password reset
curl -X POST http://localhost:8000/api/v1/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com"}'

# Expected: {"success": true, "message": "If the email exists..."}

# 3. Verify email (need actual token from database)
curl -X POST http://localhost:8000/api/v1/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"token": "your-token-here"}'

# Expected: {"success": true, "message": "Email verified successfully"}
```

## Database Verification

**Check Database Tables:**

```sql
-- Check if user was created
SELECT id, email, first_name, last_name, role, email_verified 
FROM profiles 
WHERE email = 'test@example.com';

-- Check verification token
SELECT token, expires_at, used_at 
FROM email_verification_tokens 
WHERE email = 'test@example.com';

-- Check password reset tokens
SELECT token_hash, expires_at, used_at 
FROM password_reset_tokens 
WHERE email = 'test@example.com';
```

## Common Issues & Solutions

### Issue: "Email already registered"
**Solution:** Use a different email or delete the existing user from database

### Issue: "Failed to send email"
**Solution:** Check SMTP configuration in `backend/.env`

### Issue: "Invalid or expired token"
**Solution:** Tokens expire after 24h (verification) or 1h (reset). Request a new one.

### Issue: Components not showing
**Solution:** Check browser console for errors, ensure all imports are correct

### Issue: Backend not responding
**Solution:** 
```bash
cd backend
python run_dev.py
```

### Issue: Frontend not loading
**Solution:**
```bash
cd frontend
npm run dev
```

## Success Criteria

✅ All user types can be selected
✅ Form validation works correctly
✅ Registration creates user in database
✅ Email verification tokens are generated
✅ Password reset tokens are generated
✅ UI is responsive and user-friendly
✅ Error messages are clear and helpful
✅ Loading states work correctly

## Next Steps After Testing

1. Configure real SMTP credentials
2. Test complete email flows
3. Test with multiple user types
4. Test edge cases (expired tokens, invalid tokens)
5. Performance testing with multiple users
6. Security testing (SQL injection, XSS, etc.)

---

**Note:** Without SMTP configured, you can still test the UI and API endpoints. Email functionality will fail gracefully with error messages.
