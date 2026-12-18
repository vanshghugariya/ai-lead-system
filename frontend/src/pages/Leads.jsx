import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { leadsApi } from '../api/client.js'
import { CategoryBadge, StatusBadge, LoadingState, EmptyState } from '../components/UI.jsx'

// Debounce hook - search input mein thoda wait karta hai taaki har keystroke pe API call na ho
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

const CATEGORY_FILTERS = ['All', 'Hot', 'Warm', 'Cold']
const STATUS_FILTERS = ['All', 'New', 'Contacted', 'Qualified', 'Closed']

export default function Leads() {
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Filters state
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [status, setStatus] = useState('All')

  const debouncedSearch = useDebounce(search, 400)
  const isInitialMount = useRef(true)

  useEffect(() => {
    // Pehli baar loading spinner, baad mein silent refresh
    loadLeads(isInitialMount.current)
    isInitialMount.current = false
  }, [debouncedSearch, category, status])

  const loadLeads = async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true)
      setError(null)

      // Backend query params banao (backend mein param ka naam lead_status hai)
      const params = {}
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim()
      if (category !== 'All') params.category = category
      if (status !== 'All') params.lead_status = status

      const res = await leadsApi.list(params)
      // Backend {leads: [...], total} wrapper return karta hai
      setLeads(res.data.leads || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const deleteLead = async (lead) => {
    if (!window.confirm(`Delete "${lead.name}" permanently? This cannot be undone.`)) return
    try {
      await leadsApi.delete(lead.id)
      setLeads((prev) => prev.filter((l) => l.id !== lead.id))
    } catch (err) {
      alert(`Delete failed: ${err.message}`)
    }
  }

  const hasActiveFilters = search || category !== 'All' || status !== 'All'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leads</h1>
          <p className="text-sm text-slate-500 mt-1">{leads.length} lead(s) shown</p>
        </div>
        <Link
          to="/leads/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Lead
        </Link>
      </div>

      {/* Search & Filters bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search input */}
          <div className="relative flex-1">
            <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email or company..."
              className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Category filter pills */}
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            {CATEGORY_FILTERS.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                  category === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Status dropdown */}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>Status: {s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading / Error / Table */}
      {loading ? (
        <LoadingState message="Loading leads..." />
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="text-red-700 font-medium">Failed to load leads</p>
          <p className="text-red-600 text-sm mt-1">{error}</p>
          <button onClick={() => loadLeads()} className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">
            Retry
          </button>
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <EmptyState
            title={hasActiveFilters ? 'No leads match your filters' : 'No leads yet'}
            description={
              hasActiveFilters
                ? 'Try clearing the search or changing filters.'
                : 'Create your first lead to get started.'
            }
            actionText={hasActiveFilters ? 'Clear filters' : 'Add lead'}
            onAction={() => {
              if (hasActiveFilters) {
                setSearch('')
                setCategory('All')
                setStatus('All')
              }
            }}
          />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Lead</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Company</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Source</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5">
                      <Link to={`/leads/${lead.id}`} className="text-sm font-medium text-slate-900 hover:text-blue-600">
                        {lead.name}
                      </Link>
                      <p className="text-xs text-slate-400">{lead.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-600 hidden md:table-cell">{lead.company || '—'}</td>
                    <td className="px-5 py-3.5"><CategoryBadge category={lead.category} /></td>
                    <td className="px-5 py-3.5"><StatusBadge status={lead.status} /></td>
                    <td className="px-5 py-3.5 text-sm text-slate-500 hidden lg:table-cell capitalize">{lead.source || '—'}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition"
                          title="View details"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </Link>
                        <button
                          onClick={() => deleteLead(lead)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition"
                          title="Delete lead"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
