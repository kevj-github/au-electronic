interface EmptyStateProps {
  message: string
}

export function EmptyState({ message }: EmptyStateProps) {
  return (
    <p className="rounded-card border border-dashed border-border bg-surface-subtle p-6 text-center text-muted-foreground">
      {message}
    </p>
  )
}
