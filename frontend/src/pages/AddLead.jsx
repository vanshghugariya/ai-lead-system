import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { leadsApi } from '../api/client.js'

const SOURCES = ['website', 'referral', 'linkedin', 'email', 'event', 'other']

// Client-side validation - backend pe bhi Pydantic validation hai (double layer)
function validateForm(form) {
  const errors = {}

  if (!form.name.trim()) errors.name = 'Name is required'
  else if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters'

  if (!form.email.trim()) errors.email = 'Email is required'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    errors.email = 'Please enter a valid email address'

  if (form.phone && !/^[+\d][\d\s\-()]{5,19}$/.test(form.phone.trim()))
    errors.phone = 'Please enter a valid phone number'

  if (!form.enquiry_message.trim()) errors.enquiry_message = 'Enquiry message is required'
  else if (form.enquiry_message.trim().length < 10)
    errors.enquiry_message = 'Please describe your enquiry (min 10 characters)'

  return errors
}

const inputClass = (hasError) =>
  `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 transition ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500 bg-red-50'
      : 'border-slate-300 focus:ring-blue-500 focus:border-blue-500'
  }`

export default function AddLead() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    enquiry_message: '',
    source: 'website',
  })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState(null)
  const [createdLead, setCreatedLead] = useState(null)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    // Field edit hote hi uska error clear karo
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }))
    if (serverError) setServerError(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    // Pehle client-side validation
    const validationErrors = validateForm(form)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    try {
      setSubmitting(true)
      setServerError(null)
      const res = await leadsApi.create({
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
      })
      // Backend {lead: {...}, message} wrapper return karta hai
      setCreatedLead(res.data.lead)
    } catch (err) {
      setServerError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Success screen - user ko options do aage kya karna hai
  if (createdLead) {
    return (
      <div className="max-w-lg mx-auto mt-10">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
          <div className="w-14 h-14 bg-emerald-50 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-4">Lead created!</h2>
          <p className="text-sm text-slate-500 mt-2">
            <span className="font-medium text-slate-700">{createdLead.name}</span> has been added to your pipeline.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => navigate(`/leads/${createdLead.id}`)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
            >
              View & Analyze Lead
            </button>
            <button
              onClick={() => {
                setCreatedLead(null)
                setForm({ name: '', email: '', phone: '', company: '', enquiry_message: '', source: 'website' })
              }}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50"
            >
              Add Another
            </button>
            <Link
              to="/leads"
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50"
            >
              All Leads
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Add New Lead</h1>
        <p className="text-sm text-slate-500 mt-1">
          Fill in the enquiry details. AI analysis will categorize it as Hot, Warm or Cold.
        </p>
      </div>

      {/* Server error banner (duplicate email etc.) */}
      {serverError && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <svg className="w-5 h-5 text-red-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="text-sm font-medium text-red-700">Could not create lead</p>
            <p className="text-sm text-red-600 mt-0.5">{serverError}</p>
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-6 space-y-5" noValidate>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="name"
              name="name"
              type="text"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Rahul Sharma"
              className={inputClass(errors.name)}
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="e.g. rahul@company.com"
              className={inputClass(errors.email)}
            />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
          </div>

          {/* Phone */}
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1.5">
              Phone <span className="text-slate-400 text-xs">(optional)</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={handleChange}
              placeholder="e.g. +91 98765 43210"
              className={inputClass(errors.phone)}
            />
            {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
          </div>

          {/* Company */}
          <div>
            <label htmlFor="company" className="block text-sm font-medium text-slate-700 mb-1.5">
              Company <span className="text-slate-400 text-xs">(optional)</span>
            </label>
            <input
              id="company"
              name="company"
              type="text"
              value={form.company}
              onChange={handleChange}
              placeholder="e.g. Acme Corp"
              className={inputClass(errors.company)}
            />
            {errors.company && <p className="mt-1 text-xs text-red-600">{errors.company}</p>}
          </div>
        </div>

        {/* Enquiry message */}
        <div>
          <label htmlFor="enquiry_message" className="block text-sm font-medium text-slate-700 mb-1.5">
            Enquiry Message <span className="text-red-500">*</span>
          </label>
          <textarea
            id="enquiry_message"
            name="enquiry_message"
            rows={4}
            value={form.enquiry_message}
            onChange={handleChange}
            placeholder="What does this lead want? e.g. 'We need a demo of your automation platform urgently for our sales team of 50 people...'"
            className={inputClass(errors.enquiry_message)}
          />
          {errors.enquiry_message && <p className="mt-1 text-xs text-red-600">{errors.enquiry_message}</p>}
          <p className="mt-1 text-xs text-slate-400">
            Tip: words like "urgent", "demo", "pricing" affect the AI category.
          </p>
        </div>

        {/* Source */}
        <div>
          <label htmlFor="source" className="block text-sm font-medium text-slate-700 mb-1.5">
            Lead Source
          </label>
          <select
            id="source"
            name="source"
            value={form.source}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {SOURCES.map((s) => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {submitting && (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            {submitting ? 'Creating...' : 'Create Lead'}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-5 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
