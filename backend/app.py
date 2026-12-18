"""Main FastAPI application for AI Lead Management System."""

from fastapi import FastAPI, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn
import os
from dotenv import load_dotenv

load_dotenv()

# Import routes and database init
from routes import router as api_router
from database import create_db_and_tables

# Initialize FastAPI app
app = FastAPI(
    title="AI Lead Management System",
    description="A professional lead management and sales automation system with AI-powered analysis",
    version="1.0.0"
)


@app.on_event("startup")
def on_startup():
    """Create database tables on application startup."""
    create_db_and_tables()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router)

# Health check endpoint
@app.get("/api/health")
async def health_check():
    """Health check endpoint to verify server is running."""
    return {
        "status": "OK",
        "message": "Server is running",
        "version": "1.0.0"
    }

# Root endpoint
@app.get("/")
async def root():
    """Root endpoint with API information."""
    return {
        "message": "AI Lead Management System API",
        "documentation": "/docs",
        "endpoints": {
            "leads": "/api/leads",
            "lead_detail": "/api/leads/{id}",
            "analyze": "/api/leads/{id}/analyze",
            "dashboard": "/api/dashboard/stats",
            "hubspot_sync": "/api/leads/{id}/sync-hubspot"
        }
    }

if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.getenv("PORT", 8000))
    )