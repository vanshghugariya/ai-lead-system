# n8n Workflow Setup Guide

This workflow automates lead routing based on AI categorization:
- **Hot Lead** -> Instant notification for the sales team (can connect to Slack/Email/Telegram).
- **Warm Lead** -> Automatically creates a follow-up task via our FastAPI endpoint (`POST /api/leads/{id}/follow-ups`).
- **Cold Lead** -> Added to an email nurture campaign list.

---

## Prerequisites
1. Install n8n locally or sign up for n8n cloud:
   ```bash
   # Via npm:
   npx n8n
   # Or via Docker:
   docker run -it --rm --name n8n -p 5678:5678 -v ~/.n8n:/home/node/.n8n n8nio/n8n
   ```
2. Open n8n in your browser: `http://localhost:5678`

---

## Setup Steps

### 1. Import Workflow
1. In n8n, click **Workflows** in the left sidebar.
2. Click **Add workflow** -> click the three dots (`...`) in top right -> **Import from file**.
3. Select `lead_workflow.json` from this folder.

### 2. Copy the Webhook URL
1. Double-click the **Webhook - New Lead** node.
2. Copy the **Production URL** (or Test URL for debugging).
   - Looks like: `http://localhost:5678/webhook/new-lead` (or a cloud URL).

### 3. Update your `.env` file
Add the copied webhook URL to `ai-lead-system/.env`:
```env
N8N_WEBHOOK_URL=http://localhost:5678/webhook/new-lead
```

### 4. Activate the Workflow
1. In n8n, flip the toggle switch at the top from **Inactive** to **Active**.
2. Click **Save**.

### 5. Test the Integration
Trigger a test from our backend:
```bash
curl -X POST http://localhost:8000/api/leads/1/notify-n8n
```
Or use the frontend "Sync with n8n" button.

---

## Important Honesty Policy
If `N8N_WEBHOOK_URL` is empty or left as the placeholder, our backend **will not pretend** the workflow ran — it will return `status: "skipped"` with a clear note.
