import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAVE_FAILED } from '@/lib/pending-saves'
import { ItemsSection } from './ItemsSection'

type Result = { error?: string }
interface Call { name: string; args: unknown[]; resolve: (r: Result) => void; reject: (e: unknown) => void }
let calls: Call[] = []
const action = (name: string) => (...args: unknown[]) =>
  new Promise<Result>((resolve, reject) => { calls.push({ name, args, resolve, reject }) })

vi.mock('@/app/(app)/pesanan/actions', () => ({
  addItemToPesanan: (...a: unknown[]) => action('add')(...a),
  updateItemDetails: (...a: unknown[]) => action('edit')(...a),
  deleteItemFromPesanan: (...a: unknown[]) => action('delete')(...a),
  updateItemHarga: (...a: unknown[]) => action('price')(...a),
  toggleItemDicekOwner: (...a: unknown[]) => action('dicek')(...a),
  setItemJumlahDiambil: (...a: unknown[]) => action('diambil')(...a),
}))

const kabel = {
  id: 'a', nama_barang: 'Kabel', qty: 2, jumlah_diambil: 0,
  dicek_oleh_owner: false, harga_satuan: 1000, subtotal: 2000,
}
const saklar = { ...kabel, id: 'b', nama_barang: 'Saklar' }
const section = (items = [kabel, saklar]) => (
  <ItemsSection pesananId="p1" items={items} isOwner isLocked={false} priceEditable />
)
const rowOf = (nama: string) => screen.getByText(nama).closest('tr') as HTMLElement
const settle = (i: number, result: Result = {}) => act(async () => { calls[i].resolve(result) })
const button = (nama: string, name: string) => within(rowOf(nama)).getByRole('button', { name })

async function edit(nama: string, to: string, qty: string) {
  await userEvent.click(button(nama, 'Edit item'))
  const qtyInput = screen.getByLabelText('Qty')
  await userEvent.clear(qtyInput)
  await userEvent.type(qtyInput, qty)
  const namaInput = screen.getByPlaceholderText('Nama barang')
  await userEvent.clear(namaInput)
  await userEvent.type(namaInput, `${to}{Enter}`)
}
async function remove(nama: string) {
  await userEvent.click(button(nama, 'Hapus item'))
  await userEvent.click(button(nama, 'Hapus'))
}
async function add(qty: string, nama: string) {
  await userEvent.type(screen.getByLabelText('Qty'), qty)
  await userEvent.type(screen.getByPlaceholderText('Nama barang'), `${nama}{Enter}`)
}

beforeEach(() => { calls = [] })

