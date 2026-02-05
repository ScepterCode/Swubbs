/**
 * Frontend input validation utilities
 */

// Validation patterns
export const VALIDATION_PATTERNS = {
  PHONE: /^\+234\d{10}$/,
  EMAIL: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  PIN: /^\d{4,8}$/,
  REFERRAL_CODE: /^[A-Z0-9]{4,12}$/,
  SAFE_STRING: /^[a-zA-Z0-9\s\-_.,!?()]*$/,
  AMOUNT: /^\d+(\.\d{1,2})?$/,
} as const;

// Security patterns to block
const DANGEROUS_PATTERNS = [
  /<script[^>]*>.*?<\/script>/gi,
  /javascript:/gi,
  /on\w+\s*=/gi,
  /<iframe[^>]*>.*?<\/iframe>/gi,
  /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION|SCRIPT)\b)/gi,
  /(--|#|\/\*|\*\/)/g,
];

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  sanitizedValue?: string;
}

export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class InputValidator {
  /**
   * Sanitize string input to prevent XSS
   */
  static sanitizeString(value: string, maxLength: number = 1000): ValidationResult {
    if (typeof value !== 'string') {
      return { isValid: false, error: 'Value must be a string' };
    }

    if (value.length > maxLength) {
      return { isValid: false, error: `Text too long (max ${maxLength} characters)` };
    }

    // Check for dangerous patterns
    for (const pattern of DANGEROUS_PATTERNS) {
      if (pattern.test(value)) {
        return { isValid: false, error: 'Invalid characters detected' };
      }
    }

    // HTML escape basic characters
    const sanitized = value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .trim();

    return { isValid: true, sanitizedValue: sanitized };
  }

  /**
   * Validate phone number format
   */
  static validatePhone(phone: string): ValidationResult {
    if (!phone || typeof phone !== 'string') {
      return { isValid: false, error: 'Phone number is required' };
    }

    const cleaned = phone.trim();
    if (!VALIDATION_PATTERNS.PHONE.test(cleaned)) {
      return { isValid: false, error: 'Invalid phone number format. Use +234XXXXXXXXXX' };
    }

    return { isValid: true, sanitizedValue: cleaned };
  }

  /**
   * Validate email format
   */
  static validateEmail(email: string): ValidationResult {
    if (!email || typeof email !== 'string') {
      return { isValid: false, error: 'Email is required' };
    }

    const cleaned = email.trim().toLowerCase();
    if (!VALIDATION_PATTERNS.EMAIL.test(cleaned)) {
      return { isValid: false, error: 'Invalid email format' };
    }

    return { isValid: true, sanitizedValue: cleaned };
  }

  /**
   * Validate amount format and range
   */
  static validateAmount(
    amount: string | number, 
    minValue: number = 0.01, 
    maxValue: number = 1000000
  ): ValidationResult {
    if (amount === '' || amount === null || amount === undefined) {
      return { isValid: false, error: 'Amount is required' };
    }

    const numValue = typeof amount === 'string' ? parseFloat(amount) : amount;
    
    if (isNaN(numValue)) {
      return { isValid: false, error: 'Invalid amount format' };
    }

    if (numValue < minValue) {
      return { isValid: false, error: `Amount must be at least ₦${minValue.toFixed(2)}` };
    }

    if (numValue > maxValue) {
      return { isValid: false, error: `Amount cannot exceed ₦${maxValue.toLocaleString()}` };
    }

    // Check decimal places
    const decimalPlaces = (numValue.toString().split('.')[1] || '').length;
    if (decimalPlaces > 2) {
      return { isValid: false, error: 'Amount cannot have more than 2 decimal places' };
    }

    return { isValid: true, sanitizedValue: numValue.toFixed(2) };
  }

  /**
   * Validate PIN format
   */
  static validatePin(pin: string): ValidationResult {
    if (!pin || typeof pin !== 'string') {
      return { isValid: false, error: 'PIN is required' };
    }

    const cleaned = pin.trim();
    if (!VALIDATION_PATTERNS.PIN.test(cleaned)) {
      return { isValid: false, error: 'PIN must be 4-8 digits' };
    }

    return { isValid: true, sanitizedValue: cleaned };
  }

  /**
   * Validate referral code format
   */
  static validateReferralCode(code: string): ValidationResult {
    if (!code || typeof code !== 'string') {
      return { isValid: false, error: 'Referral code is required' };
    }

    const cleaned = code.trim().toUpperCase();
    if (!VALIDATION_PATTERNS.REFERRAL_CODE.test(cleaned)) {
      return { isValid: false, error: 'Referral code must be 4-12 alphanumeric characters' };
    }

    return { isValid: true, sanitizedValue: cleaned };
  }

  /**
   * Validate product name
   */
  static validateProductName(name: string): ValidationResult {
    if (!name || typeof name !== 'string') {
      return { isValid: false, error: 'Product name is required' };
    }

    const sanitized = this.sanitizeString(name, 200);
    if (!sanitized.isValid) {
      return sanitized;
    }

    if (sanitized.sanitizedValue!.length < 1) {
      return { isValid: false, error: 'Product name cannot be empty' };
    }

    return sanitized;
  }

  /**
   * Validate product description
   */
  static validateProductDescription(description: string): ValidationResult {
    if (!description) {
      return { isValid: true, sanitizedValue: '' };
    }

    return this.sanitizeString(description, 2000);
  }

  /**
   * Validate URL format
   */
  static validateUrl(url: string): ValidationResult {
    if (!url || typeof url !== 'string') {
      return { isValid: false, error: 'URL is required' };
    }

    try {
      const urlObj = new URL(url);
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        return { isValid: false, error: 'URL must use HTTP or HTTPS protocol' };
      }
      return { isValid: true, sanitizedValue: url.trim() };
    } catch {
      return { isValid: false, error: 'Invalid URL format' };
    }
  }

  /**
   * Validate required field
   */
  static validateRequired(value: any, fieldName: string): ValidationResult {
    if (value === null || value === undefined || value === '') {
      return { isValid: false, error: `${fieldName} is required` };
    }
    return { isValid: true, sanitizedValue: value };
  }

  /**
   * Validate string length
   */
  static validateLength(
    value: string, 
    minLength: number = 0, 
    maxLength: number = Infinity,
    fieldName: string = 'Field'
  ): ValidationResult {
    if (typeof value !== 'string') {
      return { isValid: false, error: `${fieldName} must be a string` };
    }

    if (value.length < minLength) {
      return { isValid: false, error: `${fieldName} must be at least ${minLength} characters` };
    }

    if (value.length > maxLength) {
      return { isValid: false, error: `${fieldName} cannot exceed ${maxLength} characters` };
    }

    return { isValid: true, sanitizedValue: value };
  }
}

