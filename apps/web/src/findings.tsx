import { Button } from '@/components/ui/button'
import type { FindingKind, Outline } from './engine'

export const findingTitle: Record<FindingKind, string> = {
  Unreachable: 'Can never take effect',
  NeverMatches: 'Can never match',
  AllowSkipsRules: 'Allow skips protections',
  UnusedOverride: 'Override does nothing',
}

export function Findings({ outline, onShow }: { outline: Outline; onShow: (id: number) => void }) {
  const link = (id: number) => (
    <Button key={id} variant="outline" size="sm" className="max-w-full" onClick={() => onShow(id)}>
      <span className="truncate">{outline.rules[id].path}</span>
    </Button>
  )
  if (outline.findings.length === 0) {
    return (
      <p className="max-w-prose text-sm text-muted-foreground">
        No findings. This looks for rules that can never take effect or match, allow rules that skip later protections, and overrides that do nothing.
      </p>
    )
  }
  return (
    <ul className="max-w-3xl divide-y text-sm">
      {outline.findings.map((f, i) => (
        <li key={i} className="space-y-2 py-4 first:pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-medium">{findingTitle[f.kind]}</h2>
            {link(f.rule)}
          </div>
          <p>{f.detail}</p>
          {f.others.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground">{f.kind === 'AllowSkipsRules' ? 'Skips' : f.kind === 'Unreachable' ? 'Hidden by' : 'Rule'}</span>
              {f.others.map(link)}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
