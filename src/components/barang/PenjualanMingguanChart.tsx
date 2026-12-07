'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { EmptyState } from '@/components/ui/empty-state'

export interface PenjualanMingguan {
  minggu: string
  qty: number
}

const config = {
  qty: { label: 'Terjual', color: 'var(--primary)' },
} satisfies ChartConfig

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatWeek(week: string) {
  return dateFormat.format(new Date(week))
}

export function PenjualanMingguanChart({ mingguan }: { mingguan: PenjualanMingguan[] }) {
  if (mingguan.length === 0) return <EmptyState message="Belum ada riwayat penjualan." />

  return (
    <ChartContainer config={config} className="aspect-auto h-[200px] w-full sm:h-64">
      <BarChart accessibilityLayer data={mingguan} margin={{ top: 8, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="minggu" tickFormatter={formatWeek} tickLine={false} minTickGap={28} />
        <YAxis allowDecimals={false} tickLine={false} width={48} />
        <ChartTooltip
          content={
            <ChartTooltipContent labelFormatter={(label) => typeof label === 'string' ? formatWeek(label) : label} />
          }
        />
        <Bar dataKey="qty" fill="var(--color-qty)" radius={[3, 3, 0, 0]} minPointSize={1} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}
