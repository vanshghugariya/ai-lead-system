"""Pydantic schemas for request/response validation."""

from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, validator
import re


# ========== Lead Schemas ==========

class LeadCreate(BaseModel):
    """Schema for creating a new lead."""
    name: str = Field(..., min_length=1, max_length=100, description="Customer name")
    email: str = Field(..., min_length=1, max_length=150, description="Customer email")
    phone: Optional[str] = Field(None, max_length=20, description="Phone number")
    company: Optional[str] = Field(None, max_length=150, description="Company name")
    enquiry_message: Optional[str] = Field(None, description="Enquiry message")
    source: Optional[str] = Field(None, max_length=100, description="Source of enquiry")

    @validator("email")
    def validate_email_format(cls, v):
        """Validate email format."""
        pattern = r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"
        if not re.match(pattern, v):
            raise ValueError("Invalid email format")
        return v

    @validator("name")
    def validate_name_not_empty(cls, v):
        """Ensure name is not just whitespace."""
        if not v.strip():
            raise ValueError("Name cannot be empty or whitespace only")
        return v.strip()


class LeadUpdate(BaseModel):
    """Schema for updating a lead."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    company: Optional[str] = Field(None, max_length=150)
    category: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, max_length=50)
    phone: Optional[str] = Field(None, max_length=20)
    enquiry_message: Optional[str] = Field(None)
    source: Optional[str] = Field(None, max_length=100)

    @validator("category")
    def validate_category(cls, v):
        """Validate lead category."""
        if v and v not in ["Hot", "Warm", "Cold"]:
            raise ValueError("Category must be one of: Hot, Warm, Cold")
        return v


class LeadInDB(BaseModel):
    """Schema for lead as stored in database."""
    id: int
    name: str
    email: str
    phone: Optional[str]
    company: Optional[str]
    enquiry_message: Optional[str]
    source: Optional[str]
    category: Optional[str]
    status: Optional[str]
    created_at: datetime
    updated_at: datetime
    hubspot_contact_id: Optional[str]
    hubspot_deal_id: Optional[str]

    class Config:
        from_attributes = True


class LeadResponse(BaseModel):
    """Schema for lead API response."""
    lead: LeadInDB
    message: str = "Lead successfully processed"


# ========== AI Analysis Schemas ==========

class AIAnalysisCreate(BaseModel):
    """Schema for AI analysis creation."""
    lead_id: int
    summary: str = Field(..., max_length=500, description="Short summary of the lead")
    lead_category: str = Field(..., description="Hot, Warm, or Cold")
    requirements: List[str] = Field(..., description=["CRM integration", "Sales automation"])
    recommended_action: str = Field(..., description="Recommended next action")
    reason: str = Field(..., description="Reason for the category")


class AIAnalysisUpdate(BaseModel):
    """Schema for updating AI analysis."""
    summary: Optional[str] = Field(None, max_length=500)
    lead_category: Optional[str] = Field(None, description="Hot, Warm, or Cold")
    requirements: Optional[List[str]] = Field(None)
    recommended_action: Optional[str] = Field(None, max_length=200)
    reason: Optional[str] = Field(None)
    confidence_score: Optional[float] = Field(None, ge=0.0, le=1.0)


class AIAnalysisInDB(BaseModel):
    """Schema for AI analysis as stored in database."""
    id: int
    lead_id: int
    summary: Optional[str]
    lead_category: Optional[str]
    requirements: Optional[List[str]]
    recommended_action: Optional[str]
    reason: Optional[str]
    confidence_score: float
    created_at: datetime

    class Config:
        from_attributes = True


class AIAnalysisResponse(BaseModel):
    """Schema for AI analysis API response."""
    analysis: AIAnalysisInDB
    message: str = "Lead analysis completed"


# ========== Follow-up Task Schemas ==========

class FollowUpTaskCreate(BaseModel):
    """Schema for creating a follow-up task."""
    lead_id: int
    task_type: str = Field(..., description="Type of task: call, email, meeting")
    description: Optional[str] = Field(None, description="Task description")
    priority: Optional[str] = Field("Medium", description="Low, Medium, High")
    due_date: Optional[datetime] = Field(None, description="Due date for task")


class FollowUpTaskUpdate(BaseModel):
    """Schema for updating a follow-up task."""
    completed: Optional[bool] = Field(None)
    description: Optional[str] = Field(None)
    priority: Optional[str] = Field(None, description="Low, Medium, High")


class FollowUpTaskInDB(BaseModel):
    """Schema for follow-up task as stored in database."""
    id: int
    lead_id: int
    task_type: str
    description: Optional[str]
    priority: str
    completed: bool
    completed_at: Optional[datetime]
    due_date: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class FollowUpTaskResponse(BaseModel):
    """Schema for follow-up task API response."""
    task: FollowUpTaskInDB
    message: str = "Follow-up task updated"


# ========== Dashboard Schemas ==========

class DashboardStats(BaseModel):
    """Schema for dashboard statistics."""
    total_leads: int
    hot_leads: int
    warm_leads: int
    cold_leads: int
    recent_enquiries: int
    conversion_rate: float  # percentage

    class Config:
        from_attributes = True


class RecentLead(BaseModel):
    """Schema for recent lead in dashboard."""
    id: int
    name: str
    email: str
    company: Optional[str]
    category: str
    created_at: datetime
    status: str

    class Config:
        from_attributes = True


# ========== HubSpot Schemas ==========

class HubSpotContactCreate(BaseModel):
    """Schema for creating HubSpot contact."""
    email: str = Field(..., description="Contact email")
    firstname: Optional[str] = Field(None, description="First name")
    lastname: Optional[str] = Field(None, description="Last name")
    phone: Optional[str] = Field(None, description="Phone number")
    company: Optional[str] = Field(None, description="Company name")


class HubSpotContactResponse(BaseModel):
    """Schema for HubSpot contact response."""
    id: str
    email: str
    firstname: Optional[str]
    lastname: Optional[str]
    properties: Dict[str, Any]

    class Config:
        from_attributes = True


class HubSpotDealCreate(BaseModel):
    """Schema for creating HubSpot deal."""
    dealname: str = Field(..., description="Deal name")
    dealstage: str = Field("prospecting", description="Deal stage")
    amount: Optional[float] = Field(None, description="Deal amount")
    contact_id: str = Field(..., description="HubSpot contact ID")


# ========== API Request Schemas ==========

class AnalyzeLeadRequest(BaseModel):
    """Request schema for analyzing a lead."""
    # No additional fields needed - lead ID is in the URL
    pass


class SyncHubSpotRequest(BaseModel):
    """Request schema for syncing lead to HubSpot."""
    force_create: bool = Field(False, description="Force create even if duplicate exists")


class BulkCategoryUpdate(BaseModel):
    """Schema for bulk category update."""
    lead_ids: List[int] = Field(..., description="List of lead IDs to update")
    category: str = Field(..., description="New category: Hot, Warm, Cold")


class LeadNoteCreate(BaseModel):
    """Schema for adding a note to a lead."""
    note: str = Field(..., min_length=1, max_length=2000, description="Note text")
    user: Optional[str] = Field("sales_rep", max_length=100, description="Who wrote the note")