"""n8n webhook integration service.

Sends lead events to an n8n workflow via webhook URL.
If N8N_WEBHOOK_URL is not configured, operations are clearly
marked as skipped/mock - we never pretend the workflow ran.
"""

import os
import logging
from datetime import datetime
from typing import Dict, Any, Optional

import requests
from models import Lead, AIAnalysis

# Logger - never log secrets or full lead data
logger = logging.getLogger(__name__)


class N8NService:
    """Service to send lead events to n8n workflows."""

    def __init__(self):
        self.webhook_url = os.getenv("N8N_WEBHOOK_URL")
        self.timeout_seconds = 10

    def is_configured(self) -> bool:
        """Check if n8n webhook URL is actually configured.

        Returns False for the placeholder value in .env.example,
        so we never send data to a fake URL by mistake.
        """
        if not self.webhook_url:
            return False
        # Placeholder check - the example value contains "your-n8n-instance"
        if "your-n8n-instance" in self.webhook_url:
            return False
        return self.webhook_url.startswith(("http://", "https://"))

    def build_lead_payload(
        self,
        lead: Lead,
        analysis: Optional[AIAnalysis] = None,
        event: str = "new_lead",
    ) -> Dict[str, Any]:
        """Build the JSON payload sent to n8n.

        n8n workflow uses:
        - body.lead.category  -> to route Hot/Warm/Cold
        - body.lead.id        -> to call our API for follow-ups
        """
        payload = {
            "event": event,
            "timestamp": datetime.utcnow().isoformat(),
            "lead": lead.to_dict(),
        }
        if analysis:
            payload["analysis"] = {
                "summary": analysis.summary,
                "lead_category": analysis.lead_category,
                "requirements": analysis.requirements,
                "recommended_action": analysis.recommended_action,
                "reason": analysis.reason,
            }
        return payload

    def send_lead_event(
        self,
        lead: Lead,
        analysis: Optional[AIAnalysis] = None,
        event: str = "new_lead",
    ) -> Dict[str, Any]:
        """Send lead event to n8n webhook.

        Returns a result dict with an honest status:
        - "sent"    : n8n webhook received it (HTTP 200)
        - "skipped" : webhook URL not configured (mock mode)
        - "error"   : n8n was configured but the call failed
        """
        if not self.is_configured():
            return {
                "status": "skipped",
                "mode": "mock",
                "message": "N8N_WEBHOOK_URL not configured - event not sent",
            }

        payload = self.build_lead_payload(lead, analysis, event)

        try:
            response = requests.post(
                self.webhook_url,
                json=payload,
                timeout=self.timeout_seconds,
            )
            if response.ok:
                logger.info("n8n event delivered: %s for lead_id=%s", event, lead.id)
                return {
                    "status": "sent",
                    "mode": "real",
                    "message": f"n8n accepted the event (HTTP {response.status_code})",
                }
            # n8n responded but with an error status
            logger.warning("n8n returned HTTP %s for lead_id=%s", response.status_code, lead.id)
            return {
                "status": "error",
                "mode": "real",
                "message": f"n8n returned HTTP {response.status_code}",
            }
        except requests.exceptions.RequestException as exc:
            # Network error / timeout / DNS failure - n8n is probably not running
            logger.warning("n8n delivery failed for lead_id=%s: %s", lead.id, type(exc).__name__)
            return {
                "status": "error",
                "mode": "real",
                "message": f"Could not reach n8n: {type(exc).__name__} (is n8n running?)",
            }
