import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { followUpsApi } from '../api/client.js'
import { LoadingState, EmptyState } from '../components/UI.jsx'

const FILTERS = [
  { key: 'pending', label: 'Pending' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
]

export default function FollowUps() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('pending')
  const [togglingId, setTogglingId] = useState(null)

  useEffect(() => {
    loadTasks()
  }, [filter])

  const loadTasks = async () => {
    try {
      setLoading(true)
      setError(null)
      // Backend completed filter support karta hai; 'all' ke liye bina filter ke saare
      const params = filter === 'all' ? {} : { completed: filter === 'completed' }
      const res = await followUpsApi.listAll(params)
      // Backend {tasks: [...], total} wrapper return karta hai
      setTasks(res.data.tasks || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const toggleTask = async (task) => {
    try {
      setTogglingId(task.id)
      await followUpsApi.update(task.id, { completed: !task.completed })
      // Optimistic: list se hata do (filter ke hisaab se)
      if (filter !== 'all') {
        setTasks((prev) => prev.filter((t) => t.id !== task.id))
      } else {
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t))
        )
      }
    } catch (err) {
      setError(err.message)
      loadTasks()
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Follow-ups</h1>
        <p className="text-sm text-slate-500 mt-1">
          Tasks created manually or by the n8n workflow (Warm leads get auto follow-up tasks).
        </p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1 w-fit">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
              filter === f.key
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <LoadingState message="Loading tasks..." />
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="text-red-700 font-medium">Failed to load follow-ups</p>
          <p className="text-red-600 text-sm mt-1">{error}</p>
          <button onClick={loadTasks} className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">
            Retry
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <EmptyState
            title={filter === 'pending' ? 'No pending follow-ups' : filter === 'completed' ? 'No completed tasks yet' : 'No tasks at all'}
            description={
              filter === 'pending'
                ? 'Sab clear! Create tasks from a lead detail page, or run AI analysis on Warm leads — n8n workflow can auto-create follow-up tasks.'
                : 'Tasks will appear here as they are created and completed.'
            }
          />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {tasks.map((task) => (
            <div key={task.id} className="flex items-start gap-4 p-4 hover:bg-slate-50 transition">
              {/* Complete checkbox */}
              <button
                onClick={() => toggleTask(task)}
                disabled={togglingId === task.id}
                className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition ${
                  task.completed
                    ? 'bg-emerald-500 border-emerald-500'
                    : 'border-slate-300 hover:border-emerald-500'
                } ${togglingId === task.id ? 'opacity-50' : ''}`}
                title={task.completed ? 'Mark pending' : 'Mark complete'}
              >
                {task.completed && (
                  <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>

              {/* Task content */}
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${task.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                  {task.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded capitalize">
                    {task.task_type}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded capitalize ${
                      task.priority === 'high'
                        ? 'bg-red-50 text-red-600'
                        : task.priority === 'medium'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {task.priority} priority
                  </span>
                  {task.due_date && (
                    <span className="text-xs text-slate-400">
                      Due: {new Date(task.due_date).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>

              {/* Lead link */}
              <Link
                to={`/leads/${task.lead_id}`}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium whitespace-nowrap shrink-0 self-center"
              >
                Lead #{task.lead_id} →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
