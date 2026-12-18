"""API routes for AI Lead Management System."""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import requests

from database import get_db, create_db_and_tables
from models import Lead, AIAnalysis, FollowUpTask, ActivityHistory
from schemas import (
    LeadCreate, LeadUpdate, LeadInDB, LeadResponse,
    AIAnalysisCreate, AIAnalysisUpdate, AIAnalysisInDB, AIAnalysisResponse,
    FollowUpTaskCreate, FollowUpTaskUpdate, FollowUpTaskInDB, FollowUpTaskResponse,
    DashboardStats, RecentLead, HubSpotContactCreate, HubSpotDealCreate,
    AnalyzeLeadRequest, SyncHubSpotRequest, BulkCategoryUpdate, LeadNoteCreate
)
from services import AIService
from crm_services import HubSpotService
from n8n_services import N8NService

ai_service = AIService()
hubspot_service = HubSpotService()
n8n_service = N8NService()

# Create router
router = APIRouter(prefix="/api", tags=["leads"])


# ========== Lead Routes ==========

@router.post("/leads", response_model=LeadResponse, status_code=status.HTTP_201_CREATED)
async def create_lead(
    lead_data: LeadCreate,
    db: Session = Depends(get_db),
    background_tasks: BackgroundTasks = None
):
    """Create a new lead with validation."""
    # Check for existing lead with same email (duplicate prevention)
    existing_lead = db.query(Lead).filter(Lead.email == lead_data.email).first()
    if existing_lead:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Lead with email {lead_data.email} already exists"
        )

    # Create new lead
    new_lead = Lead(
        name=lead_data.name.strip(),
        email=lead_data.email.strip().lower(),
        phone=lead_data.phone.strip() if lead_data.phone else None,
        company=lead_data.company.strip() if lead_data.company else None,
        enquiry_message=lead_data.enquiry_message.strip() if lead_data.enquiry_message else None,
        source=lead_data.source.strip() if lead_data.source else None,
    )

    db.add(new_lead)
    db.commit()
    db.refresh(new_lead)

    # Log activity
    if background_tasks:
        background_tasks.add_task(
            log_activity,
            db=db,
            lead_id=new_lead.id,
            action="created",
            user="system"
        )
    else:
        log_activity_sync(db, lead_id=new_lead.id, action="created", user="system")

    return LeadResponse(lead=new_lead.to_dict(), message="Lead successfully created")


