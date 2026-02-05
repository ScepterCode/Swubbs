# Swubs Setup Guide

This guide will help you set up the complete Swubs application with frontend, backend, and database.

## Prerequisites

- Node.js 18+ and npm
- Python 3.11+
- Supabase account

## 1. Supabase Setup

### Create Project
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Click "New Project"
3. Choose organization and enter project details
4. Wait for project to be provisioned (2-3 minutes)

### Run Database Migrations
1. Go to your project dashboard
2. Navigate to "SQL Editor"
3. Run the following SQL files in order:
   - `database/migrations/001_initial_schema.sql`
   - `database/functions/002_balance_functions.sql`
   - `database/policies/003_row_level_security.sql`
   - `database/functions/004_realtime_triggers.sql`
   - `database/functions/005_referral_functions.sql`

### Enable Real-time
1. Go to "Database" > "Replication"
2. Add these tables to the publication:
   - balances
   - transactions
   - escrows
   - referrals
   - commissions
   - products

### Get API Keys
1. Go to "Settings" > "API"
2. Copy the following:
   - Project URL
   - Anon key (public)
   - Service key (secret)

## 2. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your Supabase credentials

# Test the server
python run_dev.py
```

The backend will be available at http://localhost:8000

## 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your Supabase credentials

# Start development server
npm run dev
```

The frontend will be available at http://localhost:3006

## 4. Environment Configuration

### Backend (.env)
```env
ENVIRONMENT=development
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-key
SUPABASE_ANON_KEY=your-anon-key
JWT_SECRET_KEY=your-super-secret-jwt-key
```

### Frontend (.env)
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_API_BASE_URL=http://localhost:8000
```

## 5. Testing the Setup

### Backend Health Check
```bash
curl http://localhost:8000/api/v1/health
```

### Frontend Access
Open http://localhost:3006 in your browser

### Database Test
Run this in Supabase SQL Editor:
```sql
-- Test profile creation
INSERT INTO profiles (id, phone, wallet_id) 
VALUES (gen_random_uuid(), '+2348012345678', '+2348012345678');

-- Check balance was created
SELECT * FROM balances ORDER BY updated_at DESC LIMIT 1;
```

## 6. Development Workflow

### Starting Development
1. Start backend: `cd backend && python run_dev.py`
2. Start frontend: `cd frontend && npm run dev`
3. Open http://localhost:3006

### Code Quality
```bash
# Frontend
cd frontend
npm run lint
npm run format
npm run type-check

# Backend
cd backend
# Add linting tools as needed
```

## 7. Production Deployment

### Frontend (Vercel/Netlify)
1. Connect your Git repository
2. Set environment variables
3. Deploy with PWA support

### Backend (Railway/Render/AWS)
1. Set up production environment variables
2. Configure CORS for your domain
3. Set up SSL certificates
4. Configure monitoring

### Database
1. Upgrade Supabase plan if needed
2. Set up database backups
3. Configure production RLS policies
4. Monitor performance

## 8. Optional Services

### SMS (Twilio)
1. Create Twilio account
2. Get phone number and API credentials
3. Add to backend .env file

### Crypto APIs
1. Sign up for crypto exchange API (Quidax, Binance)
2. Get API credentials
3. Configure in backend .env

## Troubleshooting

### Common Issues

**Backend won't start:**
- Check Python version (3.11+)
- Verify virtual environment is activated
- Check Supabase credentials

**Frontend build fails:**
- Check Node.js version (18+)
- Clear node_modules and reinstall
- Check TypeScript errors

**Database connection fails:**
- Verify Supabase project is active
- Check API keys are correct
- Ensure RLS policies are set up

**Real-time not working:**
- Check replication settings in Supabase
- Verify table publications
- Check browser console for errors

### Getting Help

1. Check the logs in both frontend and backend
2. Verify environment variables are set correctly
3. Test database connections in Supabase dashboard
4. Check network connectivity and CORS settings

## Next Steps

After setup is complete, you can:
1. Implement authentication flows
2. Add wallet functionality
3. Build marketplace features
4. Set up referral system
5. Integrate crypto services
6. Add PWA features
7. Deploy to production

The application is now ready for development!