import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UsulanKemiripanSection } from './UsulanKemiripanSection'

const jawabUsulan = vi.fn<(...a: unknown[]) => Promise<{ error?: string }>>(async () => ({}))

vi.mock('@/app/(app)/dashboard/usulan-actions', () => ({
  jawabUsulan: (...a: unknown[]) => jawabUsulan(...a),
}))

const row = (n: number, over: Record<string, unknown> = {}) => ({
  id: `id-${n}`,
  total_menunggu: 2,
  kunci_a: `kunci a${n}`,
  nama_a: `Kabel HDMI ${n}`,
  ejaan_a: 3,
  terjual_a: 10,
  kunci_b: `kunci b${n}`,
  nama_b: `Kabel HDMl ${n}`,
  ejaan_b: 1,
  terjual_b: 4,
  ...over,
})

const rows = [row(1), row(2)]

beforeEach(() => {
  jawabUsulan.mockReset()
  jawabUsulan.mockResolvedValue({})
})

describe('UsulanKemiripanSection', () => {
  it('renders heading, total and both names with stats per row', () => {
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    expect(screen.getByText('Barang yang mungkin sama')).toBeTruthy()
    expect(screen.getByText('2 pertanyaan menunggu')).toBeTruthy()
    expect(screen.getByText('Kabel HDMI 1')).toBeTruthy()
    expect(screen.getByText('Kabel HDMl 1')).toBeTruthy()
    expect(screen.getAllByText('3 ejaan · 10× terjual')).toHaveLength(2)
    expect(screen.getAllByText('1 ejaan · 4× terjual')).toHaveLength(2)
  })

  it('falls back to the key when a name is null', () => {
    render(<UsulanKemiripanSection usulan={[row(1, { nama_a: null })]} total={1} />)
    expect(screen.getByText('kunci a1')).toBeTruthy()
  })

  it('Ya calls the action and removes the row', async () => {
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Ya' })[0])
    expect(jawabUsulan).toHaveBeenCalledWith('id-1', 'ya')
    expect(screen.queryByText('Kabel HDMI 1')).toBeNull()
    expect(screen.getByText('Kabel HDMI 2')).toBeTruthy()
  })

  it('Tidak calls the action with tidak', async () => {
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Tidak' })[1])
    expect(jawabUsulan).toHaveBeenCalledWith('id-2', 'tidak')
    expect(screen.queryByText('Kabel HDMI 2')).toBeNull()
  })

  it('restores the row and shows the error when the action fails', async () => {
    jawabUsulan.mockResolvedValue({ error: 'Hanya pemilik.' })
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Ya' })[0])
    await waitFor(() => expect(screen.getByText('Hanya pemilik.')).toBeTruthy())
    expect(screen.getByText('Kabel HDMI 1')).toBeTruthy()
  })

  it('restores the row when Tidak fails', async () => {
    jawabUsulan.mockResolvedValue({ error: 'gagal' })
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Tidak' })[0])
    await waitFor(() => expect(screen.getByText('gagal')).toBeTruthy())
    expect(screen.getByText('Kabel HDMI 1')).toBeTruthy()
  })

  it('restores the row and shows a generic error when the action throws', async () => {
    jawabUsulan.mockRejectedValue(new Error('network'))
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Ya' })[0])
    await waitFor(() => expect(screen.getByText('Gagal menyimpan. Coba lagi.')).toBeTruthy())
    expect(screen.getByText('Kabel HDMI 1')).toBeTruthy()
  })

  it('Lewati hides the row without calling the action', async () => {
    const user = userEvent.setup()
    render(<UsulanKemiripanSection usulan={rows} total={2} />)
    await user.click(screen.getAllByRole('button', { name: 'Lewati' })[0])
    expect(screen.queryByText('Kabel HDMI 1')).toBeNull()
    expect(jawabUsulan).not.toHaveBeenCalled()
  })

  it('renders nothing when total is 0', () => {
    const { container } = render(<UsulanKemiripanSection usulan={[]} total={0} />)
    expect(container.firstChild).toBeNull()
  })

  it('says the queue could not be loaded instead of disappearing', () => {
    render(<UsulanKemiripanSection usulan={[]} total={0} gagal />)
    expect(screen.getByText('Barang yang mungkin sama')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe(
      'Gagal memuat pertanyaan. Muat ulang halaman.',
    )
  })
})