@router.get("/leads", response_model=dict)
async def list_leads(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = None,
    lead_status: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List leads with search and filtering."""
    query = db.query(Lead)

    # Filter by category
    if category and category in ["Hot", "Warm", "Cold"]:
        query = query.filter(Lead.category == category)

    # Filter by status (query param still named "status" for the client)
    if lead_status:
        query = query.filter(Lead.status == lead_status)

    # Search by name, email or company
    if search:
        query = query.filter(
            (Lead.name.ilike(f"%{search}%"))
            | (Lead.email.ilike(f"%{search}%"))
            | (Lead.company.ilike(f"%{search}%"))
        )

    # Order by creation date (newest first)
    query = query.order_by(Lead.created_at.desc())

    # Apply pagination
    total = query.count()
    leads = query.offset(skip).limit(limit).all()

    lead_responses = [lead.to_dict() for lead in leads]

    return {
        "leads": lead_responses,
        "total": total,
        "skip": skip,
        "limit": limit,
        "message": f"Found {total} leads"
    }


@router.get("/leads/{lead_id}", response_model=LeadInDB)
async def get_lead(
    lead_id: int,
    db: Session = Depends(get_db)
):
    """Get a single lead by ID."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )
    return lead.to_dict()


@router.put("/leads/{lead_id}", response_model=LeadInDB)
async def update_lead(
    lead_id: int,
    lead_data: LeadUpdate,
    db: Session = Depends(get_db)
):
    """Update a lead."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    # Update fields if provided
    if lead_data.name is not None:
        lead.name = lead_data.name.strip()
    if lead_data.company is not None:
        lead.company = lead_data.company.strip()
    if lead_data.category is not None:
        lead.category = lead_data.category
    if lead_data.status is not None:
        lead.status = lead_data.status
    if lead_data.phone is not None:
        lead.phone = lead_data.phone.strip() if lead_data.phone else None
    if lead_data.enquiry_message is not None:
        lead.enquiry_message = lead_data.enquiry_message.strip() if lead_data.enquiry_message else None
    if lead_data.source is not None:
        lead.source = lead_data.source.strip() if lead_data.source else None

    lead.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(lead)

    # Log activity
    log_activity_sync(db, lead_id=lead.id, action="updated", user="system")

    return lead.to_dict()


@router.delete("/leads/{lead_id}")
async def delete_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    background_tasks: BackgroundTasks = None
):
    """Delete a lead with confirmation."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    # Log activity before deleting
    if background_tasks:
        background_tasks.add_task(
            log_activity,
            db=db,
            lead_id=lead.id,
            action="deleted",
            user="system"
        )
    else:
        log_activity_sync(db, lead_id=lead.id, action="deleted", user="system")

    db.delete(lead)
    db.commit()

    return {
        "message": f"Lead ID {lead_id} successfully deleted",
        "deleted_lead": {
            "id": lead.id,
            "name": lead.name,
            "email": lead.email
        }
    }


# ========== AI Analysis Routes ==========

@router.post("/leads/{lead_id}/analyze", response_model=AIAnalysisResponse)
async def analyze_lead(
    lead_id: int,
    request: AnalyzeLeadRequest,
    db: Session = Depends(get_db)
):
    """Analyze a lead using AI."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    # Check if AI analysis already exists
    existing_analysis = db.query(AIAnalysis).filter(AIAnalysis.lead_id == lead_id).first()
    if existing_analysis:
        return AIAnalysisResponse(
            analysis=existing_analysis.to_dict(),
            message="AI analysis already exists for this lead"
        )

    # Call AI service
    ai_raw_data = ai_service.analyze_lead(lead)

    # Validate with Pydantic
    try:
        validated_data = ai_service.validate_ai_response(ai_raw_data)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"AI output validation failed: {str(e)}"
        )

    # Save to DB
    analysis = AIAnalysis(
        lead_id=lead.id,
        summary=validated_data.summary,
        lead_category=validated_data.lead_category,
        requirements=str(validated_data.requirements),
        recommended_action=validated_data.recommended_action,
        reason=validated_data.reason,
        confidence_score=0.95 # Mock confidence
    )

    db.add(analysis)
    # Update lead category
    lead.category = validated_data.lead_category
    db.commit()
    db.refresh(analysis)

    log_activity_sync(db, lead_id=lead.id, action="analyzed", user="system")

    # Send event to n8n (async in background so analysis returns fast)
    # n8n routes: Hot -> notify team, Warm -> create task, Cold -> nurture
    n8n_result = n8n_service.send_lead_event(lead=lead, analysis=analysis, event="lead_analyzed")

    return AIAnalysisResponse(
        analysis=analysis.to_dict(),
        message=f"Lead analysis completed (n8n: {n8n_result['status']})"
    )


@router.post("/leads/{lead_id}/notify-n8n")
async def trigger_n8n_webhook(
    lead_id: int,
    db: Session = Depends(get_db)
):
    """Manually trigger the n8n webhook for a lead (useful for testing workflows)."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    analysis = db.query(AIAnalysis).filter(AIAnalysis.lead_id == lead_id).first()
    result = n8n_service.send_lead_event(lead=lead, analysis=analysis, event="manual_trigger")

    log_activity_sync(
        db,
        lead_id=lead.id,
        action=f"n8n_{result['status']}",
        user="system"
    )

    return {
        "lead_id": lead.id,
        "n8n_status": result["status"],
        "mode": result["mode"],
        "message": result["message"],
        "payload_preview": n8n_service.build_lead_payload(lead, analysis, "manual_trigger")
    }


@router.post("/leads/{lead_id}/sync-hubspot")
async def sync_hubspot(
    lead_id: int,
    request: SyncHubSpotRequest,
    db: Session = Depends(get_db)
):
    """Sync lead with HubSpot CRM."""
    # Check if lead exists
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    # Check if already synced to HubSpot
    if lead.hubspot_contact_id and not request.force_create:
        return {
            "message": f"Lead already synced to HubSpot (contact ID: {lead.hubspot_contact_id})",
            "hubspot_contact_id": lead.hubspot_contact_id,
            "hubspot_deal_id": lead.hubspot_deal_id,
            "mode": "cached",
        }

    # Determine mode (real or mock)
    mode = "real" if hubspot_service.is_configured() else "mock"

    # Call HubSpot service (real or mock automatically)
    try:
        hubspot_result = hubspot_service.create_contact(lead)
    except requests.exceptions.RequestException as e:
        # Never crash - return error details but do not leak secrets
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"HubSpot API error: {str(e)[:200]}"
        )

    # Extract IDs (real API returns 'id', mock returns 'id' too)
    contact_id = hubspot_result.get("id")
    deal_id = None  # Deal creation is a future enhancement

    # Update lead with HubSpot identifiers
    lead.hubspot_contact_id = contact_id
    db.commit()

    # Log activity
    log_activity_sync(db, lead_id=lead.id, action="synced_hubspot", user="system")

    return {
        "message": f"Lead {lead.name} synced to HubSpot ({mode} mode)",
        "hubspot_contact_id": contact_id,
        "hubspot_deal_id": deal_id,
        "mode": mode,
        "note": None if mode == "real" else "Using mock integration - configure HUBSPOT_ACCESS_TOKEN in .env for real sync",
    }


