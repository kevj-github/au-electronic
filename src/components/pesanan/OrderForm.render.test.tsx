import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OrderForm } from './OrderForm'

/**
 * Mirrors `ItemsSection.render.test.tsx`: every line item routes through the
 * memoised `OrderLineItem`, so one keystroke in a row must not re-render the
 * other rows. The line items live in one responsive table (restacked into cards
 * on mobile by CSS), and this test counts `Input` renders per row (via its
 * item-scoped `aria-label`) to catch a regression to an unmemoised row.
 */

const inputRenders: Record<string, number> = {}

vi.mock('@/components/ui/input', () => ({
  Input: (props: Record<string, unknown>) => {
    const label = (props['aria-label'] as string) ?? (props.placeholder as string) ?? ''
    inputRenders[label] = (inputRenders[label] ?? 0) + 1
    return (
      <input
        aria-label={label || undefined}
        placeholder={props.placeholder as string}
        value={props.value as string}
        onChange={props.onChange as React.ChangeEventHandler<HTMLInputElement>}
      />
    )
  },
}))

const createPesanan = vi.fn(async (...args: unknown[]) => { void args; return { pesananId: 'p1' } })
vi.mock('@/app/(app)/pesanan/actions', () => ({
  createPesanan: (input: unknown) => createPesanan(input),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))

beforeEach(() => {
  createPesanan.mockClear()
  for (const key of Object.keys(inputRenders)) delete inputRenders[key]
})

describe('OrderForm line item re-render cost', () => {
  it('typing in one row does not re-render another row', async () => {
    const user = userEvent.setup()
    const { container } = render(<OrderForm pelangganList={[]} isOwner />)

    const addBtn = screen.getByRole('button', { name: /tambah barang/i })
    await user.click(addBtn)
    await user.click(addBtn)

    const mobile = within(container.querySelector('table') as HTMLElement)

    const [firstNama, secondNama] = mobile.getAllByPlaceholderText('Nama barang...')
    await user.type(firstNama, 'A')
    await user.type(secondNama, 'B')

    const label = 'Qty B'
    expect(inputRenders[label]).toBeGreaterThan(0)
    const rendersBefore = inputRenders[label]

    const firstQty = mobile.getByLabelText('Qty A')
    await user.type(firstQty, '5')

    expect(inputRenders[label]).toBe(rendersBefore)
  })
})

describe('OrderForm price submission', () => {
  async function submitWithPrice(price: string | null) {
    const user = userEvent.setup()
    const { container } = render(<OrderForm pelangganList={[]} isOwner />)
    await user.type(screen.getByPlaceholderText('Nama pelanggan baru...'), 'Budi')
    await user.click(screen.getByRole('button', { name: /tambah barang/i }))
    const mobile = within(container.querySelector('table') as HTMLElement)
    await user.type(mobile.getByPlaceholderText('Nama barang...'), 'Kabel')
    await user.type(mobile.getByLabelText('Qty Kabel'), '2')
    if (price !== null) await user.type(mobile.getByLabelText('Harga satuan Kabel'), price)
    await user.click(screen.getByRole('button', { name: /simpan/i }))
    return createPesanan.mock.calls[0]?.[0] as { items: Array<{ harga_satuan: number | null }> }
  }

  it('submits null for an empty price so the DB can fill a default', async () => {
    const input = await submitWithPrice(null)
    expect(input.items[0].harga_satuan).toBeNull()
  })

  it('submits 0 for a typed "0" — an explicit free item, not "no price"', async () => {
    const input = await submitWithPrice('0')
    expect(input.items[0].harga_satuan).toBe(0)
  })
})
