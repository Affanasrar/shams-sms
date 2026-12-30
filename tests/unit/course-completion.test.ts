// tests/unit/course-completion.test.ts
// Real unit tests importing production seat-engine & phone/decimal helpers
import { describe, it, expect } from 'vitest'
import {
  isOccupyingSeat,
  getSlotSeatSummary,
  getEarliestGraduationDate,
  formatSlotTime,
} from '@/lib/seat-engine'
import { normalizePhoneNumber } from '@/lib/textbee'
import { normalizeWhatsAppNumber } from '@/lib/evolution-api'
import { serializeDecimals } from '@/lib/serialize-decimals'

describe('Production Seat Engine (lib/seat-engine.ts)', () => {
  it('treats ACTIVE and PENDING_COMPLETION as occupying seats, and COMPLETED/DROPPED as vacated', () => {
    expect(isOccupyingSeat('ACTIVE')).toBe(true)
    expect(isOccupyingSeat('PENDING_COMPLETION')).toBe(true)
    expect(isOccupyingSeat('COMPLETED')).toBe(false)
    expect(isOccupyingSeat('DROPPED')).toBe(false)
  })

  it('computes accurate occupancy, availability, and status transitions', () => {
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    const enrollments = [
      { status: 'ACTIVE', endDate: futureDate },
      { status: 'PENDING_COMPLETION', endDate: futureDate },
      { status: 'COMPLETED', endDate: futureDate },
      { status: 'DROPPED', endDate: futureDate },
    ]

    const summary = getSlotSeatSummary(3, enrollments, {
      id: 'slot-1',
      roomName: 'Lab 1',
      days: 'Mon,Wed,Fri',
    })

    expect(summary.totalEnrolled).toBe(2)
    expect(summary.availableSeats).toBe(1)
    expect(summary.status).toBe('ALMOST_FULL')
    expect(summary.nextVacancyDate).not.toBeNull()

    const fullSummary = getSlotSeatSummary(2, enrollments)
    expect(fullSummary.availableSeats).toBe(0)
    expect(fullSummary.status).toBe('FULL')
  })

  it('returns earliest future graduation date ignoring past or vacated enrollments', () => {
    const past = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    const later = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000)

    const earliest = getEarliestGraduationDate([
      { status: 'ACTIVE', endDate: past },
      { status: 'COMPLETED', endDate: soon },
      { status: 'ACTIVE', endDate: later },
      { status: 'PENDING_COMPLETION', endDate: soon },
    ])

    expect(earliest?.getTime()).toBe(soon.getTime())
  })

  it('formats UTC-stored PKT slot timestamps consistently in Asia/Karachi', () => {
    // 09:00 AM PKT (+05:00) stored in UTC is 04:00:00Z
    expect(formatSlotTime('1970-01-01T04:00:00.000Z')).toBe('9:00 AM')
  })
})

describe('Production Phone Normalization & Serialization Helpers', () => {
  it('normalizes Pakistani mobile numbers in lib/textbee.ts including 12-digit 92 format', () => {
    expect(normalizePhoneNumber('03001234567')).toBe('+923001234567')
    expect(normalizePhoneNumber('0300-1234567')).toBe('+923001234567')
    expect(normalizePhoneNumber('3001234567')).toBe('+923001234567')
    expect(normalizePhoneNumber('923001234567')).toBe('+923001234567')
    expect(normalizePhoneNumber('+923001234567')).toBe('+923001234567')
    expect(normalizePhoneNumber('00923001234567')).toBe('+923001234567')
  })

  it('normalizes WhatsApp numbers without leading + in lib/evolution-api.ts', () => {
    expect(normalizeWhatsAppNumber('0300-1234567')).toBe('923001234567')
    expect(normalizeWhatsAppNumber('+923001234567')).toBe('923001234567')
    expect(normalizeWhatsAppNumber('00923001234567')).toBe('923001234567')
  })

  it('recursively serializes Date and Decimal-like objects in lib/serialize-decimals.ts', () => {
    const sampleDate = new Date('2026-01-15T00:00:00.000Z')
    const serialized = serializeDecimals({
      dueDate: sampleDate,
      nested: [{ amount: { d: [5000], e: 3, valueOf: () => 5000 } }],
    })
    expect(serialized.dueDate).toBe('2026-01-15T00:00:00.000Z')
    expect(serialized.nested[0].amount).toBe(5000)
  })
})
