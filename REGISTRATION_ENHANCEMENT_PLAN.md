# Registration & Authentication Enhancement Plan

## 🎯 Requirements
1. **User Type Selection** - Allow users to choose their role during registration
2. **Email Verification** - Full email verification flow
3. **Password Recovery** - Complete password reset with email verification

## 📋 Current State Analysis

### ✅ What's Already Working
- Phone OTP verification
- Basic email/password signup
- JWT token generation
- User profile creation
- Database tables (profiles, otp_codes, password_reset_tokens)

### ❌ What Needs Enhancement
1. **Registration Form** - No user type selection
2. **Email Verification** - Not implemented
3. **Password Recovery** - Not implemented
4. **Email Service** - Need to add email sending capability

## 🔧 Implementation Plan

### Phase 1: Backend Enhancements

#### 1.1 Email Service Setup
- Add email sending service (using SMTP or service like SendGrid/Mailgun)
- Create email templates for:
  - Email verification
  - Password reset
  - Welcome email

#### 1.2 Email Verification Flow
```python
POST /api/v1/auth/send-verification-email
- Send verification email with token
- Store token in database with expiry

POST /api/v1/auth/verify-email
- Verify token
- Mark email as verified
- Update user profile
```

#### 1.3 Password Recovery Flow
```python
POST /api/v1/auth/forgot-password
- Validate email exists
- Generate reset token
- Send reset email

POST /api/v1/auth/reset-password
- Verify reset token
- Update password
- Invalidate token
```

#### 1.4 Enhanced Registration
```python
POST /api/v1/auth/register
- Accept: email, password, phone (optional), role
- Create user account
- Send verification email
- Return user data with verification status
```

### Phase 2: Frontend Enhancements

#### 2.1 Enhanced Signup Form
- Add user type selector (Buyer/Seller/Affiliate)
- Add email field (required)
- Add phone field (optional)
- Add password strength indicator
- Add terms & conditions checkbox
- Show role benefits/descriptions

#### 2.2 Email Verification Component
- Verification pending screen
- Resend verification email button
- Email verification success page
- Redirect to dashboard after verification

#### 2.3 Password Recovery Components
- Forgot password form
- Password reset email sent confirmation
- Password reset form (with token)
- Password reset success page

### Phase 3: Database Updates

#### 3.1 Add Email Verification Fields
```sql
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
```

#### 3.2 Email Verification Tokens Table
```sql
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 📝 Detailed Implementation

### Backend Files to Create/Update
1. `backend/app/services/email.py` - Email sending service
2. `backend/app/api/auth.py` - Add new endpoints
3. `backend/app/services/auth.py` - Add verification logic
4. `backend/app/models/auth.py` - Add new models
5. `sql/migrations/005_email_verification.sql` - Database migration

### Frontend Files to Create/Update
1. `frontend/src/components/auth/SignupForm.tsx` - Add user type selector
2. `frontend/src/components/auth/EmailVerification.tsx` - New component
3. `frontend/src/components/auth/ForgotPassword.tsx` - New component
4. `frontend/src/components/auth/ResetPassword.tsx` - New component
5. `frontend/src/services/authService.ts` - Add new API calls

## 🎨 User Experience Flow

### Registration Flow
```
1. User visits signup page
2. Selects user type (Buyer/Seller/Affiliate)
   - Shows benefits of each type
3. Enters email, password, phone (optional)
4. Accepts terms & conditions
5. Clicks "Create Account"
6. Account created, verification email sent
7. User sees "Verify Your Email" screen
8. User clicks link in email
9. Email verified, redirected to dashboard
10. Welcome notification sent
```

### Password Recovery Flow
```
1. User clicks "Forgot Password"
2. Enters email address
3. Clicks "Send Reset Link"
4. Receives email with reset link
5. Clicks link, redirected to reset page
6. Enters new password
7. Password updated
8. Redirected to login
9. Logs in with new password
```

## 🔒 Security Considerations

1. **Token Expiry**
   - Email verification: 24 hours
   - Password reset: 1 hour

2. **Rate Limiting**
   - Email sending: 3 per hour per user
   - Password reset: 3 per hour per email

3. **Token Security**
   - Use cryptographically secure random tokens
   - Hash tokens before storing
   - Single-use tokens (invalidate after use)

4. **Email Validation**
   - Verify email format
   - Check for disposable email domains
   - Prevent duplicate emails

## 📊 Database Schema Updates

```sql
-- Add email fields to profiles
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS email TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

-- Create email verification tokens table
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    used_at TIMESTAMPTZ
);

-- Create index
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_token 
ON email_verification_tokens(token);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id 
ON email_verification_tokens(user_id);

-- Update password_reset_tokens if needed
ALTER TABLE password_reset_tokens 
ADD COLUMN IF NOT EXISTS email TEXT NOT NULL;

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_email 
ON password_reset_tokens(email);
```

## 🚀 Implementation Priority

### High Priority (Implement First)
1. ✅ User type selection in registration
2. ✅ Email verification flow
3. ✅ Password recovery flow

### Medium Priority
1. Email service integration
2. Email templates
3. Resend verification email

### Low Priority
1. Social login (Google, Facebook)
2. Two-factor authentication
3. Biometric authentication

## 📧 Email Templates Needed

### 1. Email Verification
```
Subject: Verify Your Swubs Account

Hi [Name],

Welcome to Swubs! Please verify your email address by clicking the link below:

[Verify Email Button]

This link will expire in 24 hours.

If you didn't create this account, please ignore this email.

Best regards,
The Swubs Team
```

### 2. Password Reset
```
Subject: Reset Your Swubs Password

Hi [Name],

We received a request to reset your password. Click the link below to create a new password:

[Reset Password Button]

This link will expire in 1 hour.

If you didn't request this, please ignore this email and your password will remain unchanged.

Best regards,
The Swubs Team
```

### 3. Welcome Email (After Verification)
```
Subject: Welcome to Swubs!

Hi [Name],

Your email has been verified! You're all set to start using Swubs.

As a [User Type], you can:
- [Feature 1]
- [Feature 2]
- [Feature 3]

[Get Started Button]

Need help? Check out our user guide or contact support.

Best regards,
The Swubs Team
```

## ✅ Success Criteria

1. Users can select their role during registration
2. Email verification is required before full access
3. Users can reset password via email
4. All emails are sent successfully
5. Tokens expire correctly
6. Security measures are in place
7. User experience is smooth and intuitive

---

**Ready to implement!** 🚀
