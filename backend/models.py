"""SQLAlchemy database models for AI Lead Management System."""

import ast
from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Text, Boolean, Index
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()


class Lead(Base):
    """Model representing a lead in the system."""

    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), nullable=False, unique=True)
    phone = Column(String(20), nullable=True)
    company = Column(String(150), nullable=True)
    enquiry_message = Column(Text, nullable=True)
    source = Column(String(100), nullable=True)  # website, form, phone, etc.

    # AI analysis relationship
    ai_analysis_id = Column(Integer, nullable=True)

    # Lead categorization
    category = Column(String(20), nullable=True, default="Cold")  # Hot, Warm, Cold
    status = Column(String(50), nullable=True, default="New")  # New, Contacted, Qualified, etc.

    # Timestamps
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # HubSpot integration
    hubspot_contact_id = Column(String(100), nullable=True)
    hubspot_deal_id = Column(String(100), nullable=True)

    # Duplicate prevention
    __table_args__ = (
        Index('ix_leads_email', 'email', unique=True),
        Index('ix_leads_category', 'category'),
        Index('ix_leads_created_at', 'created_at'),
    )

    def to_dict(self):
        """Convert model to dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "company": self.company,
            "enquiry_message": self.enquiry_message,
            "source": self.source,
            "category": self.category,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "hubspot_contact_id": self.hubspot_contact_id,
            "hubspot_deal_id": self.hubspot_deal_id,
        }


class AIAnalysis(Base):
    """Model representing AI analysis of a lead."""

    __tablename__ = "ai_analyses"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, nullable=False)

    # AI-generated fields
    summary = Column(Text, nullable=True)
    lead_category = Column(String(20), nullable=True)  # Hot, Warm, Cold
    requirements = Column(Text, nullable=True)  # JSON stored as text
    recommended_action = Column(String(200), nullable=True)
    reason = Column(Text, nullable=True)

    # Confidence score
    confidence_score = Column(Float, nullable=True, default=0.0)

    # Timestamps
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    # Relationship
    __table_args__ = (
        Index('ix_ai_analysis_lead_id', 'lead_id'),
        Index('ix_ai_analysis_category', 'lead_category'),
    )

    def to_dict(self):
        """Convert model to dictionary."""
        # requirements is stored as Text (string) in DB, but API contract
        # expects a list. Parse it back safely; fall back to [] on any issue.
        requirements = []
        if self.requirements:
            try:
                parsed = ast.literal_eval(self.requirements)
                requirements = list(parsed) if isinstance(parsed, (list, tuple)) else [str(parsed)]
            except (ValueError, SyntaxError):
                # Not a Python-literal string — treat as a single requirement
                requirements = [str(self.requirements)]

        return {
            "id": self.id,
            "lead_id": self.lead_id,
            "summary": self.summary,
            "lead_category": self.lead_category,
            "requirements": requirements,
            "recommended_action": self.recommended_action,
            "reason": self.reason,
            "confidence_score": self.confidence_score,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class FollowUpTask(Base):
    """Model representing follow-up tasks for leads."""

    __tablename__ = "follow_up_tasks"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, nullable=False)

    # Task details
    task_type = Column(String(50), nullable=False)  # call, email, meeting, etc.
    description = Column(Text, nullable=True)
    priority = Column(String(20), nullable=True, default="Medium")  # Low, Medium, High

    # Status
    completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime, nullable=True)

    # Due date
    due_date = Column(DateTime, nullable=True)

    # Timestamps
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index('ix_followup_lead_id', 'lead_id'),
        Index('ix_followup_completed', 'completed'),
        Index('ix_followup_due_date', 'due_date'),
    )

    def to_dict(self):
        """Convert model to dictionary."""
        return {
            "id": self.id,
            "lead_id": self.lead_id,
            "task_type": self.task_type,
            "description": self.description,
            "priority": self.priority,
            "completed": self.completed,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ActivityHistory(Base):
    """Model representing activity history for leads."""

    __tablename__ = "activity_history"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, nullable=False)

    # Activity details
    action = Column(String(100), nullable=False)  # created, updated, analyzed, etc.
    description = Column(Text, nullable=True)

    # User who performed the action
    user = Column(String(100), nullable=True)  # can be "system" or user name

    # Timestamps
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        Index('ix_activity_lead_id', 'lead_id'),
        Index('ix_activity_created_at', 'created_at'),
    )

    def to_dict(self):
        """Convert model to dictionary."""
        return {
            "id": self.id,
            "lead_id": self.lead_id,
            "action": self.action,
            "description": self.description,
            "user": self.user,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }