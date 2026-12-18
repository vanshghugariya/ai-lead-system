"""CRM Services for HubSpot Integration."""

import os
import requests
from typing import Dict, Any, Optional
from models import Lead

class HubSpotService:
    """Service to handle HubSpot CRM interactions."""

    def __init__(self):
        self.api_token = os.getenv("HUBSPOT_ACCESS_TOKEN")
        self.base_url = "https://api.hubapi.com/crm/v3"
        self.headers = {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": "application/json"
        }

    def is_configured(self) -> bool:
        """Check if HubSpot API is configured."""
        return self.api_token is not None and self.api_token != "your_hubspot_access_token"

    def create_contact(self, lead: Lead) -> Dict[str, Any]:
        """Create a contact in HubSpot."""
        if not self.is_configured():
            return self._mock_hubspot_sync(lead)

        data = {
            "properties": {
                "email": lead.email,
                "firstname": lead.name.split(' ')[0] if ' ' in lead.name else lead.name,
                "lastname": lead.name.split(' ')[1] if ' ' in lead.name else "",
                "phone": lead.phone,
                "company": lead.company
            }
        }

        response = requests.post(f"{self.base_url}/objects/contacts", json=data, headers=self.headers)
        response.raise_for_status()
        return response.json()

    def _mock_hubspot_sync(self, lead: Lead) -> Dict[str, Any]:
        """Mock HubSpot integration for testing."""
        return {
            "id": f"mock_hs_contact_{lead.id}",
            "properties": {
                "email": lead.email,
                "firstname": lead.name
            },
            "mode": "mock"
        }