# ========== Dashboard Routes ==========

@router.get("/dashboard/stats", response_model=DashboardStats)
async def get_dashboard_stats(db: Session = Depends(get_db)):
    """Get dashboard statistics."""
    total_leads = db.query(Lead).count()
    hot_leads = db.query(Lead).filter(Lead.category == "Hot").count()
    warm_leads = db.query(Lead).filter(Lead.category == "Warm").count()
    cold_leads = db.query(Lead).filter(Lead.category == "Cold").count()

    # Recent enquiries (leads created in last 7 days - simplified)
    from datetime import datetime, timedelta
    week_ago = datetime.utcnow() - timedelta(days=7)
    recent_enquiries = db.query(Lead).filter(Lead.created_at >= week_ago).count()

    # Calculate conversion rate (simplified)
    # Conversion = (Hot + Warm) / Total, as percentage
    if total_leads > 0:
        conversion_rate = round(((hot_leads + warm_leads) / total_leads) * 100, 2)
    else:
        conversion_rate = 0.0

    stats = DashboardStats(
        total_leads=total_leads,
        hot_leads=hot_leads,
        warm_leads=warm_leads,
        cold_leads=cold_leads,
        recent_enquiries=recent_enquiries,
        conversion_rate=conversion_rate,
    )

    return stats


@router.get("/dashboard/recent", response_model=List[RecentLead])
async def get_recent_leads(
    limit: int = 10,
    db: Session = Depends(get_db)
):
    """Get recent leads for dashboard."""
    leads = db.query(Lead).order_by(Lead.created_at.desc()).limit(limit).all()

    return [
        RecentLead(
            id=lead.id,
            name=lead.name,
            email=lead.email,
            company=lead.company,
            category=lead.category or "Cold",
            created_at=lead.created_at,
            status=lead.status or "New",
        )
        for lead in leads
    ]


# ========== Follow-up Task Routes ==========

