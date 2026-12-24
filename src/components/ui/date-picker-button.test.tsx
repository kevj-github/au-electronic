// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DatePickerButton } from './date-picker-button'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DatePickerButton', () => {
  // The pencil once handed narrow/touch screens to `input.showPicker()`, which
  // can return without showing anything: the tap did nothing at all.
  it('opens its own calendar on a narrow or touch screen, and saves the picked day', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const onChange = vi.fn()
    render(
      <DatePickerButton value="2026-12-24" onChange={onChange} label="Ubah tanggal">
        edit
      </DatePickerButton>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Ubah tanggal' }))
    fireEvent.click(await screen.findByRole('button', { name: '28 Desember 2026' }))

    expect(onChange).toHaveBeenCalledWith('2026-12-28')
  })
})
