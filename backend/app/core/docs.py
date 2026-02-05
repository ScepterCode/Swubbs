"""
API Documentation Configuration
"""

from typing import Dict, Any

# OpenAPI tags metadata
TAGS_METADATA = [
    {
        "name": "General",
        "description": "General API information and status endpoints",
    },
    {
        "name": "Health & Monitoring",
        "description": "Health checks, metrics, and monitoring endpoints for system observability",
        "externalDocs": {
            "description": "Health Check Best Practices",
            "url": "https://microservices.io/patterns/observability/health-check-api.html",
        },
    },
    {
        "name": "Authentication",
        "description": "User authentication and authorization endpoints. Supports phone/email login with OTP verification.",
        "externalDocs": {
            "description": "JWT Authentication Guide",
            "url": "https://jwt.io/introduction/",
        },
    },
    {
        "name": "Wallet & Transfers",
        "description": "Wallet balance management and P2P transfer operations. All transfers are atomic and real-time.",
    },
    {
        "name": "Escrow & Secure Transactions",
        "description": "Escrow-protected transactions for secure marketplace purchases. Uses PIN-based fund release.",
    },
    {
        "name": "Marketplace & Products",
        "description": "Product listing, search, and purchase operations. Supports image uploads and categorization.",
    },
    {
        "name": "Referrals & Affiliates",
        "description": "Multi-level referral system with real-time commission tracking and analytics.",
    },
    {
        "name": "Cryptocurrency & Swaps",
        "description": "Cryptocurrency swap operations with external exchange integration.",
    },
]

# Common response schemas
COMMON_RESPONSES = {
    400: {
        "description": "Bad Request",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "VALIDATION_ERROR"},
                                "message": {"type": "string", "example": "Request validation failed"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"},
                                "details": {"type": "object"}
                            }
                        }
                    }
                }
            }
        }
    },
    401: {
        "description": "Unauthorized",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "AUTH_ERROR"},
                                "message": {"type": "string", "example": "Authentication failed"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"}
                            }
                        }
                    }
                }
            }
        }
    },
    403: {
        "description": "Forbidden",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "AUTHORIZATION_ERROR"},
                                "message": {"type": "string", "example": "Access denied"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"}
                            }
                        }
                    }
                }
            }
        }
    },
    404: {
        "description": "Not Found",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "NOT_FOUND"},
                                "message": {"type": "string", "example": "Resource not found"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"}
                            }
                        }
                    }
                }
            }
        }
    },
    422: {
        "description": "Validation Error",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "VALIDATION_ERROR"},
                                "message": {"type": "string", "example": "Request validation failed"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"},
                                "details": {
                                    "type": "object",
                                    "properties": {
                                        "validation_errors": {
                                            "type": "array",
                                            "items": {
                                                "type": "object",
                                                "properties": {
                                                    "field": {"type": "string"},
                                                    "message": {"type": "string"},
                                                    "type": {"type": "string"}
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    },
    429: {
        "description": "Rate Limit Exceeded",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "RATE_LIMIT_ERROR"},
                                "message": {"type": "string", "example": "Rate limit exceeded"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"},
                                "details": {
                                    "type": "object",
                                    "properties": {
                                        "retry_after": {"type": "integer", "example": 60}
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    },
    500: {
        "description": "Internal Server Error",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "INTERNAL_SERVER_ERROR"},
                                "message": {"type": "string", "example": "An internal server error occurred"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"}
                            }
                        }
                    }
                }
            }
        }
    },
    503: {
        "description": "Service Unavailable",
        "content": {
            "application/json": {
                "schema": {
                    "type": "object",
                    "properties": {
                        "error": {
                            "type": "object",
                            "properties": {
                                "code": {"type": "string", "example": "EXTERNAL_SERVICE_ERROR"},
                                "message": {"type": "string", "example": "External service unavailable"},
                                "timestamp": {"type": "string", "format": "date-time"},
                                "request_id": {"type": "string", "format": "uuid"}
                            }
                        }
                    }
                }
            }
        }
    }
}

