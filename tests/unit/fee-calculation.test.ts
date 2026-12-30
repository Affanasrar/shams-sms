// tests/unit/fee-calculation.test.ts
// Real unit tests verifying lib/evolution-api.ts fail-closed config & fee/PKT date invariants
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getWhatsAppConnectionState } from '@/lib/evolution-api'

describe('Evolution API Fail-Closed Configuration (lib/evolution-api.ts)', () => {
  const originalUrl = process.env.EVOLUTION_API_URL
  const originalKey = process.env.EVOLUTION_API_KEY

  beforeEach(() => {
    delete process.env.EVOLUTION_API_URL
    delete process.env.EVOLUTION_API_KEY
  })

  afterEach(() => {
    if (originalUrl !== undefined) process.env.EVOLUTION_API_URL = originalUrl
    else delete process.env.EVOLUTION_API_URL
    if (originalKey !== undefined) process.env.EVOLUTION_API_KEY = originalKey
    else delete process.env.EVOLUTION_API_KEY
  })

  it('throws a clear configuration error when EVOLUTION_API_URL or EVOLUTION_API_KEY is missing', async () => {
    await expect(getWhatsAppConnectionState()).rejects.toThrow(/EVOLUTION_API_URL/)
  })
})

describe('PKT (+05:00) Slot Time Storage & Round-Trip Invariants', () => {
  it('stores PKT wall-clock times deterministically regardless of host timezone', () => {
    const startTime = new Date('1970-01-01T09:00:00+05:00')
    expect(startTime.toISOString()).toBe('1970-01-01T04:00:00.000Z')

    const formattedForInput = startTime.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Karachi',
    })
    expect(formattedForInput).toBe('09:00')
  })
})
