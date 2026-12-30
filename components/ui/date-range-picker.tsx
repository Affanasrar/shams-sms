// components/ui/date-range-picker.tsx
'use client'

import React, { useMemo, useState } from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { format, subDays, parseISO, isValid } from 'date-fns'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Calendar as CalendarIcon } from 'lucide-react'

function safeParseDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : fallback
}

export function DateRangePicker() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const startParam = searchParams.get('start')
  const endParam = searchParams.get('end')

  const defaultRange = useMemo(() => {
    const now = new Date()
    return {
      from: safeParseDate(startParam, subDays(now, 30)),
      to: safeParseDate(endParam, now),
    }
  }, [startParam, endParam])

  const [localRange, setLocalRange] = useState<{ from: Date; to: Date } | null>(null)
  const range = localRange ?? defaultRange

  function updateUrl(from?: Date | null, to?: Date | null) {
    const params = new URLSearchParams(Array.from(searchParams.entries()))
    if (from && isValid(from)) params.set('start', format(from, 'yyyy-MM-dd'))
    else params.delete('start')

    if (to && isValid(to)) params.set('end', format(to, 'yyyy-MM-dd'))
    else params.delete('end')

    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname)
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <CalendarIcon className="mr-2 h-4 w-4" />
          {(startParam || endParam) && isValid(range.from) && isValid(range.to)
            ? `${format(range.from, 'MMM dd, yyyy')} – ${format(range.to, 'MMM dd, yyyy')}`
            : 'All dates'}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-4">
        <div className="flex flex-col space-y-2">
          <label className="flex flex-col text-sm">
            From
            <input
              type="date"
              value={isValid(range.from) ? format(range.from, 'yyyy-MM-dd') : ''}
              onChange={(e) => {
                if (!e.target.value) {
                  setLocalRange(null)
                  updateUrl(null, endParam ? range.to : null)
                  return
                }
                const d = parseISO(e.target.value)
                if (!isValid(d)) return
                const next = { from: d, to: range.to }
                setLocalRange(next)
                updateUrl(next.from, next.to)
              }}
              className="border rounded p-1"
            />
          </label>
          <label className="flex flex-col text-sm">
            To
            <input
              type="date"
              value={isValid(range.to) ? format(range.to, 'yyyy-MM-dd') : ''}
              onChange={(e) => {
                if (!e.target.value) {
                  setLocalRange(null)
                  updateUrl(startParam ? range.from : null, null)
                  return
                }
                const d = parseISO(e.target.value)
                if (!isValid(d)) return
                const next = { from: range.from, to: d }
                setLocalRange(next)
                updateUrl(next.from, next.to)
              }}
              className="border rounded p-1"
            />
          </label>
          {(startParam || endParam) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setLocalRange(null)
                updateUrl(null, null)
              }}
            >
              Clear dates
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
