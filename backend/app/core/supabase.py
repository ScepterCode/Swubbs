from supabase import create_client, Client
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

class SupabaseClient:
    """Supabase client wrapper for the application"""
    
    def __init__(self):
        self._client: Client | None = None
        self._service_client: Client | None = None
    
    @property
    def client(self) -> Client:
        """Get the regular Supabase client (with anon key)"""
        if self._client is None:
            if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
                raise ValueError("Supabase URL and ANON_KEY must be configured")
            
            self._client = create_client(
                settings.SUPABASE_URL,
                settings.SUPABASE_ANON_KEY
            )
            logger.info("Supabase client initialized")
        
        return self._client
    
    @property
    def service_client(self) -> Client:
        """Get the service client (with service key for admin operations)"""
        if self._service_client is None:
            if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
                raise ValueError("Supabase URL and SERVICE_KEY must be configured")
            
            self._service_client = create_client(
                settings.SUPABASE_URL,
                settings.SUPABASE_SERVICE_KEY
            )
            logger.info("Supabase service client initialized")
        
        return self._service_client
    
    async def health_check(self) -> bool:
        """Check if Supabase connection is healthy"""
        try:
            # Simple query to test connection
            result = self.client.table("profiles").select("count", count="exact").limit(1).execute()
            return True
        except Exception as e:
            logger.error(f"Supabase health check failed: {e}")
            return False

# Global Supabase client instance
supabase_client = SupabaseClient()

def get_supabase_client() -> Client:
    """Get the Supabase client instance"""
    return supabase_client.client

def get_supabase_service_client() -> Client:
    """Get the Supabase service client instance"""
    return supabase_client.service_client