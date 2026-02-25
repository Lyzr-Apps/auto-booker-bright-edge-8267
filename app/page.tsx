'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import type { AIAgentResponse } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import {
  RiCalendarScheduleLine,
  RiCalendarEventLine,
  RiCalendarCheckLine,
  RiDashboardLine,
  RiChat3Line,
  RiSettings4Line,
  RiSendPlane2Fill,
  RiTimeLine,
  RiGroupLine,
  RiVideoLine,
  RiDeleteBinLine,
  RiRefreshLine,
  RiCheckLine,
  RiAlertLine,
  RiAddLine,
  RiSearchLine,
  RiCalendarTodoLine,
  RiMapPinTimeLine,
  RiGlobalLine
} from 'react-icons/ri'

// ── Constants ───────────────────────────────────────────────────────────────
const AGENT_ID = '699f28b5daac44c8cf7912a2'

// ── TypeScript Interfaces ───────────────────────────────────────────────────
interface CalendarEvent {
  title: string
  start_time: string
  end_time: string
  attendees: string[]
  status: string
  meet_link: string
}

interface AvailableSlot {
  start_time: string
  end_time: string
  duration_minutes: number
}

interface BookingDetails {
  title: string
  start_time: string
  end_time: string
  attendees: string[]
  meet_link: string
  status: string
}

interface CalendarAgentResponse {
  message: string
  action_type: 'availability_check' | 'booking_confirmation' | 'cancellation' | 'event_list' | 'calendar_list' | 'general' | 'error'
  events: CalendarEvent[]
  available_slots: AvailableSlot[]
  booking_details: BookingDetails
  requires_confirmation: boolean
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  timestamp: number
  parsed?: CalendarAgentResponse | null
}

interface SettingsState {
  workingDays: Record<string, boolean>
  startTime: string
  endTime: string
  bufferMinutes: number
  defaultDuration: number
  timezone: string
  autoMeetLink: boolean
}

type ViewType = 'dashboard' | 'chat' | 'settings'

// ── Sample Data ─────────────────────────────────────────────────────────────
function buildSampleEvents(): CalendarEvent[] {
  const now = new Date()
  const todayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return [
    {
      title: 'Team Standup',
      start_time: new Date(todayBase.getTime() + 9 * 3600000 + 1800000).toISOString(),
      end_time: new Date(todayBase.getTime() + 9 * 3600000 + 2700000).toISOString(),
      attendees: ['alice@company.com', 'bob@company.com', 'carol@company.com'],
      status: 'confirmed',
      meet_link: 'https://meet.google.com/abc-defg-hij'
    },
    {
      title: 'Product Review',
      start_time: new Date(todayBase.getTime() + 11 * 3600000).toISOString(),
      end_time: new Date(todayBase.getTime() + 12 * 3600000).toISOString(),
      attendees: ['david@company.com', 'eve@company.com'],
      status: 'confirmed',
      meet_link: 'https://meet.google.com/klm-nopq-rst'
    },
    {
      title: 'Lunch with Client',
      start_time: new Date(todayBase.getTime() + 12 * 3600000 + 1800000).toISOString(),
      end_time: new Date(todayBase.getTime() + 13 * 3600000 + 1800000).toISOString(),
      attendees: ['frank@client.com'],
      status: 'pending',
      meet_link: ''
    },
    {
      title: 'Sprint Planning',
      start_time: new Date(todayBase.getTime() + 14 * 3600000).toISOString(),
      end_time: new Date(todayBase.getTime() + 15 * 3600000).toISOString(),
      attendees: ['alice@company.com', 'bob@company.com', 'grace@company.com', 'henry@company.com'],
      status: 'confirmed',
      meet_link: 'https://meet.google.com/uvw-xyz-123'
    },
    {
      title: 'Design Sync',
      start_time: new Date(todayBase.getTime() + 86400000 * 2 + 10 * 3600000).toISOString(),
      end_time: new Date(todayBase.getTime() + 86400000 * 2 + 11 * 3600000).toISOString(),
      attendees: ['iris@company.com'],
      status: 'confirmed',
      meet_link: 'https://meet.google.com/456-789-abc'
    }
  ]
}

function buildSampleSlots(): AvailableSlot[] {
  const now = new Date()
  const todayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return [
    { start_time: new Date(todayBase.getTime() + 15 * 3600000 + 1800000).toISOString(), end_time: new Date(todayBase.getTime() + 16 * 3600000).toISOString(), duration_minutes: 30 },
    { start_time: new Date(todayBase.getTime() + 16 * 3600000).toISOString(), end_time: new Date(todayBase.getTime() + 17 * 3600000).toISOString(), duration_minutes: 60 }
  ]
}

// ── Utility Functions ───────────────────────────────────────────────────────
function formatTime(dateStr: string): string {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function getInitials(email: string): string {
  if (!email) return '?'
  const name = email.split('@')[0] ?? ''
  return name.slice(0, 2).toUpperCase()
}

function getEventHour(dateStr: string): number {
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return -1
    return d.getHours()
  } catch {
    return -1
  }
}

