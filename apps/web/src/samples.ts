/** A result set by hand for a rule the simulator cannot decide. */
export type Assumed = 'match' | 'no_match'

export interface Sample {
  id: string
  name: string
  method: string
  uri: string
  ip: string
  country: string
  region: string
  asn: string
  headers: string
  body: string
  /** A steady rate from this client: `rate` requests every `rate_seconds`. Empty means unknown. */
  rate: string
  rate_seconds: string
  ja3: string
  ja4: string
  facts: string
  labels: string
  captcha_token: boolean
  challenge_token: boolean
  assume: Record<string, Assumed>
}

let next = 0
export const newSample = (over: Partial<Sample> = {}): Sample => ({
  name: 'New request', method: 'GET', uri: '/', ip: '203.0.113.20', country: '', region: '', asn: '',
  headers: 'Host: example.com\nUser-Agent: Mozilla/5.0', body: '', rate: '', rate_seconds: '300', ja3: '', ja4: '', facts: '', labels: '',
  captcha_token: false, challenge_token: false, assume: {}, ...over, id: `r${next++}`,
})

/** The name to show: a number when redacted, as names can give things away. */
export const sampleName = (s: Sample, index: number, redact: boolean) => (redact ? `Request ${index + 1}` : s.name || 'Unnamed')

const lines = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean)

/** The request document the core reads. Empty fields are left out, so the core reports them as unknown. */
export function toRequest(s: Sample): string {
  const headers: Record<string, string[]> = {}
  for (const line of lines(s.headers)) {
    const colon = line.indexOf(':')
    const name = colon < 0 ? line : line.slice(0, colon).trim()
    ;(headers[name] ??= []).push(colon < 0 ? '' : line.slice(colon + 1).trim())
  }
  const facts = lines(s.facts).map(line => {
    const [cidr, country, asn] = line.split(/[\s,]+/)
    return { cidr, country, asn }
  })
  return JSON.stringify({
    name: s.name, method: s.method, uri: s.uri || '/', ip: s.ip || undefined,
    country: s.country || undefined, region: s.region || undefined, asn: s.asn || undefined,
    headers, body: s.body, rate: s.rate.trim() || undefined, rate_seconds: s.rate_seconds, ja3: s.ja3 || undefined, ja4: s.ja4 || undefined,
    ip_facts: facts, labels: lines(s.labels),
    captcha_token: s.captcha_token, challenge_token: s.challenge_token, assume: s.assume,
  })
}

const arn = (kind: string, name: string) => `arn:aws:wafv2:us-east-1:111122223333:regional/${kind}/${name}/a1b2`
const bytes = (field: object, how: string, text: string, transform = 'NONE') => ({
  ByteMatchStatement: {
    SearchString: text, FieldToMatch: field, PositionalConstraint: how,
    TextTransformations: [{ Priority: 0, Type: transform }],
  },
})
const agent = { SingleHeader: { Name: 'user-agent' } }

const rules = {
  office: { Name: 'allow-office', Priority: 0, Action: { Allow: {} }, Statement: { IPSetReferenceStatement: { ARN: arn('ipset', 'office') } } },
  geo: {
    Name: 'block-countries', Priority: 10, Action: { Block: {} },
    Statement: { AndStatement: { Statements: [
      { GeoMatchStatement: { CountryCodes: ['KP', 'IR'] } },
      { NotStatement: { Statement: bytes({ UriPath: {} }, 'EXACTLY', '/status') } },
    ] } },
  },
  managed: {
    Name: 'aws-common', Priority: 20, OverrideAction: { None: {} },
    Statement: { ManagedRuleGroupStatement: { VendorName: 'AWS', Name: 'AWSManagedRulesCommonRuleSet' } },
  },
  team: { Name: 'team-rules', Priority: 30, OverrideAction: { None: {} }, Statement: { RuleGroupReferenceStatement: { ARN: arn('rulegroup', 'team') } } },
  scanner: {
    Name: 'block-scanners', Priority: 40, Action: { Block: {} },
    Statement: { LabelMatchStatement: { Scope: 'LABEL', Key: 'awswaf:111122223333:rulegroup:team:client:scanner' } },
  },
  login: {
    Name: 'login-rate', Priority: 50, Action: { Block: {} },
    Statement: { RateBasedStatement: {
      Limit: 100, EvaluationWindowSec: 300, AggregateKeyType: 'IP',
      ScopeDownStatement: bytes({ UriPath: {} }, 'STARTS_WITH', '/login', 'LOWERCASE'),
    } },
  },
  admin: { Name: 'challenge-admin', Priority: 60, Action: { Challenge: {} }, Statement: bytes({ UriPath: {} }, 'STARTS_WITH', '/admin', 'NORMALIZE_PATH') },
}
const acl = (list: object[]) =>
  JSON.stringify({ Name: 'example', ARN: arn('webacl', 'example'), DefaultAction: { Allow: {} }, Rules: list }, null, 2)

export const example = {
  current: acl(Object.values(rules)),
  previous: acl([
    rules.office, rules.geo, rules.managed, rules.team,
    { ...rules.scanner, Action: { Count: {} } },
    { ...rules.login, Statement: { RateBasedStatement: { ...rules.login.Statement.RateBasedStatement, Limit: 2000 } } },
  ]),
  shared: JSON.stringify({
    IPSets: [{ Name: 'office', Addresses: ['198.51.100.0/28', '2001:db8:10::/48'] }],
    RuleGroups: [{ Name: 'team', Rules: [
      {
        Name: 'tag-scanners', Priority: 0, Action: { Count: {} }, RuleLabels: [{ Name: 'client:scanner' }],
        Statement: { OrStatement: { Statements: [
          bytes(agent, 'CONTAINS', 'sqlmap', 'LOWERCASE'), bytes(agent, 'CONTAINS', 'nikto', 'LOWERCASE'),
        ] } },
      },
      {
        Name: 'block-dotfiles', Priority: 1, Action: { Block: {} },
        Statement: { RegexMatchStatement: {
          RegexString: '/\\.(git|env|aws)', FieldToMatch: { UriPath: {} },
          TextTransformations: [{ Priority: 0, Type: 'URL_DECODE' }],
        } },
      },
    ] }],
  }, null, 2),
}

export const exampleSamples = (): Sample[] => {
  const assume = { 'aws-common': 'no_match' } as const
  return [
    newSample({ name: 'Scanner', uri: '/products?id=1', country: 'NL', headers: 'Host: example.com\nUser-Agent: sqlmap/1.8', rate: '4', assume }),
    newSample({ name: 'Visitor', uri: '/products', country: 'TH', rate: '3', assume }),
    newSample({ name: 'Login burst', method: 'POST', uri: '/login', country: 'US', ip: '192.0.2.77', body: 'user=a&pass=b', rate: '450', assume }),
    newSample({ name: 'Office admin', uri: '/admin', ip: '198.51.100.7', country: 'SG' }),
    newSample({ name: 'Managed rules undecided', uri: '/', country: 'DE', rate: '1' }),
  ]
}
