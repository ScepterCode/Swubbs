/**
 * Frontend security utilities
 */

/**
 * Secure token storage utilities
 */
export class SecureStorage {
  private static readonly TOKEN_KEY = 'swubs_auth_token';
  private static readonly REFRESH_TOKEN_KEY = 'swubs_refresh_token';
  private static readonly USER_DATA_KEY = 'swubs_user_data';

  /**
   * Store authentication token securely
   */
  static setAuthToken(token: string): void {
    try {
      // Use sessionStorage for more security (cleared on tab close)
      sessionStorage.setItem(this.TOKEN_KEY, token);
    } catch (error) {
      console.error('Failed to store auth token:', error);
    }
  }

  /**
   * Get authentication token
   */
  static getAuthToken(): string | null {
    try {
      return sessionStorage.getItem(this.TOKEN_KEY) || localStorage.getItem(this.TOKEN_KEY);
    } catch (error) {
      console.error('Failed to retrieve auth token:', error);
      return null;
    }
  }

  /**
   * Remove authentication token
   */
  static removeAuthToken(): void {
    try {
      sessionStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.TOKEN_KEY);
    } catch (error) {
      console.error('Failed to remove auth token:', error);
    }
  }

  /**
   * Store refresh token (use localStorage for persistence)
   */
  static setRefreshToken(token: string): void {
    try {
      localStorage.setItem(this.REFRESH_TOKEN_KEY, token);
    } catch (error) {
      console.error('Failed to store refresh token:', error);
    }
  }

  /**
   * Get refresh token
   */
  static getRefreshToken(): string | null {
    try {
      return localStorage.getItem(this.REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('Failed to retrieve refresh token:', error);
      return null;
    }
  }

  /**
   * Remove refresh token
   */
  static removeRefreshToken(): void {
    try {
      localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('Failed to remove refresh token:', error);
    }
  }

  /**
   * Store user data (non-sensitive)
   */
  static setUserData(userData: any): void {
    try {
      localStorage.setItem(this.USER_DATA_KEY, JSON.stringify(userData));
    } catch (error) {
      console.error('Failed to store user data:', error);
    }
  }

  /**
   * Get user data
   */
  static getUserData(): any | null {
    try {
      const data = localStorage.getItem(this.USER_DATA_KEY);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.error('Failed to retrieve user data:', error);
      return null;
    }
  }

  /**
   * Remove user data
   */
  static removeUserData(): void {
    try {
      localStorage.removeItem(this.USER_DATA_KEY);
    } catch (error) {
      console.error('Failed to remove user data:', error);
    }
  }

  /**
   * Clear all stored data
   */
  static clearAll(): void {
    this.removeAuthToken();
    this.removeRefreshToken();
    this.removeUserData();
  }
}

/**
 * CSRF protection utilities
 */
export class CSRFProtection {
  private static readonly CSRF_TOKEN_KEY = 'swubs_csrf_token';

  /**
   * Generate CSRF token
   */
  static generateToken(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Store CSRF token
   */
  static setToken(token: string): void {
    sessionStorage.setItem(this.CSRF_TOKEN_KEY, token);
  }

  /**
   * Get CSRF token
   */
  static getToken(): string | null {
    return sessionStorage.getItem(this.CSRF_TOKEN_KEY);
  }

  /**
   * Remove CSRF token
   */
  static removeToken(): void {
    sessionStorage.removeItem(this.CSRF_TOKEN_KEY);
  }

  /**
   * Get CSRF headers for requests
   */
  static getHeaders(): Record<string, string> {
    const token = this.getToken();
    return token ? { 'X-CSRF-Token': token } : {};
  }
}

/**
 * Input sanitization utilities
 */
export class InputSanitizer {
  /**
   * Sanitize HTML content
   */
  static sanitizeHtml(input: string): string {
    const div = document.createElement('div');
    div.textContent = input;
    return div.innerHTML;
  }

  /**
   * Remove dangerous characters
   */
  static removeDangerousChars(input: string): string {
    return input
      .replace(/[<>]/g, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+=/gi, '');
  }

  /**
   * Sanitize for display
   */
  static sanitizeForDisplay(input: string): string {
    return this.sanitizeHtml(this.removeDangerousChars(input));
  }
}

/**
 * Rate limiting utilities for frontend
 */
export class ClientRateLimit {
  private static requests: Map<string, number[]> = new Map();