function isToday(dateStr: string): boolean {
  try {
    const d = new Date(dateStr)
    const now = new Date()
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  } catch {
    return false
  }
}

const AVATAR_COLORS = [
  'hsl(12, 76%, 61%)',
  'hsl(173, 58%, 39%)',
  'hsl(197, 37%, 24%)',
  'hsl(43, 74%, 66%)',
  'hsl(27, 87%, 67%)'
]

const EVENT_BORDER_COLORS = [
  'hsl(12, 76%, 61%)',
  'hsl(173, 58%, 39%)',
  'hsl(197, 37%, 24%)',
  'hsl(43, 74%, 66%)',
  'hsl(27, 87%, 67%)'
]

function getStatusBadge(status: string): { label: string; bg: string; text: string } {
  const s = (status ?? '').toLowerCase()
  if (s === 'confirmed' || s === 'accepted') {
    return { label: 'Confirmed', bg: 'rgb(209 250 229)', text: 'rgb(21 128 61)' }
  }
  if (s === 'pending' || s === 'tentative') {
    return { label: 'Pending', bg: 'rgb(254 243 199)', text: 'rgb(161 98 7)' }
  }
  if (s === 'cancelled' || s === 'declined') {
    return { label: 'Cancelled', bg: 'rgb(254 226 226)', text: 'rgb(185 28 28)' }
  }
  return { label: status || 'Unknown', bg: 'rgb(241 245 249)', text: 'rgb(71 85 105)' }
}

// ── Markdown Renderer ───────────────────────────────────────────────────────
function formatInline(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold">{part}</strong>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  )
}