describe('edit', () => {
  it('shows the new values and subtotal before the save finishes', async () => {
    render(section())
    await edit('Kabel', 'Kabel NYM', '5')
    expect(calls).toHaveLength(1)
    expect(within(rowOf('Kabel NYM')).getByText('Rp 5.000')).toBeInTheDocument()
    await settle(0)
  })

  it('returns to the old values when the save is refused, naming the item', async () => {
    render(section())
    await edit('Kabel', 'Kabel NYM', '5')
    await settle(0, { error: 'Pesanan tidak dapat diubah.' })
    expect(rowOf('Kabel')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Kabel: Pesanan tidak dapat diubah.')
  })
})

describe('delete', () => {
  it('removes the row at once and returns it when the connection is lost', async () => {
    render(section())
    await remove('Kabel')
    expect(screen.queryByText('Kabel')).not.toBeInTheDocument()
    await act(async () => { calls[0].reject(new TypeError('fetch failed')) })
    expect(rowOf('Kabel')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(`Kabel: ${SAVE_FAILED}`)
  })
})

describe('add', () => {
  const open = () => userEvent.click(screen.getByRole('button', { name: /tambah barang/i }))

  it('shows an inert row at once and clears the form for the next item', async () => {
    render(section())
    await open()
    await add('3', 'Lampu')
    const row = within(rowOf('Lampu'))
    expect(row.getByText('Menyimpan…')).toBeInTheDocument()
    expect(row.getAllByText('…').length).toBe(2)
    expect(row.queryByRole('button')).not.toBeInTheDocument()
    expect(row.getAllByRole('checkbox').every((c) => c.getAttribute('aria-disabled') === 'true' || (c as HTMLButtonElement).disabled)).toBe(true)
    // Kabel and Saklar only: the new item's price is not known yet.
    expect(screen.getByText('Rp 4.000')).toBeInTheDocument()
    expect(screen.getByLabelText('Qty')).toHaveValue(null)
    expect(screen.getByLabelText('Qty')).toHaveFocus()
    await settle(0)
  })

  it('puts the text back when the save fails and the form is still empty', async () => {
    render(section())
    await open()
    await add('3', 'Lampu')
    await settle(0, { error: 'Gagal.' })
    expect(screen.queryByText('Menyimpan…')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Qty')).toHaveValue(3)
    expect(screen.getByPlaceholderText('Nama barang')).toHaveValue('Lampu')
  })

  it('never replaces a next item being typed, and reports every failure', async () => {
    render(section())
    await open()
    await add('3', 'Lampu')
    await add('4', 'Fitting')
    await userEvent.type(screen.getByLabelText('Qty'), '9')
    await settle(0, { error: 'Gagal.' })
    await settle(1, { error: 'Gagal.' })
    expect(screen.getByLabelText('Qty')).toHaveValue(9)
    expect(screen.getByRole('alert')).toHaveTextContent('3× Lampu: Gagal.')
    expect(screen.getByRole('alert')).toHaveTextContent('4× Fitting: Gagal.')
  })
})

describe('overlapping saves', () => {
  it('keeps both changes on screen, whichever finishes first', async () => {
    render(section())
    await edit('Kabel', 'Kabel NYM', '5')
    await remove('Saklar')
    await settle(1)
    expect(rowOf('Kabel NYM')).toBeInTheDocument()
    expect(screen.queryByText('Saklar')).not.toBeInTheDocument()
    await settle(0)
  })
})

describe('checklist', () => {
  const dicek = () => within(rowOf('Kabel')).getByRole('checkbox', { name: 'Dicek pemilik' })
  const jumlah = () => within(rowOf('Kabel')).getByLabelText('Jumlah diambil')

  it('can be ticked on then off without waiting, and never flickers back', async () => {
    const { rerender } = render(section())
    await userEvent.click(dicek())
    expect(dicek()).toBeChecked()
    await userEvent.click(dicek())
    expect(dicek()).not.toBeChecked()
    expect(calls.map((c) => c.args)).toEqual([['a', true], ['a', false]])

    // The first save's fresh page still says "on".
    await act(async () => {
      calls[0].resolve({})
      const { startTransition } = await import('react')
      startTransition(() => rerender(section([{ ...kabel, dicek_oleh_owner: true }, saklar])))
    })
    expect(dicek()).not.toBeChecked()
    rerender(section())
    await settle(1)
    expect(dicek()).not.toBeChecked()
  })

  it('returns to the saved value on failure and says which item', async () => {
    render(section())
    await userEvent.click(dicek())
    await settle(0, { error: 'Gagal.' })
    expect(dicek()).not.toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent('Kabel: Gagal.')
  })

  it('clears the message once a retry is under way', async () => {
    render(section())
    await userEvent.click(dicek())
    await settle(0, { error: 'Gagal.' })
    await userEvent.click(dicek())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await settle(1)
  })

  it('saves a typed amount once, and nothing when it did not change', async () => {
    render(section())
    await userEvent.type(jumlah(), '1')
    await userEvent.tab()
    expect(calls.map((c) => c.args)).toEqual([['a', 1]])
    expect(jumlah()).toHaveValue(1)
    await userEvent.click(jumlah())
    await userEvent.tab()
    expect(calls).toHaveLength(1)
    await settle(0, { error: 'Gagal.' })
    await waitFor(() => expect(jumlah()).toHaveValue(null))
  })

  it('keeps an amount being typed when an earlier save lands', async () => {
    const { rerender } = render(section())
    await userEvent.type(jumlah(), '1')
    await userEvent.tab()
    await userEvent.clear(jumlah())
    await userEvent.type(jumlah(), '2')
    rerender(section([{ ...kabel, jumlah_diambil: 1 }, saklar]))
    await settle(0)
    expect(jumlah()).toHaveValue(2)
  })
})
