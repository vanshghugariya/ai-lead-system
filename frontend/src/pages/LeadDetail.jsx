import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { leadsApi, followUpsApi } from '../api/client.js'
import { CategoryBadge, StatusBadge, LoadingState, ConfirmModal } from '../components/UI.jsx'

const STATUSES = ['New', 'Contacted', 'Qualified', 'Closed']
const TASK_TYPES = ['call', 'email', 'meeting', 'demo', 'other']

// Action result banner - integration button results ke liye
function ActionBanner({ result, onClose }) {
  if (!result) return null
  const colorMap = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
    error: 'bg-red-50 border-red-200 text-red-800',
  }
  return (
    <div className={`mb-4 border rounded-lg p-4 flex items-start justify-between gap-3 ${colorMap[result.type]}`}>
      <div>
        <p className="text-sm font-semibold">{result.title}</p>
        {result.detail && <p className="text-sm mt-0.5 opacity-90">{result.detail}</p>}
      </div>
      <button onClick={onClose} className="text-lg leading-none opacity-60 hover:opacity-100">×</button>
    </div>
  )
}

// Section wrapper
function Section({ title, children, action }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  )
}

export default function LeadDetail() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [lead, setLead] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [activities, setActivities] = useState([])
  const [followUps, setFollowUps] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Action states
  const [analyzing, setAnalyzing] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [notifying, setNotifying] = useState(false)
  const [banner, setBanner] = useState(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Edit mode
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [saving, setSaving] = useState(false)

  // Notes
  const [note, setNote] = useState('')
  const [addingNote, setAddingNote] = useState(false)

  // Follow-up form
  const [showFupForm, setShowFupForm] = useState(false)
  const [fupForm, setFupForm] = useState({ task_type: 'call', description: '', priority: 'medium' })
  const [creatingFup, setCreatingFup] = useState(false)

  const bannerTimer = useRef(null)
  const showBanner = (result) => {
    setBanner(result)
    clearTimeout(bannerTimer.current)
    bannerTimer.current = setTimeout(() => setBanner(null), 8000)
  }

  useEffect(() => {
    loadLead()
    return () => clearTimeout(bannerTimer.current)
  }, [id])

  const loadLead = async () => {
    try {
      setLoading(true)
      setError(null)
      // 4 calls parallel mein
      const [leadRes, actRes, fupRes, recRes] = await Promise.all([
        leadsApi.get(id),
        leadsApi.getActivities(id).catch(() => ({ data: [] })),
        followUpsApi.listForLead(id).catch(() => ({ data: [] })),
        // LeadInDB mein analysis embedded nahi hota — recommendations endpoint se lete hain
        leadsApi.getRecommendations(id).catch(() => null),
      ])
      setLead(leadRes.data)
      const rec = recRes?.data?.recommendation
      if (rec && rec.source === 'ai') {
        setAnalysis({
          lead_category: recRes.data.lead_category,
          summary: null,
          requirements: Array.isArray(rec.requirements) ? rec.requirements.join(', ') : rec.requirements,
          recommended_action: rec.recommended_action,
          reason: rec.reason,
          confidence_score: null,
        })
      } else {
        setAnalysis(null)
      }
      setActivities(actRes.data.activities || [])
      setFollowUps(fupRes.data.tasks || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // ===== AI Analyze =====
  const handleAnalyze = async () => {
    try {
      setAnalyzing(true)
      const res = await leadsApi.analyze(id)
      // Backend {analysis, message} return karta hai — category n8n message se ya analysis se
      setAnalysis(res.data.analysis)
      const category = res.data.analysis.lead_category
      // Message mein n8n status honest dikhaya jaata hai: "(n8n: sent/skipped/error)"
      showBanner({
        type: 'success',
        title: `AI analysis complete — category: ${category}`,
        detail: res.data.message,
      })
      loadLead() // lead.category + activities refresh
    } catch (err) {
      showBanner({ type: 'error', title: 'AI analysis failed', detail: err.message })
    } finally {
      setAnalyzing(false)
    }
  }

  // ===== HubSpot Sync =====
  const handleHubSpotSync = async () => {
    try {
      setSyncing(true)
      const res = await leadsApi.syncHubspot(id)
      const mode = res.data.mode
      showBanner({
        type: mode === 'real' ? 'success' : mode === 'cached' ? 'info' : 'warning',
        title:
          mode === 'real'
            ? `Synced to HubSpot (${res.data.hubspot_contact_id})`
            : mode === 'cached'
            ? 'Already synced earlier'
            : 'HubSpot MOCK MODE — no real credentials set',
        detail: res.data.message || '',
      })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'HubSpot sync failed', detail: err.message })
    } finally {
      setSyncing(false)
    }
  }

  // ===== n8n Notify =====
  const handleNotifyN8n = async () => {
    try {
      setNotifying(true)
      const res = await leadsApi.notifyN8n(id)
      // Backend flat response: {n8n_status: sent|skipped|error, message, ...}
      const s = res.data.n8n_status
      showBanner({
        type: s === 'sent' ? 'success' : 'warning',
        title:
          s === 'sent'
            ? 'n8n webhook triggered successfully'
            : s === 'skipped'
            ? 'n8n skipped — webhook URL not configured'
            : 'n8n delivery failed',
        detail: res.data.message || '',
      })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'n8n trigger failed', detail: err.message })
    } finally {
      setNotifying(false)
    }
  }

  // ===== Edit Lead =====
  const startEdit = () => {
    setEditForm({
      name: lead.name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      company: lead.company || '',
      enquiry_message: lead.enquiry_message || '',
      source: lead.source || 'website',
      status: lead.status || 'New',
      category: lead.category || 'Cold',
    })
    setEditMode(true)
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      const res = await leadsApi.update(id, editForm)
      setLead(res.data)
      setEditMode(false)
      showBanner({ type: 'success', title: 'Lead updated' })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'Update failed', detail: err.message })
    } finally {
      setSaving(false)
    }
  }

  // ===== Status quick change =====
  const handleStatusChange = async (newStatus) => {
    try {
      const res = await leadsApi.update(id, { status: newStatus })
      setLead(res.data)
      showBanner({ type: 'info', title: `Status changed to ${newStatus}` })
    } catch (err) {
      showBanner({ type: 'error', title: 'Status update failed', detail: err.message })
    }
  }

  // ===== Delete =====
  const handleDelete = async () => {
    try {
      setDeleting(true)
      await leadsApi.delete(id)
      navigate('/leads')
    } catch (err) {
      showBanner({ type: 'error', title: 'Delete failed', detail: err.message })
      setDeleting(false)
    }
  }

  // ===== Add note =====
  const handleAddNote = async (e) => {
    e.preventDefault()
    if (!note.trim()) return
    try {
      setAddingNote(true)
      await leadsApi.addNote(id, note.trim())
      setNote('')
      showBanner({ type: 'success', title: 'Note added' })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'Could not add note', detail: err.message })
    } finally {
      setAddingNote(false)
    }
  }

  // ===== Follow-ups =====
  const handleCreateFollowUp = async (e) => {
    e.preventDefault()
    if (!fupForm.description.trim()) return
    try {
      setCreatingFup(true)
      // Note: backend FollowUpTaskCreate schema mein lead_id required field hai
      await followUpsApi.create(id, { lead_id: Number(id), ...fupForm })
      setFupForm({ task_type: 'call', description: '', priority: 'medium' })
      setShowFupForm(false)
      showBanner({ type: 'success', title: 'Follow-up task created' })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'Could not create task', detail: err.message })
    } finally {
      setCreatingFup(false)
    }
  }

  const toggleFollowUp = async (task) => {
    try {
      await followUpsApi.update(task.id, { completed: !task.completed })
      loadLead()
    } catch (err) {
      showBanner({ type: 'error', title: 'Update failed', detail: err.message })
    }
  }

  // ===== Render states =====
  if (loading) return <LoadingState message="Loading lead..." />

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-lg mx-auto mt-10">
        <p className="text-red-700 font-medium">Failed to load lead</p>
        <p className="text-red-600 text-sm mt-1">{error}</p>
        <div className="mt-4 flex gap-2 justify-center">
          <button onClick={loadLead} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">Retry</button>
          <Link to="/leads" className="px-4 py-2 border border-red-300 text-red-700 rounded-lg text-sm font-medium hover:bg-red-100">Back to leads</Link>
        </div>
      </div>
    )
  }

  if (!lead) return null

  const pendingFups = followUps.filter((f) => !f.completed)
  const completedFups = followUps.filter((f) => f.completed)

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Banner */}
      <ActionBanner result={banner} onClose={() => setBanner(null)} />

      {/* Header: back link + title + actions */}
      <div>
        <Link to="/leads" className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to leads
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mt-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg">
              {lead.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900">{lead.name}</h1>
                <CategoryBadge category={lead.category} />
                <StatusBadge status={lead.status} />
              </div>
              <p className="text-sm text-slate-500">{lead.email}{lead.company ? ` · ${lead.company}` : ''}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status dropdown */}
            <select
              value={lead.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {STATUSES.map((s) => <option key={s} value={s}>Status: {s}</option>)}
            </select>

            <button
              onClick={handleAnalyze}
              disabled={analyzing}
              className="px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              {analyzing ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
              )}
              {analyzing ? 'Analyzing...' : lead.ai_analysis_id ? 'Re-analyze' : 'AI Analyze'}
            </button>

            <button
              onClick={handleHubSpotSync}
              disabled={syncing}
              className="px-3 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50 flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              {syncing ? 'Syncing...' : lead.hubspot_contact_id ? 'Re-sync HubSpot' : 'Sync to HubSpot'}
            </button>

            <button
              onClick={handleNotifyN8n}
              disabled={notifying}
              className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              {notifying ? 'Sending...' : 'Notify n8n'}
            </button>

            <button onClick={startEdit} className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50">
              Edit
            </button>
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* EDIT MODE */}
      {editMode ? (
        <Section title="Edit Lead">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {['name', 'email', 'phone', 'company'].map((field) => (
              <div key={field}>
                <label className="block text-xs font-medium text-slate-500 uppercase mb-1">{field}</label>
                <input
                  type="text"
                  value={editForm[field] || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, [field]: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ))}
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Category</label>
              <select
                value={editForm.category}
                onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {['Hot', 'Warm', 'Cold'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Status</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Enquiry Message</label>
            <textarea
              rows={3}
              value={editForm.enquiry_message || ''}
              onChange={(e) => setEditForm((p) => ({ ...p, enquiry_message: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100">
            <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button onClick={() => setEditMode(false)} className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50">
              Cancel
            </button>
          </div>
        </Section>
      ) : (
        <>
          {/* MAIN GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left column (2/3): enquiry + AI analysis */}
            <div className="lg:col-span-2 space-y-6">
              {/* Enquiry */}
              <Section title="Enquiry Details">
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{lead.enquiry_message || '—'}</p>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div><p className="text-xs text-slate-400 uppercase">Phone</p><p className="text-slate-800 mt-0.5">{lead.phone || '—'}</p></div>
                  <div><p className="text-xs text-slate-400 uppercase">Source</p><p className="text-slate-800 mt-0.5 capitalize">{lead.source || '—'}</p></div>
                  <div><p className="text-xs text-slate-400 uppercase">Company</p><p className="text-slate-800 mt-0.5">{lead.company || '—'}</p></div>
                  <div><p className="text-xs text-slate-400 uppercase">Created</p><p className="text-slate-800 mt-0.5">{new Date(lead.created_at).toLocaleString()}</p></div>
                </div>
              </Section>

              {/* AI Analysis */}
              <Section
                title="AI Analysis"
                action={analysis ? (
                  <span className="text-xs px-2 py-1 bg-indigo-50 text-indigo-700 rounded-full font-medium">
                    Confidence: {Math.round((analysis.confidence_score || 0) * 100)}%
                  </span>
                ) : null}
              >
                {analysis ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <CategoryBadge category={analysis.lead_category} />
                      <span className="text-xs text-slate-400">assigned by AI</span>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-400 uppercase mb-1">Summary</p>
                      <p className="text-sm text-slate-700">{analysis.summary}</p>
                    </div>
                    {analysis.requirements && (
                      <div>
                        <p className="text-xs font-medium text-slate-400 uppercase mb-1">Requirements</p>
                        <p className="text-sm text-slate-700">{analysis.requirements}</p>
                      </div>
                    )}
                    <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-3">
                      <p className="text-xs font-medium text-indigo-500 uppercase mb-1">Recommended Action</p>
                      <p className="text-sm text-indigo-900 font-medium">{analysis.recommended_action}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-400 uppercase mb-1">Reason</p>
                      <p className="text-sm text-slate-600">{analysis.reason}</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-slate-500">No AI analysis yet.</p>
                    <button onClick={handleAnalyze} disabled={analyzing} className="mt-3 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">
                      {analyzing ? 'Analyzing...' : 'Run AI Analysis'}
                    </button>
                  </div>
                )}
              </Section>

              {/* Follow-ups */}
              <Section
                title={`Follow-ups (${pendingFups.length} pending, ${completedFups.length} done)`}
                action={
                  <button onClick={() => setShowFupForm(!showFupForm)} className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">
                    {showFupForm ? 'Cancel' : '+ New task'}
                  </button>
                }
              >
                {/* Create form */}
                {showFupForm && (
                  <form onSubmit={handleCreateFollowUp} className="mb-4 p-3 bg-slate-50 rounded-lg space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        value={fupForm.task_type}
                        onChange={(e) => setFupForm((p) => ({ ...p, task_type: e.target.value }))}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white capitalize"
                      >
                        {TASK_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
                      </select>
                      <select
                        value={fupForm.priority}
                        onChange={(e) => setFupForm((p) => ({ ...p, priority: e.target.value }))}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white capitalize"
                      >
                        {['high', 'medium', 'low'].map((p) => <option key={p} value={p} className="capitalize">{p} priority</option>)}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={fupForm.description}
                      onChange={(e) => setFupForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Task description e.g. Call to discuss pricing"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <button type="submit" disabled={creatingFup || !fupForm.description.trim()} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                      {creatingFup ? 'Creating...' : 'Create Task'}
                    </button>
                  </form>
                )}

                {followUps.length === 0 && !showFupForm ? (
                  <p className="text-sm text-slate-400 text-center py-4">No follow-up tasks yet.</p>
                ) : (
                  <div className="space-y-2">
                    {[...pendingFups, ...completedFups].map((task) => (
                      <div key={task.id} className={`flex items-start gap-3 p-3 rounded-lg border ${task.completed ? 'bg-slate-50 border-slate-100 opacity-60' : 'bg-white border-slate-200'}`}>
                        <button
                          onClick={() => toggleFollowUp(task)}
                          className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition ${
                            task.completed ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 hover:border-emerald-500'
                          }`}
                          title={task.completed ? 'Mark pending' : 'Mark complete'}
                        >
                          {task.completed && (
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm ${task.completed ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                            {task.description}
                          </p>
                          <div className="flex gap-2 mt-1">
                            <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded capitalize">{task.task_type}</span>
                            <span className={`text-xs px-2 py-0.5 rounded capitalize ${
                              task.priority === 'high' ? 'bg-red-50 text-red-600' :
                              task.priority === 'medium' ? 'bg-amber-50 text-amber-600' :
                              'bg-slate-100 text-slate-500'
                            }`}>{task.priority}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </div>

            {/* Right column (1/3): CRM info + notes + activity */}
            <div className="space-y-6">
              {/* CRM sync status */}
              <Section title="CRM & Automation">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">HubSpot Contact</span>
                    {lead.hubspot_contact_id ? (
                      <span className="font-mono text-xs text-emerald-700 bg-emerald-50 px-2 py-1 rounded">{lead.hubspot_contact_id}</span>
                    ) : (
                      <span className="text-slate-400 text-xs">Not synced</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">HubSpot Deal</span>
                    {lead.hubspot_deal_id ? (
                      <span className="font-mono text-xs text-emerald-700 bg-emerald-50 px-2 py-1 rounded">{lead.hubspot_deal_id}</span>
                    ) : (
                      <span className="text-slate-400 text-xs">—</span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-slate-100">
                  Without HUBSPOT_ACCESS_TOKEN in .env, sync runs in clearly-labelled mock mode.
                </p>
              </Section>

              {/* Notes */}
              <Section title="Notes">
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a note..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button type="submit" disabled={addingNote || !note.trim()} className="px-3 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-900 disabled:opacity-50">
                    Add
                  </button>
                </form>
              </Section>

              {/* Activity timeline */}
              <Section title="Activity History">
                {activities.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-4">No activity recorded yet.</p>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {activities.map((a) => (
                      <div key={a.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                          <div className="w-px h-full bg-slate-200" />
                        </div>
                        <div className="pb-1">
                          <p className="text-sm text-slate-800">{a.description || a.action}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {new Date(a.created_at).toLocaleString()} · {a.user || 'system'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </div>
          </div>
        </>
      )}

      {/* Delete confirm modal */}
      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="Delete this lead?"
        message={`"${lead.name}" and all related data (analysis, follow-ups, activities) will be permanently deleted. This cannot be undone.`}
        confirmText={deleting ? 'Deleting...' : 'Delete Permanently'}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
