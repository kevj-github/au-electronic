/**
 * The shared control surface (height, radius, border, shadow, focus ring) for
 * every text-like field: `Input`, `NativeSelect` and the inline editors that
 * render a bare `<input>`. Its own module so a test can mock `Input` without
 * stripping the class from everything else that wears it.
 */
export const controlClassName =
  "h-control w-full min-w-0 rounded-control border border-input bg-background px-3 text-sm shadow-control transition-colors outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-destructive"