function renderMarkdown(text: string): React.ReactNode {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ── Parse Agent Response ────────────────────────────────────────────────────
function parseAgentResponse(result: AIAgentResponse): CalendarAgentResponse {
  let parsed: CalendarAgentResponse | null = null

  if (result.raw_response) {
    const rawParsed = parseLLMJson(result.raw_response)
    if (rawParsed && typeof rawParsed === 'object' && !rawParsed.error) {
      parsed = rawParsed as CalendarAgentResponse
    }
  }

  if (!parsed && result.response?.result) {
    if (typeof result.response.result === 'string') {
      const resultParsed = parseLLMJson(result.response.result)
      if (resultParsed && typeof resultParsed === 'object' && !resultParsed.error) {
        parsed = resultParsed as CalendarAgentResponse
      }
    } else if (typeof result.response.result === 'object') {
      parsed = result.response.result as unknown as CalendarAgentResponse
    }
  }

  if (!parsed) {
    const fallbackMessage = result.response?.message || (result.response?.result as any)?.text || 'Agent responded but the response could not be parsed.'
    parsed = {
      message: typeof fallbackMessage === 'string' ? fallbackMessage : JSON.stringify(fallbackMessage),
      action_type: 'general',
      events: [],
      available_slots: [],
      booking_details: { title: '', start_time: '', end_time: '', attendees: [], meet_link: '', status: '' },
      requires_confirmation: false
    }
  }

  return parsed
}

// ── Default Settings ────────────────────────────────────────────────────────
function getDefaultSettings(): SettingsState {
  return {
    workingDays: { Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: false, Sun: false },
    startTime: '09:00',
    endTime: '17:00',
    bufferMinutes: 15,
    defaultDuration: 30,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    autoMeetLink: true
  }
}

function loadSettings(): SettingsState {
  try {
    const stored = localStorage.getItem('calendarpal_settings')
    if (stored) {
      const p = JSON.parse(stored)
      return { ...getDefaultSettings(), ...p }
    }
  } catch { /* ignore */ }
  return getDefaultSettings()
}

function saveSettings(settings: SettingsState) {
  try {
    localStorage.setItem('calendarpal_settings', JSON.stringify(settings))
  } catch { /* ignore */ }
}

// ── ErrorBoundary ───────────────────────────────────────────────────────────
class InlineErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ── Skeleton Loader ─────────────────────────────────────────────────────────
function SkeletonBlock({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-muted rounded-xl ${className ?? ''}`} />
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 p-6">
      <div className="lg:col-span-3 space-y-4">
        <SkeletonBlock className="h-8 w-48" />
        <SkeletonBlock className="h-16 w-full" />
        <SkeletonBlock className="h-16 w-full" />
        <SkeletonBlock className="h-16 w-full" />
        <SkeletonBlock className="h-16 w-full" />
      </div>
      <div className="lg:col-span-2 space-y-4">
        <SkeletonBlock className="h-8 w-40" />
        <SkeletonBlock className="h-24 w-full" />
        <SkeletonBlock className="h-24 w-full" />
        <SkeletonBlock className="h-24 w-full" />
      </div>
    </div>
  )
}

// ── Event Card ──────────────────────────────────────────────────────────────
function EventCard({ event, index, compact }: { event: CalendarEvent; index: number; compact?: boolean }) {
  const badge = getStatusBadge(event.status)
  const colorIdx = index % EVENT_BORDER_COLORS.length
  const attendees = Array.isArray(event.attendees) ? event.attendees : []

  return (
    <div
      className="bg-card rounded-xl border border-border p-4 shadow-sm hover:shadow-md transition-all duration-200"
      style={{ borderLeftWidth: 4, borderLeftColor: EVENT_BORDER_COLORS[colorIdx] }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="font-semibold text-sm text-foreground truncate">{event.title || 'Untitled Event'}</h4>
          <div className="flex items-center gap-1.5 mt-1 text-muted-foreground">
            <RiTimeLine className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-xs">{formatTime(event.start_time)} - {formatTime(event.end_time)}</span>
          </div>
          {!compact && (
            <div className="flex items-center gap-1.5 mt-1 text-muted-foreground">
              <RiCalendarEventLine className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="text-xs">{formatDate(event.start_time)}</span>
            </div>
          )}
        </div>
        <span
          className="text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
          style={{ backgroundColor: badge.bg, color: badge.text }}
        >
          {badge.label}
        </span>
      </div>

      {attendees.length > 0 && (
        <div className="flex items-center gap-1 mt-3">
          <div className="flex -space-x-1.5">
            {attendees.slice(0, 4).map((a, ai) => (
              <div
                key={ai}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white border-2 border-card"
                style={{ backgroundColor: AVATAR_COLORS[ai % AVATAR_COLORS.length] }}
                title={a}
              >
                {getInitials(a)}
              </div>
            ))}
          </div>
          {attendees.length > 4 && (
            <span className="text-[10px] text-muted-foreground ml-1">+{attendees.length - 4}</span>
          )}
          <span className="text-[10px] text-muted-foreground ml-auto flex items-center gap-0.5">
            <RiGroupLine className="w-3 h-3" />
            {attendees.length}
          </span>
        </div>
      )}

      {event.meet_link && (
        <a
          href={event.meet_link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 mt-2 text-xs hover:underline"
          style={{ color: 'hsl(173, 58%, 39%)' }}
        >
          <RiVideoLine className="w-3.5 h-3.5" />
          <span>Join Meet</span>
        </a>
      )}
    </div>
  )
}

// ── Booking Confirmation Card ───────────────────────────────────────────────
function BookingCard({ details }: { details: BookingDetails }) {
  if (!details?.title) return null
  const badge = getStatusBadge(details.status)
  const attendees = Array.isArray(details.attendees) ? details.attendees : []

  return (
    <div className="mt-3 rounded-xl p-4" style={{ backgroundColor: 'rgb(236 253 245)', border: '1px solid rgb(167 243 208)' }}>
      <div className="flex items-center gap-2 mb-2">
        <RiCalendarCheckLine className="w-5 h-5" style={{ color: 'rgb(5 150 105)' }} />
        <span className="font-semibold text-sm" style={{ color: 'rgb(6 95 70)' }}>Booking Confirmed</span>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full ml-auto" style={{ backgroundColor: badge.bg, color: badge.text }}>{badge.label}</span>
      </div>
      <h4 className="font-semibold text-foreground">{details.title}</h4>
      <div className="flex items-center gap-1.5 mt-1 text-muted-foreground text-xs">
        <RiTimeLine className="w-3.5 h-3.5" />
        <span>{formatDateTime(details.start_time)} - {formatTime(details.end_time)}</span>
      </div>
      {attendees.length > 0 && (
        <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
          <RiGroupLine className="w-3.5 h-3.5" />
          <span>{attendees.join(', ')}</span>
        </div>
      )}
      {details.meet_link && (
        <a
          href={details.meet_link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 mt-2 text-xs hover:underline"
          style={{ color: 'hsl(173, 58%, 39%)' }}
        >
          <RiVideoLine className="w-3.5 h-3.5" />
          <span>Join Meet</span>
        </a>
      )}
    </div>
  )
}

// ── Slot Chip ───────────────────────────────────────────────────────────────
function SlotChip({ slot, onClick }: { slot: AvailableSlot; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-2 px-3 py-2 bg-secondary hover:bg-accent border border-border rounded-xl text-sm font-medium text-foreground transition-all duration-200 hover:shadow-sm"
    >
      <RiTimeLine className="w-3.5 h-3.5 text-muted-foreground" />
      <span>{formatTime(slot.start_time)} - {formatTime(slot.end_time)}</span>
      <span className="text-[10px] text-muted-foreground">({slot.duration_minutes ?? '?'}m)</span>
    </button>
  )
}

// ── Cancellation Card ───────────────────────────────────────────────────────
function CancellationCard({ details }: { details: BookingDetails }) {
  return (
    <div className="mt-3 rounded-xl p-4" style={{ backgroundColor: 'rgb(254 242 242)', border: '1px solid rgb(254 202 202)' }}>
      <div className="flex items-center gap-2 mb-2">
        <RiDeleteBinLine className="w-5 h-5" style={{ color: 'rgb(220 38 38)' }} />
        <span className="font-semibold text-sm" style={{ color: 'rgb(153 27 27)' }}>Event Cancelled</span>
      </div>
      {details?.title && <p className="text-sm text-foreground font-medium">{details.title}</p>}
      {details?.start_time && (
        <p className="text-xs text-muted-foreground mt-1">{formatDateTime(details.start_time)}</p>
      )}
    </div>
  )
}

// ── Dashboard Screen ────────────────────────────────────────────────────────
function DashboardView({
  events,
  loading,
  error,
  onRefresh,
  onQuickBook,
  showSample
}: {
  events: CalendarEvent[]
  loading: boolean
  error: string | null
  onRefresh: () => void
  onQuickBook: () => void
  showSample: boolean
}) {
  const [sampleEvents, setSampleEvents] = useState<CalendarEvent[]>([])
  useEffect(() => {
    setSampleEvents(buildSampleEvents())
  }, [])

  const displayEvents = showSample ? sampleEvents : events
  const todayEvents = displayEvents.filter(e => isToday(e.start_time))
  const upcomingEvents = displayEvents.filter(e => !isToday(e.start_time))
  const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17]

  const [todayStr, setTodayStr] = useState('')
  useEffect(() => {
    setTodayStr(new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))
  }, [])

  if (loading) return <DashboardSkeleton />

  return (
    <div className="p-6 space-y-6 overflow-y-auto h-full">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground" style={{ letterSpacing: '-0.01em' }}>Dashboard</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{todayStr}</p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-secondary transition-colors disabled:opacity-50"
        >
          <RiRefreshLine className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && !showSample && (
        <div className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: 'rgb(254 242 242)', border: '1px solid rgb(254 202 202)', color: 'rgb(185 28 28)' }}>
          <RiAlertLine className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={onRefresh} className="text-xs font-medium underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3">
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <RiCalendarTodoLine className="w-4 h-4 text-muted-foreground" />
                Today&apos;s Schedule
              </h3>
            </div>
            <div className="p-4">
              {todayEvents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-3">
                    <RiCalendarCheckLine className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-foreground">No meetings today</p>
                  <p className="text-xs text-muted-foreground mt-1">Enjoy your free time!</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {hours.map(hour => {
                    const hourEvents = todayEvents.filter(e => getEventHour(e.start_time) === hour)
                    const label = hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`
                    return (
                      <div key={hour} className="flex gap-3 min-h-[44px]">
                        <div className="w-14 text-[11px] text-muted-foreground pt-1 text-right flex-shrink-0 font-medium">{label}</div>
                        <div className="flex-1 border-l-2 border-border pl-3 py-1">
                          {hourEvents.length > 0 ? (
                            <div className="space-y-2">
                              {hourEvents.map((ev, ei) => (
                                <EventCard key={ei} event={ev} index={ei + hour} compact />
                              ))}
                            </div>
                          ) : (
                            <div className="h-6" />
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <RiCalendarEventLine className="w-4 h-4 text-muted-foreground" />
                Upcoming (Next 7 Days)
              </h3>
            </div>
            <div className="p-4">
              {upcomingEvents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center mb-3">
                    <RiCalendarScheduleLine className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">No upcoming bookings</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingEvents.map((ev, i) => (
                    <EventCard key={i} event={ev} index={i} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={onQuickBook}
        className="fixed bottom-6 right-6 md:bottom-8 md:right-8 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl flex items-center justify-center transition-all duration-200 hover:scale-105 z-30"
        title="Book a Meeting"
      >
        <RiAddLine className="w-6 h-6" />
      </button>
    </div>
  )
}

// ── Chat Screen ─────────────────────────────────────────────────────────────
function ChatView({
  messages,
  loading,
  onSend,
  onSlotSelect,
  showSample
}: {
  messages: ChatMessage[]
  loading: boolean
  onSend: (msg: string) => void
  onSlotSelect: (slot: AvailableSlot) => void
  showSample: boolean
}) {
  const [input, setInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const [sampleEvents, setSampleEvents] = useState<CalendarEvent[]>([])
  const [sampleSlots, setSampleSlots] = useState<AvailableSlot[]>([])
  useEffect(() => {
    setSampleEvents(buildSampleEvents())
    setSampleSlots(buildSampleSlots())
  }, [])

  const sampleMessages: ChatMessage[] = [
    {
      id: 's1',
      role: 'user',
      text: 'Show my events for today',
      timestamp: Date.now() - 120000,
      parsed: null
    },
    {
      id: 's2',
      role: 'agent',
      text: 'Here are your events for today. You have 4 meetings scheduled.',
      timestamp: Date.now() - 115000,
      parsed: {
        message: 'Here are your events for today. You have 4 meetings scheduled.',
        action_type: 'event_list',
        events: sampleEvents.filter(e => isToday(e.start_time)),
        available_slots: [],
        booking_details: { title: '', start_time: '', end_time: '', attendees: [], meet_link: '', status: '' },
        requires_confirmation: false
      }
    },
    {
      id: 's3',
      role: 'user',
      text: 'Check my availability this afternoon',
      timestamp: Date.now() - 60000,
      parsed: null
    },
    {
      id: 's4',
      role: 'agent',
      text: 'I found 2 available slots this afternoon. Click on one to book it.',
      timestamp: Date.now() - 55000,
      parsed: {
        message: 'I found 2 available slots this afternoon. Click on one to book it.',
        action_type: 'availability_check',
        events: [],
        available_slots: sampleSlots,
        booking_details: { title: '', start_time: '', end_time: '', attendees: [], meet_link: '', status: '' },
        requires_confirmation: false
      }
    }
  ]

  const displayMessages = showSample ? sampleMessages : messages

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages.length, loading])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || loading) return
    onSend(trimmed)
    setInput('')
  }

  const quickActions = [
    { label: 'Check availability', prompt: 'Check my availability for tomorrow afternoon', icon: <RiSearchLine className="w-3 h-3" /> },
    { label: 'Book meeting', prompt: 'Book a 30-minute meeting ', icon: <RiAddLine className="w-3 h-3" /> },
    { label: 'Show my events', prompt: 'List my events for today', icon: <RiCalendarEventLine className="w-3 h-3" /> },
    { label: 'Cancel meeting', prompt: 'Cancel my meeting ', icon: <RiDeleteBinLine className="w-3 h-3" /> }
  ]

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-border" style={{ backgroundColor: 'hsla(0, 0%, 98%, 0.8)', backdropFilter: 'blur(16px)' }}>
        <h2 className="font-semibold text-foreground text-base" style={{ letterSpacing: '-0.01em' }}>Chat with CalendarPal</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Your AI scheduling assistant</p>
      </div>

      <div className="px-6 py-3 border-b border-border overflow-x-auto" style={{ backgroundColor: 'hsla(0, 0%, 98%, 0.5)' }}>
        <div className="flex gap-2 min-w-max">
          {quickActions.map((qa, i) => (
            <button
              key={i}
              onClick={() => setInput(qa.prompt)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full border border-border bg-secondary hover:bg-accent text-foreground transition-colors whitespace-nowrap"
            >
              {qa.icon}
              {qa.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {displayMessages.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
              <RiChat3Line className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">Start a conversation</h3>
            <p className="text-sm text-muted-foreground max-w-xs">
              Ask me to check your availability, book meetings, show your schedule, or cancel events.
            </p>
          </div>
        )}

        {displayMessages.map(msg => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] md:max-w-[70%] rounded-xl px-4 py-3 shadow-sm ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground'}`}
            >
              {msg.role === 'agent' && msg.parsed?.message ? (
                renderMarkdown(msg.parsed.message)
              ) : (
                <p className="text-sm leading-relaxed">{msg.text}</p>
              )}

              {msg.role === 'agent' && msg.parsed?.action_type === 'event_list' && Array.isArray(msg.parsed?.events) && msg.parsed.events.length > 0 && (
                <div className="mt-3 space-y-2">
                  {msg.parsed.events.map((ev, i) => (
                    <EventCard key={i} event={ev} index={i} />
                  ))}
                </div>
              )}

              {msg.role === 'agent' && msg.parsed?.action_type === 'availability_check' && Array.isArray(msg.parsed?.available_slots) && msg.parsed.available_slots.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {msg.parsed.available_slots.map((slot, i) => (
                    <SlotChip key={i} slot={slot} onClick={() => onSlotSelect(slot)} />
                  ))}
                </div>
              )}

              {msg.role === 'agent' && msg.parsed?.action_type === 'booking_confirmation' && msg.parsed?.booking_details?.title && (
                <BookingCard details={msg.parsed.booking_details} />
              )}

              {msg.role === 'agent' && msg.parsed?.action_type === 'cancellation' && (
                <CancellationCard details={msg.parsed?.booking_details ?? { title: '', start_time: '', end_time: '', attendees: [], meet_link: '', status: 'cancelled' }} />
              )}

              <div className={`text-[10px] mt-2 ${msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-secondary rounded-xl px-5 py-3 shadow-sm">
              <div className="flex gap-1.5">
                <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="px-6 py-4 border-t border-border" style={{ backgroundColor: 'hsla(0, 0%, 98%, 0.8)', backdropFilter: 'blur(16px)' }}>
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a scheduling request..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-sm bg-secondary border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 disabled:opacity-50 transition-all"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-primary text-primary-foreground rounded-xl hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center gap-1.5 text-sm font-medium"
          >
            <RiSendPlane2Fill className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  )
}

// ── Settings Screen ─────────────────────────────────────────────────────────
function SettingsView({
  settings,
  onUpdate,
  showSample
}: {
  settings: SettingsState
  onUpdate: (s: SettingsState) => void
  showSample: boolean
}) {
  const displaySettings = showSample ? {
    ...getDefaultSettings(),
    autoMeetLink: true
  } : settings

  const [saved, setSaved] = useState(false)
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const durations = [15, 30, 45, 60]
  const buffers = [0, 5, 10, 15, 30]
  const timezones = [
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin',
    'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai',
    'Australia/Sydney', 'Pacific/Auckland'
  ]

  const handleSave = () => {
    saveSettings(displaySettings)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="p-6 overflow-y-auto h-full">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground" style={{ letterSpacing: '-0.01em' }}>Settings</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Configure your booking preferences</p>
        </div>

        {saved && (
          <div className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: 'rgb(236 253 245)', border: '1px solid rgb(167 243 208)', color: 'rgb(21 128 61)' }}>
            <RiCheckLine className="w-4 h-4" />
            <span>Settings saved successfully</span>
          </div>
        )}

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2 mb-4">
            <RiTimeLine className="w-4 h-4 text-muted-foreground" />
            Working Hours
          </h3>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground mb-2 font-medium">Working Days</p>
              <div className="flex flex-wrap gap-2">
                {dayNames.map(day => {
                  const isActive = displaySettings.workingDays[day] ?? false
                  return (
                    <button
                      key={day}
                      onClick={() => {
                        const updated = { ...displaySettings, workingDays: { ...displaySettings.workingDays, [day]: !isActive } }
                        onUpdate(updated)
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${isActive ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary text-muted-foreground border-border hover:bg-accent'}`}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1 block">Start Time</label>
                <input
                  type="time"
                  value={displaySettings.startTime}
                  onChange={(e) => onUpdate({ ...displaySettings, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-secondary border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1 block">End Time</label>
                <input
                  type="time"
                  value={displaySettings.endTime}
                  onChange={(e) => onUpdate({ ...displaySettings, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-secondary border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2 mb-4">
            <RiMapPinTimeLine className="w-4 h-4 text-muted-foreground" />
            Buffer Time
          </h3>
          <select
            value={displaySettings.bufferMinutes}
            onChange={(e) => onUpdate({ ...displaySettings, bufferMinutes: Number(e.target.value) })}
            className="w-full px-3 py-2 text-sm bg-secondary border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
          >
            {buffers.map(b => (
              <option key={b} value={b}>{b === 0 ? 'No buffer' : `${b} minutes`}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground mt-2">Time gap between consecutive meetings</p>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2 mb-4">
            <RiCalendarScheduleLine className="w-4 h-4 text-muted-foreground" />
            Default Meeting Duration
          </h3>
          <div className="flex flex-wrap gap-2">
            {durations.map(d => (
              <button
                key={d}
                onClick={() => onUpdate({ ...displaySettings, defaultDuration: d })}
                className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${displaySettings.defaultDuration === d ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary text-muted-foreground border-border hover:bg-accent'}`}
              >
                {d} min
              </button>
            ))}
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2 mb-4">
            <RiGlobalLine className="w-4 h-4 text-muted-foreground" />
            Timezone
          </h3>
          <select
            value={displaySettings.timezone}
            onChange={(e) => onUpdate({ ...displaySettings, timezone: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-secondary border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
          >
            {timezones.map(tz => (
              <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground mt-2">Auto-detected from your browser</p>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <RiVideoLine className="w-4 h-4 text-muted-foreground" />
                Google Meet
              </h3>
              <p className="text-xs text-muted-foreground mt-1">Auto-generate Meet links for new events</p>
            </div>
            <button
              onClick={() => onUpdate({ ...displaySettings, autoMeetLink: !displaySettings.autoMeetLink })}
              className="relative w-11 h-6 rounded-full transition-colors duration-200"
              style={{ backgroundColor: displaySettings.autoMeetLink ? 'hsl(222, 47%, 11%)' : 'hsl(210, 40%, 94%)' }}
            >
              <span
                className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200"
                style={{ transform: displaySettings.autoMeetLink ? 'translateX(22px)' : 'translateX(2px)' }}
              />
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-5">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2 mb-3">
            <RiCalendarCheckLine className="w-4 h-4 text-muted-foreground" />
            Connected Calendar
          </h3>
          <div className="flex items-center gap-3 p-3 bg-secondary rounded-xl">
            <div className="w-8 h-8 rounded-lg bg-white border border-border flex items-center justify-center">
              <RiCalendarEventLine className="w-5 h-5 text-foreground" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">Google Calendar</p>
              <p className="text-xs text-muted-foreground">Primary calendar</p>
            </div>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium"
              style={{ backgroundColor: 'rgb(209 250 229)', color: 'rgb(21 128 61)', border: '1px solid rgb(167 243 208)' }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'rgb(34 197 94)' }} />
              Connected
            </span>
          </div>
        </div>

        <button
          onClick={handleSave}
          className="w-full py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
        >
          Save Settings
        </button>
      </div>
    </div>
  )
}

// ── Agent Info Panel ────────────────────────────────────────────────────────
function AgentInfo({ isProcessing }: { isProcessing: boolean }) {
  return (
    <div className="px-4 py-3 border-t border-border">
      <div className="flex items-center gap-2.5">
        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isProcessing ? 'animate-pulse' : ''}`} style={{ backgroundColor: isProcessing ? 'rgb(251 191 36)' : 'rgb(34 197 94)' }} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-foreground truncate">Calendar Scheduling Agent</p>
          <p className="text-[10px] text-muted-foreground truncate">
            {isProcessing ? 'Processing...' : 'Ready'}
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ───────────────────────────────────────────────────────────────
export default function Page() {
  const [activeView, setActiveView] = useState<ViewType>('dashboard')
  const [showSample, setShowSample] = useState(false)
  const [sessionId, setSessionId] = useState('')

  useEffect(() => {
    setSessionId(`session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`)
  }, [])

  // Dashboard state
  const [dashboardEvents, setDashboardEvents] = useState<CalendarEvent[]>([])
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [dashboardError, setDashboardError] = useState<string | null>(null)
  const [dashboardLoaded, setDashboardLoaded] = useState(false)

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)

  // Settings state
  const [settings, setSettings] = useState<SettingsState>(getDefaultSettings)

  useEffect(() => {
    setSettings(loadSettings())
  }, [])

  // Dashboard fetch
  const fetchDashboardEvents = useCallback(async () => {
    if (!sessionId) return
    setDashboardLoading(true)
    setDashboardError(null)

    try {
      const result = await callAIAgent(
        'List all my calendar events for today and the next 7 days. Include all details like title, time, attendees, and meet links.',
        AGENT_ID,
        { session_id: sessionId }
      )

      if (result.success && result.response) {
        const parsed = parseAgentResponse(result)
        const events = Array.isArray(parsed.events) ? parsed.events : []
        setDashboardEvents(events)
        setDashboardLoaded(true)
      } else {
        setDashboardError(result.error ?? 'Failed to load events')
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Failed to load events')
    } finally {
      setDashboardLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    if (activeView === 'dashboard' && !dashboardLoaded && !showSample && sessionId) {
      fetchDashboardEvents()
    }
  }, [activeView, dashboardLoaded, showSample, fetchDashboardEvents, sessionId])

  // Chat send
  const sendMessage = useCallback(async (text: string) => {
    if (!sessionId) return
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      text,
      timestamp: Date.now(),
      parsed: null
    }
    setMessages(prev => [...prev, userMsg])
    setChatLoading(true)

    const settingsContext = `My preferences: working hours ${settings.startTime}-${settings.endTime}, ${settings.defaultDuration}min default meetings, ${settings.bufferMinutes}min buffer, timezone ${settings.timezone}.`
    const fullMessage = `${settingsContext}\n\n${text}`

    try {
      const result = await callAIAgent(fullMessage, AGENT_ID, { session_id: sessionId })

      if (result.success && result.response) {
        const parsed = parseAgentResponse(result)

        const agentMsg: ChatMessage = {
          id: `msg_${Date.now()}_a`,
          role: 'agent',
          text: parsed.message ?? 'Done.',
          timestamp: Date.now(),
          parsed
        }
        setMessages(prev => [...prev, agentMsg])

        if (Array.isArray(parsed.events) && parsed.events.length > 0) {
          setDashboardEvents(prev => {
            const merged = [...prev]
            for (const ev of parsed.events) {
              if (!merged.some(e => e.title === ev.title && e.start_time === ev.start_time)) {
                merged.push(ev)
              }
            }
            return merged
          })
        }
      } else {
        const agentMsg: ChatMessage = {
          id: `msg_${Date.now()}_a`,
          role: 'agent',
          text: result.error ?? 'Something went wrong. Please try again.',
          timestamp: Date.now(),
          parsed: {
            message: result.error ?? 'Something went wrong. Please try again.',
            action_type: 'error',
            events: [],
            available_slots: [],
            booking_details: { title: '', start_time: '', end_time: '', attendees: [], meet_link: '', status: '' },
            requires_confirmation: false
          }
        }
        setMessages(prev => [...prev, agentMsg])
      }
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `msg_${Date.now()}_a`,
        role: 'agent',
        text: err instanceof Error ? err.message : 'Network error. Please try again.',
        timestamp: Date.now(),
        parsed: null
      }
      setMessages(prev => [...prev, errMsg])
    } finally {
      setChatLoading(false)
    }
  }, [sessionId, settings])

  const handleSlotSelect = useCallback((slot: AvailableSlot) => {
    const timeStr = formatTime(slot.start_time)
    const dateStr = formatDate(slot.start_time)
    sendMessage(`Book the slot at ${timeStr} on ${dateStr} for ${slot.duration_minutes ?? 30} minutes`)
  }, [sendMessage])

  const isProcessing = chatLoading || dashboardLoading

  const navItems: { view: ViewType; label: string; icon: React.ReactNode }[] = [
    { view: 'dashboard', label: 'Dashboard', icon: <RiDashboardLine className="w-5 h-5" /> },
    { view: 'chat', label: 'Chat', icon: <RiChat3Line className="w-5 h-5" /> },
    { view: 'settings', label: 'Settings', icon: <RiSettings4Line className="w-5 h-5" /> }
  ]

  return (
    <InlineErrorBoundary>
      <div className="min-h-screen text-foreground font-sans" style={{ background: 'linear-gradient(135deg, hsl(210, 20%, 97%) 0%, hsl(220, 25%, 95%) 35%, hsl(200, 20%, 96%) 70%, hsl(230, 15%, 97%) 100%)', letterSpacing: '-0.01em', lineHeight: '1.55' }}>
        <div className="flex h-screen overflow-hidden">

          {/* Desktop Sidebar */}
          <aside className="hidden md:flex flex-col w-60 flex-shrink-0 border-r border-border" style={{ backgroundColor: 'hsla(210, 40%, 97%, 0.75)', backdropFilter: 'blur(16px)' }}>
            <div className="px-5 py-5 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-sm">
                  <RiCalendarScheduleLine className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h1 className="text-base font-semibold text-foreground" style={{ letterSpacing: '-0.01em' }}>CalendarPal</h1>
                  <p className="text-[10px] text-muted-foreground font-medium">Smart Scheduling</p>
                </div>
              </div>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map(item => (
                <button
                  key={item.view}
                  onClick={() => setActiveView(item.view)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${activeView === item.view ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="px-4 py-3 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-medium">Sample Data</span>
                <button
                  onClick={() => setShowSample(prev => !prev)}
                  className="relative w-9 h-5 rounded-full transition-colors duration-200"
                  style={{ backgroundColor: showSample ? 'hsl(222, 47%, 11%)' : 'hsl(210, 40%, 94%)' }}
                >
                  <span
                    className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200"
                    style={{ transform: showSample ? 'translateX(18px)' : 'translateX(2px)' }}
                  />
                </button>
              </div>
            </div>

            <AgentInfo isProcessing={isProcessing} />

            <div className="px-4 py-3 border-t border-border">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: 'rgb(34 197 94)' }} />
                <span className="text-[11px] text-muted-foreground">Google Calendar connected</span>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 flex flex-col overflow-hidden pb-14 md:pb-0">
            {/* Mobile Header */}
            <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-border" style={{ backgroundColor: 'hsla(0, 0%, 98%, 0.8)', backdropFilter: 'blur(16px)' }}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center">
                  <RiCalendarScheduleLine className="w-4 h-4 text-primary-foreground" />
                </div>
                <span className="text-sm font-semibold text-foreground">CalendarPal</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground">Sample</span>
                  <button
                    onClick={() => setShowSample(prev => !prev)}
                    className="relative rounded-full transition-colors duration-200"
                    style={{ width: 32, height: 18, backgroundColor: showSample ? 'hsl(222, 47%, 11%)' : 'hsl(210, 40%, 94%)' }}
                  >
                    <span
                      className="absolute rounded-full bg-white shadow transition-transform duration-200"
                      style={{ width: 14, height: 14, top: 2, transform: showSample ? 'translateX(16px)' : 'translateX(2px)' }}
                    />
                  </button>
                </div>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'rgb(34 197 94)' }} />
              </div>
            </div>

            {activeView === 'dashboard' && (
              <DashboardView
                events={dashboardEvents}
                loading={dashboardLoading}
                error={dashboardError}
                onRefresh={() => {
                  setDashboardLoaded(false)
                  fetchDashboardEvents()
                }}
                onQuickBook={() => setActiveView('chat')}
                showSample={showSample}
              />
            )}
            {activeView === 'chat' && (
              <ChatView
                messages={messages}
                loading={chatLoading}
                onSend={sendMessage}
                onSlotSelect={handleSlotSelect}
                showSample={showSample}
              />
            )}
            {activeView === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdate={setSettings}
                showSample={showSample}
              />
            )}
          </main>

          {/* Mobile Bottom Tab Bar */}
          <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t border-border flex items-center justify-around py-2 z-40" style={{ backgroundColor: 'hsla(0, 0%, 98%, 0.9)', backdropFilter: 'blur(16px)' }}>
            {navItems.map(item => (
              <button
                key={item.view}
                onClick={() => setActiveView(item.view)}
                className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${activeView === item.view ? 'text-primary' : 'text-muted-foreground'}`}
              >
                {item.icon}
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </InlineErrorBoundary>
  )
}
