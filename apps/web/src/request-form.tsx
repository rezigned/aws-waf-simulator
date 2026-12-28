import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import type { Sample } from './samples'

type TextKey = Exclude<{ [K in keyof Sample]: Sample[K] extends string ? K : never }[keyof Sample], 'id'>

export function RequestForm({ sample, onChange }: { sample: Sample; onChange: (patch: Partial<Sample>) => void }) {
  const field = (key: TextKey, label: string, span: string, control?: ReactNode) => (
    <Field className={span}>
      <FieldLabel htmlFor={`f-${key}`}>{label}</FieldLabel>
      {control ?? <Input id={`f-${key}`} value={sample[key]} onChange={e => onChange({ [key]: e.target.value })} spellCheck={false} autoComplete="off" />}
    </Field>
  )
  const area = (key: TextKey, label: string, rows: number, placeholder = '') =>
    field(key, label, 'col-span-6', (
      <Textarea id={`f-${key}`} className="font-mono" rows={rows} value={sample[key]} placeholder={placeholder} spellCheck={false}
        onChange={e => onChange({ [key]: e.target.value })} />
    ))
  const check = (key: 'captcha_token' | 'challenge_token', label: string) => (
    <Field orientation="horizontal" className="col-span-3">
      <Checkbox id={`f-${key}`} checked={sample[key]} onCheckedChange={v => onChange({ [key]: v === true })} />
      <FieldLabel htmlFor={`f-${key}`}>{label}</FieldLabel>
    </Field>
  )
  return (
    <form className="grid grid-cols-6 gap-3" onSubmit={e => e.preventDefault()}>
      {field('name', 'Name', 'col-span-3')}
      {field('method', 'Method', 'col-span-3', (
        <NativeSelect id="f-method" value={sample.method} onChange={e => onChange({ method: e.target.value })}>
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map(m => <NativeSelectOption key={m}>{m}</NativeSelectOption>)}
        </NativeSelect>
      ))}
      {field('uri', 'Path and query', 'col-span-6')}
      {field('ip', 'Client IP', 'col-span-3')}
      {field('country', 'Country code', 'col-span-3')}
      {field('rate', 'Requests from this client', 'col-span-3', (
        <Input id="f-rate" type="number" min={0} step={1} inputMode="numeric" placeholder="Unknown" value={sample.rate} onChange={e => onChange({ rate: e.target.value })} />
      ))}
      {field('rate_seconds', 'Every', 'col-span-3', (
        <NativeSelect id="f-rate_seconds" value={sample.rate_seconds} onChange={e => onChange({ rate_seconds: e.target.value })}>
          {[['60', 'minute'], ['120', '2 minutes'], ['300', '5 minutes'], ['600', '10 minutes']].map(([s, label]) => <NativeSelectOption key={s} value={s}>{label}</NativeSelectOption>)}
        </NativeSelect>
      ))}
      {area('headers', 'Headers, one per line', 3)}
      {area('body', 'Body', 2)}
      <Collapsible className="col-span-6">
        <CollapsibleTrigger asChild><Button type="button" variant="outline" size="sm">More request details</Button></CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-6 gap-3 pt-3">
          {field('region', 'Region code', 'col-span-3')}
          {field('asn', 'ASN', 'col-span-3')}
          {field('ja3', 'JA3 fingerprint', 'col-span-3')}
          {field('ja4', 'JA4 fingerprint', 'col-span-3')}
          {area('facts', 'Forwarded addresses: CIDR, country, ASN', 2, '192.0.2.0/24 DE 64501')}
          {area('labels', 'Labels already on the request', 2, 'awswaf:managed:aws:core-rule-set:NoUserAgent_Header')}
          {check('captcha_token', 'Valid CAPTCHA token')}
          {check('challenge_token', 'Valid challenge token')}
        </CollapsibleContent>
      </Collapsible>
    </form>
  )
}
