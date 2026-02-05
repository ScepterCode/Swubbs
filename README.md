# Swubs - Lifestyle Super Wallet for Nigeria

![Swubs Logo](https://img.shields.io/badge/Swubs-Wallet-blue)
![Status](https://img.shields.io/badge/Status-Production%20Ready-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

## 🚀 Overview

Swubs is a comprehensive lifestyle super wallet application designed for Nigeria, featuring:

- 💰 **Digital Wallet** - Send and receive money instantly
- 🛍️ **Marketplace** - Buy and sell products with escrow protection
- 🔄 **Crypto Swaps** - Exchange cryptocurrencies at competitive rates
- 👥 **Referral System** - Earn commissions by referring others
- 📱 **PWA Support** - Install as a mobile app
- 🔔 **Real-time Notifications** - Stay updated on all activities

## ✨ Features

### User Types
- **Buyer** - Shop, transact, and swap crypto
- **Seller** - List products and manage sales
- **Affiliate** - Earn commissions through referrals

### Core Functionality
- ✅ User registration with email verification
- ✅ Phone OTP authentication
- ✅ Password recovery
- ✅ P2P money transfers
- ✅ Escrow-protected marketplace
- ✅ Cryptocurrency swaps
- ✅ Multi-level referral system
- ✅ Real-time notifications
- ✅ Offline support (PWA)

## 🏗️ Tech Stack

### Backend
- **Framework**: FastAPI (Python)
- **Database**: PostgreSQL (Supabase)
- **Authentication**: JWT + OTP
- **Email**: SMTP (Gmail/SendGrid/AWS SES)
- **SMS**: Twilio

### Frontend
- **Framework**: React + TypeScript
- **State Management**: Zustand
- **Styling**: Tailwind CSS
- **Build Tool**: Vite
- **PWA**: Workbox

### Infrastructure
- **Database**: Supabase (PostgreSQL)
- **Hosting**: Vercel (Frontend), Railway/Heroku (Backend)
- **Monitoring**: Prometheus + Grafana
- **CI/CD**: GitHub Actions

## 📋 Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL (or Supabase account)
- SMTP credentials (Gmail/SendGrid)
- Twilio account (for SMS)

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/ScepterCode/Swubbs.git
cd Swubbs
```

### 2. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your credentials

# Run database migrations
python setup_complete_database.py

# Start backend server
python run_dev.py
```

Backend will be available at `http://localhost:8000`

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your API URL

# Start development server
npm run dev
```

Frontend will be available at `http://localhost:3005`

## 📚 Documentation

- [Setup Guide](SETUP.md) - Complete setup instructions
- [Quick Start Guide](QUICK_START_GUIDE.md) - Get started quickly
- [User Guide](USER_GUIDE.md) - User documentation
- [Deployment Guide](DEPLOYMENT_GUIDE.md) - Production deployment
- [API Documentation](http://localhost:8000/docs) - Interactive API docs
- [Quick Reference](QUICK_REFERENCE.md) - Quick reference card

### Feature Documentation
- [User Types & Features](USER_TYPES_AND_FEATURES_GUIDE.md)
- [Enhanced Registration](ENHANCED_REGISTRATION_COMPLETE.md)
- [Security Implementation](backend/SECURITY_IMPLEMENTATION.md)
- [Database Schema](database/README.md)

## 🔧 Configuration

### Backend Environment Variables

```env
# Supabase
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_KEY=your-service-key

# JWT
JWT_SECRET_KEY=your-secret-key

# Email (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
FROM_EMAIL=noreply@swubs.com

# SMS (Twilio)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=your-phone-number
```

### Frontend Environment Variables

```env
VITE_API_URL=http://localhost:8000
VITE_SUPABASE_URL=your-supabase-url
VITE_SUPABASE_ANON_KEY=your-anon-key
```

## 🧪 Testing

### Backend Tests

```bash
cd backend

# Run all tests
pytest

# Run specific test suites
pytest test_auth_unit.py
pytest test_integration_auth.py
pytest test_system_validation_simple.py
```

### Frontend Tests

```bash
cd frontend

# Run all tests
npm test

# Run with coverage
npm run test:coverage
```

## 📦 Deployment

### Production Deployment

```bash
# Deploy backend to Railway
./scripts/deploy/railway-backend.sh

# Deploy frontend to Vercel
./scripts/deploy/vercel-frontend.sh

# Setup production database
./scripts/setup-supabase-production.sh
```

See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for detailed instructions.

## 🔒 Security

- ✅ Email verification required
- ✅ JWT authentication
- ✅ OTP verification
- ✅ Rate limiting
- ✅ CSRF protection
- ✅ SQL injection prevention
- ✅ XSS protection
- ✅ Secure password hashing
- ✅ Audit logging

See [SECURITY_IMPLEMENTATION.md](backend/SECURITY_IMPLEMENTATION.md) for details.

## 📊 Project Structure

```
Swubbs/
├── backend/              # FastAPI backend
│   ├── app/
│   │   ├── api/         # API endpoints
│   │   ├── core/        # Core functionality
│   │   ├── models/      # Data models
│   │   └── services/    # Business logic
│   └── tests/           # Backend tests
├── frontend/            # React frontend
│   ├── src/
│   │   ├── components/  # React components
│   │   ├── pages/       # Page components
│   │   ├── services/    # API services
│   │   └── stores/      # State management
│   └── public/          # Static assets
├── database/            # Database scripts
│   ├── migrations/      # SQL migrations
│   ├── functions/       # Database functions
│   └── policies/        # RLS policies
├── scripts/             # Deployment scripts
└── docs/               # Documentation
```

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👥 Team

- **Development Team** - ScepterCode
- **Project Type** - Lifestyle Super Wallet
- **Target Market** - Nigeria

## 📞 Support

- **Documentation**: Check the `/docs` folder
- **Issues**: [GitHub Issues](https://github.com/ScepterCode/Swubbs/issues)
- **Email**: support@swubs.com

## 🎯 Roadmap

### Phase 1 (Completed) ✅
- [x] User authentication system
- [x] Digital wallet functionality
- [x] Marketplace with escrow
- [x] Crypto swap integration
- [x] Referral system
- [x] PWA support
- [x] Enhanced registration with email verification

### Phase 2 (In Progress)
- [ ] Mobile app (React Native)
- [ ] Bill payments integration
- [ ] Airtime/data purchase
- [ ] Bank integration
- [ ] Advanced analytics

### Phase 3 (Planned)
- [ ] Merchant dashboard
- [ ] API for third-party integration
- [ ] Multi-currency support
- [ ] International transfers
- [ ] Investment features

## 🌟 Acknowledgments

- FastAPI for the excellent web framework
- React team for the amazing frontend library
- Supabase for the backend infrastructure
- All contributors and supporters

---

**Made with ❤️ for Nigeria**

For detailed documentation, see [FINAL_IMPLEMENTATION_SUMMARY.md](FINAL_IMPLEMENTATION_SUMMARY.md)
