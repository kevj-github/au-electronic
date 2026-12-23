'use client'

import { useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'

const subscribe = () => () => {}

// Studio: day-night-switch, default variant. Original artwork by JustCode14.
export function DayNightSwitch() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <label className={mounted ? 'day-night-switch' : 'day-night-switch invisible'}>
      <input
        className="day-night-switch__input"
        type="checkbox"
        role="switch"
        aria-label="Mode terang"
        checked={!mounted || resolvedTheme !== 'dark'}
        onChange={(event) => setTheme(event.target.checked ? 'light' : 'dark')}
      />
      <span className="day-night-switch__slider" aria-hidden="true">
        <span className="day-night-switch__star day-night-switch__star--1" />
        <span className="day-night-switch__star day-night-switch__star--2" />
        <span className="day-night-switch__star day-night-switch__star--3" />
        <svg viewBox="0 0 16 16" className="day-night-switch__cloud" focusable="false">
          <path
            transform="matrix(.77976 0 0 .78395-299.99-418.63)"
            d="m391.84 540.91c-.421-.329-.949-.524-1.523-.524-1.351 0-2.451 1.084-2.485 2.435-1.395.526-2.388 1.88-2.388 3.466 0 1.874 1.385 3.423 3.182 3.667v.034h12.73v-.006c1.775-.104 3.182-1.584 3.182-3.395 0-1.747-1.309-3.186-2.994-3.379.007-.106.011-.214.011-.322 0-2.707-2.271-4.901-5.072-4.901-2.073 0-3.856 1.202-4.643 2.925"
          />
        </svg>
      </span>
    </label>
  )
}