@router.get("/follow-ups", response_model=dict)
async def list_all_follow_ups(
    completed: Optional[bool] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    """List all follow-up tasks (optionally filter by completion status)."""
    query = db.query(FollowUpTask)

    if completed is not None:
        query = query.filter(FollowUpTask.completed == completed)

    query = query.order_by(FollowUpTask.due_date.asc().nullslast(), FollowUpTask.created_at.desc())
    total = query.count()
    tasks = query.offset(skip).limit(limit).all()

    return {
        "tasks": [task.to_dict() for task in tasks],
        "total": total,
        "skip": skip,
        "limit": limit,
    }


@router.get("/leads/{lead_id}/follow-ups", response_model=dict)
async def list_lead_follow_ups(
    lead_id: int,
    db: Session = Depends(get_db)
):
    """List all follow-up tasks for one lead."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    tasks = (
        db.query(FollowUpTask)
        .filter(FollowUpTask.lead_id == lead_id)
        .order_by(FollowUpTask.created_at.desc())
        .all()
    )

    return {
        "lead_id": lead_id,
        "tasks": [task.to_dict() for task in tasks],
        "pending_count": sum(1 for t in tasks if not t.completed),
        "completed_count": sum(1 for t in tasks if t.completed),
    }


@router.post("/leads/{lead_id}/follow-ups", response_model=FollowUpTaskResponse)
async def create_follow_up(
    lead_id: int,
    task_data: FollowUpTaskCreate,
    db: Session = Depends(get_db)
):
    """Create a follow-up task for a lead."""
    # Check if lead exists
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    new_task = FollowUpTask(
        lead_id=lead_id,
        task_type=task_data.task_type,
        description=task_data.description,
        priority=task_data.priority or "Medium",
        due_date=task_data.due_date,
    )

    db.add(new_task)
    db.commit()
    db.refresh(new_task)

    # Log activity
    log_activity_sync(db, lead_id=lead.id, action="followup_created", user="system")

    return FollowUpTaskResponse(task=new_task.to_dict(), message="Follow-up task created successfully")


@router.get("/leads/{lead_id}/recommendations", response_model=dict)
async def get_lead_recommendations(
    lead_id: int,
    db: Session = Depends(get_db)
):
    """View AI follow-up recommendations and pending tasks for a lead."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    analysis = db.query(AIAnalysis).filter(AIAnalysis.lead_id == lead_id).first()
    tasks = (
        db.query(FollowUpTask)
        .filter(FollowUpTask.lead_id == lead_id, FollowUpTask.completed == False)
        .all()
    )

    # Build recommendation from AI analysis, with a safe fallback
    if analysis:
        recommendation = {
            "source": "ai",
            "recommended_action": analysis.recommended_action,
            "reason": analysis.reason,
            "requirements": analysis.requirements,
        }
    else:
        recommendation = {
            "source": "fallback",
            "recommended_action": "Run AI analysis to get recommendations",
            "reason": "Lead has not been analyzed yet",
            "requirements": [],
        }

    return {
        "lead_id": lead_id,
        "lead_category": lead.category,
        "lead_status": lead.status,
        "recommendation": recommendation,
        "pending_tasks": [task.to_dict() for task in tasks],
        "pending_count": len(tasks),
    }


@router.put("/follow-ups/{task_id}", response_model=FollowUpTaskResponse)
async def update_follow_up(
    task_id: int,
    task_data: FollowUpTaskUpdate,
    db: Session = Depends(get_db)
):
    """Update a follow-up task (mark complete, etc.)."""
    task = db.query(FollowUpTask).filter(FollowUpTask.id == task_id).first()
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Follow-up task with ID {task_id} not found"
        )

    if task_data.completed is not None:
        task.completed = task_data.completed
        if task_data.completed:
            task.completed_at = datetime.utcnow()
        else:
            task.completed_at = None

    if task_data.description is not None:
        task.description = task_data.description

    if task_data.priority is not None:
        task.priority = task_data.priority

    task.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(task)

    # Log activity
    log_activity_sync(db, lead_id=task.lead_id, action="followup_updated", user="system")

    return FollowUpTaskResponse(task=task.to_dict(), message="Follow-up task updated successfully")


@router.get("/leads/{lead_id}/activities", response_model=dict)
async def get_lead_activities(
    lead_id: int,
    db: Session = Depends(get_db)
):
    """Get audit/activity history for a lead."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    activities = (
        db.query(ActivityHistory)
        .filter(ActivityHistory.lead_id == lead_id)
        .order_by(ActivityHistory.created_at.desc())
        .all()
    )

    return {
        "lead_id": lead_id,
        "activities": [a.to_dict() for a in activities]
    }


@router.post("/leads/{lead_id}/notes", response_model=dict)
async def add_lead_note(
    lead_id: int,
    note: str,
    user: Optional[str] = "sales_rep",
    db: Session = Depends(get_db)
):
    """Add a manual note to the lead's activity history."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} not found"
        )

    activity = ActivityHistory(
        lead_id=lead_id,
        action="note_added",
        description=note,
        user=user,
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)

    return {
        "message": "Note added successfully",
        "activity": activity.to_dict()
    }


# ========== Helper Functions ==========

def log_activity_sync(db: Session, lead_id: int, action: str, user: str):
    """Log activity to the database (synchronous version)."""
    activity = ActivityHistory(
        lead_id=lead_id,
        action=action,
        description=f"Lead {lead_id} - {action}",
        user=user,
    )
    db.add(activity)
    db.commit()


def log_activity(db: Session, lead_id: int, action: str, user: str):
    """Log activity asynchronously."""
    # Simulate async operation
    import asyncio
    asyncio.create_task(log_activity_sync(db, lead_id, action, user))
