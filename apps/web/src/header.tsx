import { EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { cn } from '@/lib/utils'
import { toggleDark, useDark } from './theme'

const REPOSITORY = 'https://github.com/rezigned/aws-waf-simulator'

/** The number of stars, or null until GitHub answers. It allows 60 requests an hour per address, so it may not. */
function useStars() {
  const [stars, setStars] = useState<number | null>(null)
  useEffect(() => {
    fetch('https://api.github.com/repos/rezigned/aws-waf-simulator')
      .then(r => (r.ok ? r.json() : null))
      .then(repo => setStars(repo?.stargazers_count ?? null))
      .catch(() => {})
  }, [])
  return stars
}

/** GitHub's own mark; Lucide has no brand icons. */
const GitHubMark = () => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
  </svg>
)

/** `children` go before the buttons, or below the name when there is no room. */
export function Header({ redact, onRedact, children }: { redact: boolean; onRedact: (on: boolean) => void; children?: ReactNode }) {
  const dark = useDark()
  const stars = useStars()
  const theme = dark ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
      <h1 className="flex items-center gap-2 text-lg font-semibold"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-5" />AWS WAF Simulator</h1>
      {/* Under the name until everything fits on one line, so the buttons stay at the top right. */}
      <p className={cn('order-last w-full text-muted-foreground', children ? 'xl:order-none xl:w-auto' : 'lg:order-none lg:w-auto')}>Visualize, test and compare AWS WAF rules in your browser.</p>
      {children}
      <div className={cn('-mr-1.5 ml-auto flex items-center gap-1.5 sm:gap-3', !!children && 'md:ml-0')}>
        {/* The width is fixed, so nothing beside it moves when the word changes. */}
        <Toggle
          size="sm" aria-label="Redact" pressed={redact} onPressedChange={onRedact}
          title={redact ? 'Show the real names again' : 'Replace names, account IDs, addresses and match values with placeholders, so it is safe to share'}
          className="min-[26rem]:w-25 aria-pressed:bg-foreground! aria-pressed:text-background! aria-pressed:hover:bg-foreground/85!"
        >
          {redact ? <><EyeOffIcon /><span className="max-[26rem]:hidden">Redacted</span></> : <><EyeIcon /><span className="max-[26rem]:hidden">Redact</span></>}
        </Toggle>
        <Button variant="outline" size="sm" asChild>
          <a href={REPOSITORY} target="_blank" rel="noreferrer" title="Star it on GitHub" aria-label="Star it on GitHub">
            <GitHubMark /><span className="max-sm:hidden">Star</span>
            {stars !== null && <span className="ml-0.5 flex items-center self-stretch border-l pl-2 max-sm:hidden">{stars.toLocaleString('en')}</span>}
          </a>
        </Button>
        <Button variant="ghost" size="icon" aria-label={theme} title={theme} onClick={toggleDark}>
          {dark ? <SunIcon /> : <MoonIcon />}
        </Button>
      </div>
    </header>
  )
}