/**
 * Form validation utilities
 */
export class FormValidator {
  private errors: Record<string, string> = {};

  /**
   * Add validation error
   */
  addError(field: string, message: string): void {
    this.errors[field] = message;
  }

  /**
   * Clear error for field
   */
  clearError(field: string): void {
    delete this.errors[field];
  }

  /**
   * Clear all errors
   */
  clearAllErrors(): void {
    this.errors = {};
  }

  /**
   * Get error for field
   */
  getError(field: string): string | undefined {
    return this.errors[field];
  }

  /**
   * Get all errors
   */
  getAllErrors(): Record<string, string> {
    return { ...this.errors };
  }

  /**
   * Check if form has errors
   */
  hasErrors(): boolean {
    return Object.keys(this.errors).length > 0;
  }

  /**
   * Validate field with custom validator
   */
  validateField(field: string, value: any, validator: (value: any) => ValidationResult): boolean {
    const result = validator(value);
    
    if (result.isValid) {
      this.clearError(field);
      return true;
    } else {
      this.addError(field, result.error!);
      return false;
    }
  }

  /**
   * Validate transfer form
   */
  validateTransferForm(data: { toPhone: string; amount: string; description?: string }): boolean {
    this.clearAllErrors();

    // Validate phone
    this.validateField('toPhone', data.toPhone, InputValidator.validatePhone);

    // Validate amount
    this.validateField('amount', data.amount, (value) => 
      InputValidator.validateAmount(value, 0.01, 100000)
    );

    // Validate description (optional)
    if (data.description) {
      this.validateField('description', data.description, (value) =>
        InputValidator.sanitizeString(value, 500)
      );
    }

    return !this.hasErrors();
  }

  /**
   * Validate product form
   */
  validateProductForm(data: {
    name: string;
    description?: string;
    price: string;
    category?: string;
    subBrand?: string;
  }): boolean {
    this.clearAllErrors();

    // Validate name
    this.validateField('name', data.name, InputValidator.validateProductName);

    // Validate price
    this.validateField('price', data.price, (value) =>
      InputValidator.validateAmount(value, 0.01, 10000000)
    );

    // Validate description (optional)
    if (data.description) {
      this.validateField('description', data.description, InputValidator.validateProductDescription);
    }

    // Validate category (optional)
    if (data.category) {
      this.validateField('category', data.category, (value) =>
        InputValidator.sanitizeString(value, 100)
      );
    }

    // Validate sub-brand (optional)
    if (data.subBrand) {
      this.validateField('subBrand', data.subBrand, (value) =>
        InputValidator.sanitizeString(value, 100)
      );
    }

    return !this.hasErrors();
  }
}

/**
 * Real-time validation hook for React components
 */
export function useFormValidation() {
  const validator = new FormValidator();

  const validateField = (field: string, value: any, validatorFn: (value: any) => ValidationResult) => {
    return validator.validateField(field, value, validatorFn);
  };

  const getFieldError = (field: string) => validator.getError(field);
  const hasErrors = () => validator.hasErrors();
  const clearErrors = () => validator.clearAllErrors();

  return {
    validateField,
    getFieldError,
    hasErrors,
    clearErrors,
    validator
  };
}