# API Examples
API_EXAMPLES = {
    "authentication": {
        "login_request": {
            "summary": "Login with phone number",
            "value": {
                "phone": "+2348012345678",
                "password": "secure_password123"
            }
        },
        "login_response": {
            "summary": "Successful login response",
            "value": {
                "access_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
                "token_type": "bearer",
                "expires_in": 1800,
                "user": {
                    "id": "123e4567-e89b-12d3-a456-426614174000",
                    "phone": "+2348012345678",
                    "wallet_id": "+2348012345678",
                    "role": "buyer"
                }
            }
        }
    },
    "transfer": {
        "transfer_request": {
            "summary": "Transfer tokens to another user",
            "value": {
                "to_phone": "+2348087654321",
                "amount": 100.50,
                "description": "Payment for services"
            }
        },
        "transfer_response": {
            "summary": "Successful transfer response",
            "value": {
                "success": True,
                "transaction_id": "tx_123e4567-e89b-12d3-a456-426614174000",
                "message": "Successfully transferred 100.50 tokens to +2348087654321",
                "recipient_registered": True
            }
        }
    },
    "escrow": {
        "create_escrow_request": {
            "summary": "Create escrow for marketplace purchase",
            "value": {
                "seller_id": "seller_123e4567-e89b-12d3-a456-426614174000",
                "amount": 250.00,
                "product_id": "prod_123",
                "description": "iPhone 13 Pro Max",
                "expires_in_hours": 72
            }
        },
        "create_escrow_response": {
            "summary": "Successful escrow creation",
            "value": {
                "success": True,
                "escrow_id": "escrow_123e4567-e89b-12d3-a456-426614174000",
                "transaction_id": "tx_123e4567-e89b-12d3-a456-426614174000",
                "pin": "ABC123",
                "expires_at": "2024-02-05T15:30:00Z",
                "message": "Escrow created successfully. Funds locked until 2024-02-05 15:30 UTC"
            }
        }
    }
}

def get_openapi_schema_customization() -> Dict[str, Any]:
    """Get OpenAPI schema customizations"""
    return {
        "info": {
            "title": "Swubs API",
            "version": "1.0.0",
            "description": """
# Swubs API Documentation

Welcome to the Swubs API! This is a comprehensive lifestyle super wallet API that provides:

## 🚀 Key Features

- **Secure Authentication**: JWT-based auth with phone/email support
- **Real-time Wallet**: Live balance updates and P2P transfers
- **Escrow Protection**: Secure marketplace transactions
- **Referral System**: Multi-level affiliate program
- **Crypto Integration**: Swap between tokens and cryptocurrencies
- **PWA Support**: Offline functionality and mobile optimization

## 🔐 Authentication

Most endpoints require authentication. Include the JWT token in the Authorization header:

```
Authorization: Bearer <your_jwt_token>
```

## 📱 Rate Limiting

API requests are rate-limited to ensure fair usage:

- **Authentication endpoints**: 5 requests per minute
- **Transfer endpoints**: 10 requests per minute  
- **General endpoints**: 100 requests per minute

Rate limit headers are included in responses:
- `X-RateLimit-Limit`: Request limit per window
- `X-RateLimit-Window`: Time window in seconds

## 🔍 Request Tracing

Each request gets a unique ID for tracing:
- `X-Request-ID`: Unique identifier in response headers

## 📊 Error Handling

All errors follow a consistent format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "timestamp": "2024-02-02T10:30:00Z",
    "request_id": "req_123e4567-e89b-12d3-a456-426614174000",
    "details": {}
  }
}
```

## 🌍 Environments

- **Development**: Full documentation and debugging enabled
- **Production**: Optimized for performance and security

## 📞 Support

For API support, contact: support@swubs.app
            """,
            "contact": {
                "name": "Swubs API Support",
                "email": "support@swubs.app",
                "url": "https://swubs.app/support"
            },
            "license": {
                "name": "MIT License",
                "url": "https://opensource.org/licenses/MIT"
            },
            "termsOfService": "https://swubs.app/terms"
        },
        "servers": [
            {
                "url": "https://api.swubs.app",
                "description": "Production server"
            },
            {
                "url": "https://staging-api.swubs.app", 
                "description": "Staging server"
            },
            {
                "url": "http://localhost:8000",
                "description": "Development server"
            }
        ],
        "tags": TAGS_METADATA,
        "components": {
            "securitySchemes": {
                "BearerAuth": {
                    "type": "http",
                    "scheme": "bearer",
                    "bearerFormat": "JWT",
                    "description": "JWT token obtained from login endpoint"
                }
            },
            "responses": COMMON_RESPONSES,
            "examples": API_EXAMPLES
        },
        "security": [
            {"BearerAuth": []}
        ]
    }