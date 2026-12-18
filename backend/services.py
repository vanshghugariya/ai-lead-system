"""AI services for Lead Analysis."""

import os
from typing import Dict, Any
from pydantic import ValidationError
from models import AIAnalysis, Lead
from schemas import AIAnalysisCreate

class AIService:
    """Service to handle AI interactions."""

    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")

    def analyze_lead(self, lead: Lead) -> Dict[str, Any]:
        """Analyze lead enquiry using AI (Mock implementation)."""

        # NOTE: Real integration will call Gemini API here
        # Example structured output we want:
        # {
        #   "summary": "...",
        #   "lead_category": "Hot",
        #   "requirements": ["...", "..."],
        #   "recommended_action": "...",
        #   "reason": "..."
        # }

        # Mocking AI response based on enquiry text
        enquiry = (lead.enquiry_message or "").lower()

        if "urgent" in enquiry or "demo" in enquiry:
            category = "Hot"
        elif "details" in enquiry:
            category = "Warm"
        else:
            category = "Cold"

        return {
            "lead_id": lead.id,
            "summary": f"Lead enquiry about {lead.company or 'services'}",
            "lead_category": category,
            "requirements": ["Requirement 1", "Requirement 2"],
            "recommended_action": "Schedule demo",
            "reason": "Based on enquiry keywords"
        }

    def validate_ai_response(self, data: Dict[str, Any]) -> AIAnalysisCreate:
        """Validate AI response against Pydantic schema."""
        return AIAnalysisCreate(**data)
