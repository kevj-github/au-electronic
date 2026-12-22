'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Popover } from '@base-ui/react/popover'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconButton } from './button'

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const pad = (n: number) => String(n).padStart(2, '0')
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Parse `yyyy-MM-dd` as a *local* date (`new Date(iso)` would read it as UTC). */
function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * Touch devices and narrow screens get the OS date picker (brief: "Tablet /
 * mobile: the device's own date picker"); a fine pointer gets the calendar.
 */
const TOUCH_QUERY = '(max-width: 1024px), (hover: none)'

interface DatePickerButtonProps {
  /** Current value as `yyyy-MM-dd`, or null when unset. */
  value: string | null
  onChange: (value: string) => void
  /** Accessible name of the trigger, e.g. "Ubah tanggal pengiriman AU.2026.12.00139". */
  label: string
  disabled?: boolean
  className?: string
  children: ReactNode
}

/**
 * An icon button that opens a month calendar in a popover on desktop, or the
 * device's native date picker on touch screens. Used for the inline
 * "Tgl. Pengiriman" edit in the order list.
 */
export function DatePickerButton({
  value,
  onChange,
  label,
  disabled,
  className,
  children,
}: DatePickerButtonProps) {
  const [open, setOpen] = useState(false)
  const nativeRef = useRef<HTMLInputElement>(null)

  function handleOpenChange(next: boolean) {
    if (next && window.matchMedia(TOUCH_QUERY).matches) {
      const input = nativeRef.current
      if (input) {
        try {
          input.showPicker()
        } catch {
          input.focus()
          input.click()
        }
      }
      return
    }
    setOpen(next)
  }

  return (
    <span className="relative inline-block align-middle">
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger
          disabled={disabled}
          aria-label={label}
          aria-haspopup="dialog"
          render={<IconButton tone="primary" className={className} />}
        >
          {children}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="bottom" align="end" sideOffset={4} collisionPadding={8} className="z-50">
            <Popover.Popup
              aria-label="Pilih tanggal"
              className="w-[calc(var(--size-control-height)*7+var(--space-4)*2)] rounded-card border border-border bg-popover p-4 text-popover-foreground shadow-floating outline-none"
            >
              {open && (
                <MonthCalendar
                  value={value}
                  onSelect={(next) => {
                    onChange(next)
                    setOpen(false)
                  }}
                />
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {/* The native fallback: invisible, only ever opened via showPicker(). */}
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value ?? ''}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value)
        }}
        className="pointer-events-none absolute top-full right-0 size-px border-0 p-0 opacity-0"
      />
    </span>
  )
}

function MonthCalendar({
  value,
  onSelect,
}: {
  value: string | null
  onSelect: (value: string) => void
}) {
  const today = toIso(new Date())
  const base = value ? fromIso(value) : new Date()
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() })
  // The day that holds keyboard focus (roving tabindex).
  const [focusDay, setFocusDay] = useState(value ?? today)
  const gridRef = useRef<HTMLDivElement>(null)

  const firstDow = new Date(view.y, view.m, 1).getDay()
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate()
  const days = Array.from({ length: daysInMonth }, (_, i) => toIso(new Date(view.y, view.m, i + 1)))
  const focusable = days.includes(focusDay) ? focusDay : days[0]

  function shiftMonth(delta: number) {
    const d = new Date(view.y, view.m + delta, 1)
    setView({ y: d.getFullYear(), m: d.getMonth() })
  }

  function moveFocus(from: string, deltaDays: number) {
    const d = fromIso(from)
    d.setDate(d.getDate() + deltaDays)
    const next = toIso(d)
    setFocusDay(next)
    setView({ y: d.getFullYear(), m: d.getMonth() })
    // Focus once the (possibly new) month has rendered.
    requestAnimationFrame(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus()
    })
  }

  const keyDelta: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <IconButton aria-label="Bulan sebelumnya" onClick={() => shiftMonth(-1)}>
          <ChevronLeft />
        </IconButton>
        <span className="font-semibold" aria-live="polite">
          {MONTHS[view.m]} {view.y}
        </span>
        <IconButton aria-label="Bulan berikutnya" onClick={() => shiftMonth(1)}>
          <ChevronRight />
        </IconButton>
      </div>
      <div ref={gridRef} role="group" aria-label={`${MONTHS[view.m]} ${view.y}`} className="grid grid-cols-7 justify-items-center gap-y-1">
        {DAYS.map((d) => (
          <span key={d} className="py-1 text-caption text-muted-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: firstDow }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {days.map((iso, i) => {
          const selected = iso === value
          return (
            <button
              key={iso}
              type="button"
              data-date={iso}
              tabIndex={iso === focusable ? 0 : -1}
              aria-pressed={selected}
              aria-label={`${i + 1} ${MONTHS[view.m]} ${view.y}`}
              autoFocus={iso === focusable}
              onClick={() => onSelect(iso)}
              onKeyDown={(e) => {
                const delta = keyDelta[e.key]
                if (delta === undefined) return
                e.preventDefault()
                moveFocus(iso, delta)
              }}
              className={cn(
                'size-control-sm cursor-pointer rounded-pill text-sm transition-colors hover:bg-nav-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                iso === today && 'font-semibold text-primary-accent',
                selected && 'bg-primary text-primary-foreground hover:bg-primary-accent',
              )}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}
