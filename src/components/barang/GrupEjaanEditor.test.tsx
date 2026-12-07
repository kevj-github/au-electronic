import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GrupEjaanEditor } from './GrupEjaanEditor'

const { rename, remove, replace } = vi.hoisted(() => ({
  rename: vi.fn(),
  remove: vi.fn(),
  replace: vi.fn(),
}))

vi.mock('@/app/(app)/dashboard/barang/actions', () => ({
  ubahNamaBarang: rename,
  keluarkanEjaan: remove,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))

const ejaan = [
  { kunci: 'kabel usb', contoh_nama: 'Kabel USB', terjual: 8 },
  { kunci: 'usb-kabel', contoh_nama: 'USB-Kabel', terjual: 3 },
]

beforeEach(() => {
  rename.mockReset().mockResolvedValue({})
  remove.mockReset().mockResolvedValue({})
  replace.mockReset()
})

describe('GrupEjaanEditor', () => {
  it('lists spellings and removes a spelling only after confirmation', async () => {
    const user = userEvent.setup()
    render(<GrupEjaanEditor barangId="group" initialValue="Kabel" ejaan={ejaan} />)

    expect(screen.getByText('Kabel USB')).toBeInTheDocument()
    const row = screen.getByRole('listitem', { name: 'USB-Kabel' })
    expect(within(row).getByText('3 terjual')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Keluarkan' }))
    expect(remove).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keluarkan' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('usb-kabel'))
    expect(replace).toHaveBeenCalledWith('/dashboard/barang/detail?kunci=kabel%20usb')
  })

  it('saves on blur only when changed and accepts a fresh name from the server', async () => {
    const { rerender } = render(<GrupEjaanEditor barangId="group" initialValue="Kabel" ejaan={ejaan} />)
    const input = screen.getByRole('textbox', { name: 'Nama barang' })

    fireEvent.blur(input)
    expect(rename).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '  Kabel Data  ' } })
    expect(rename).not.toHaveBeenCalled()
    fireEvent.blur(input)
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(rename).toHaveBeenCalledExactlyOnceWith('group', 'Kabel Data')

    rerender(<GrupEjaanEditor barangId="group" initialValue="Kabel Pengisi Daya" ejaan={ejaan} />)
    expect(input).toHaveValue('Kabel Pengisi Daya')
    fireEvent.blur(input)
    expect(rename).toHaveBeenCalledTimes(1)
  })

  it('shows spellings without edit controls for an ungrouped item', () => {
    render(<GrupEjaanEditor initialValue="Kabel USB" ejaan={ejaan.slice(0, 1)} />)
    expect(screen.getByText('Kabel USB')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Keluarkan' })).not.toBeInTheDocument()
  })
})