  /**
   * Check if request is allowed
   */
  static isAllowed(endpoint: string, maxRequests: number = 10, windowMs: number = 60000): boolean {
    const now = Date.now();
    const key = endpoint;
    
    if (!this.requests.has(key)) {
      this.requests.set(key, []);
    }

    const timestamps = this.requests.get(key)!;
    
    // Remove old timestamps
    const cutoff = now - windowMs;
    const validTimestamps = timestamps.filter(timestamp => timestamp > cutoff);
    
    // Check if limit exceeded
    if (validTimestamps.length >= maxRequests) {
      return false;
    }

    // Add current request
    validTimestamps.push(now);
    this.requests.set(key, validTimestamps);
    
    return true;
  }

  /**
   * Get remaining requests
   */
  static getRemainingRequests(endpoint: string, maxRequests: number = 10, windowMs: number = 60000): number {
    const now = Date.now();
    const key = endpoint;
    
    if (!this.requests.has(key)) {
      return maxRequests;
    }

    const timestamps = this.requests.get(key)!;
    const cutoff = now - windowMs;
    const validTimestamps = timestamps.filter(timestamp => timestamp > cutoff);
    
    return Math.max(0, maxRequests - validTimestamps.length);
  }

  /**
   * Clear rate limit data
   */
  static clear(endpoint?: string): void {
    if (endpoint) {
      this.requests.delete(endpoint);
    } else {
      this.requests.clear();
    }
  }
}

/**
 * Security headers utilities
 */
export class SecurityHeaders {
  /**
   * Get security headers for API requests
   */
  static getHeaders(): Record<string, string> {
    return {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
      ...CSRFProtection.getHeaders(),
    };
  }
}

/**
 * Secure random utilities
 */
export class SecureRandom {
  /**
   * Generate secure random string
   */
  static generateString(length: number = 32): string {
    const array = new Uint8Array(length);
    crypto.getRandomValues(array);
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Generate secure random number
   */
  static generateNumber(min: number = 0, max: number = 1000000): number {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    return min + (array[0] % (max - min + 1));
  }

  /**
   * Generate secure PIN
   */
  static generatePin(length: number = 6): string {
    const digits = '0123456789';
    let result = '';
    
    for (let i = 0; i < length; i++) {
      const randomIndex = this.generateNumber(0, digits.length - 1);
      result += digits[randomIndex];
    }
    
    return result;
  }
}

/**
 * Content Security Policy utilities
 */
export class CSPUtils {
  /**
   * Check if inline scripts are allowed
   */
  static areInlineScriptsAllowed(): boolean {
    try {
      // Try to create a script element and see if it executes
      const script = document.createElement('script');
      script.textContent = 'window.__csp_test = true;';
      document.head.appendChild(script);
      document.head.removeChild(script);
      
      const allowed = !!(window as any).__csp_test;
      delete (window as any).__csp_test;
      
      return allowed;
    } catch {
      return false;
    }
  }

  /**
   * Report CSP violation
   */
  static reportViolation(violation: any): void {
    console.warn('CSP Violation:', violation);
    
    // In production, you might want to send this to your logging service
    if (process.env.NODE_ENV === 'production') {
      // Send to logging service
      fetch('/api/v1/security/csp-violation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(violation)
      }).catch(console.error);
    }
  }
}

/**
 * Environment security checks
 */
export class EnvironmentSecurity {
  /**
   * Check if running in secure context (HTTPS)
   */
  static isSecureContext(): boolean {
    return window.isSecureContext || location.protocol === 'https:';
  }

  /**
   * Check if running in development mode
   */
  static isDevelopment(): boolean {
    return process.env.NODE_ENV === 'development';
  }

  /**
   * Check if running in production mode
   */
  static isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  }

  /**
   * Warn about insecure context
   */
  static warnIfInsecure(): void {
    if (!this.isSecureContext() && this.isProduction()) {
      console.warn('Application is running in an insecure context. HTTPS is required for production.');
    }
  }

  /**
   * Check for development tools
   */
  static checkDevTools(): boolean {
    const threshold = 160;
    
    if (window.outerHeight - window.innerHeight > threshold || 
        window.outerWidth - window.innerWidth > threshold) {
      return true;
    }
    
    return false;
  }
}

// Initialize security checks on module load
if (typeof window !== 'undefined') {
  EnvironmentSecurity.warnIfInsecure();
  
  // Set up CSP violation reporting
  document.addEventListener('securitypolicyviolation', CSPUtils.reportViolation);
}