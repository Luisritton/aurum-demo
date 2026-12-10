import { cn } from "@/lib/utils";

/** Bloco padrão da tela inicial: cartão com título, ação opcional e conteúdo. */
export function Panel({
  title,
  subtitle,
  action,
  className,
  children,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-3xl border bg-card p-5 shadow-sm sm:p-6", className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="cn-font-heading text-base font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PanelSkeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-3xl border bg-card/60", className)} />;
}
