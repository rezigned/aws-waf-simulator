# Architecture

A static page and a simulator. The page sends JSON to the simulator, which runs as WebAssembly in the same browser tab, and draws the JSON that comes back. There is no server.

## The parts

| Part | What it does | What it doesn't do |
|---|---|---|
| `pkg/waf` | Reads web ACLs, evaluates requests, finds mistakes, compares versions, redacts | No I/O, and no knowledge of the page |
| `pkg/waf-wasm` | Turns one JSON question into one JSON answer | No WAF logic |
| `apps/web` | Editing and drawing | Never decides a result |

Every answer is worked out from scratch from the current inputs. Nothing is kept between two questions, so there is no state to get out of step.

## Inside the core

```mermaid
flowchart LR
  A([Web ACL]) --> C[compile] --> P([Plan]) --> E[evaluate] --> R([Result and path])
  Q([Sample request]) --> E
  P --> F[findings] --> M([Likely mistakes])
```

The web ACL is compiled once, then every sample request is evaluated against the same `Plan`.

| Step | File | Result |
|---|---|---|
| Fill in a CloudFormation template | `template.blood` | Plain JSON, with what only a deployment knows left open |
| Compile the web ACL | `compile.blood` | A `Plan`: an outline to draw, and one operation per condition |
| Evaluate a request | `eval.blood` | A `Report`: every way the request can end, and what each rule did |
| Look for mistakes | `findings.blood` | Findings, each proved from the rules alone |
| Compare two versions | `diff.blood` | Changes, named like the rules they belong to |
| Redact | `redact.blood` | A masked document, which is compiled again for its wording |

Rules and conditions are numbered when the web ACL is compiled. The outline, every report and the redacted copy share those numbers, and the page uses them to put results on the right box.

## Decisions worth knowing

**A result can be unknown.** AWS doesn't publish its managed rules, and a sample request may leave things out. Conditions are therefore Match, No match or Unknown. An unknown rule doesn't stop the evaluation: it adds a possible ending and carries on. If the possible endings disagree, the page says "Depends" and names the rule.

**Labels can be unknown too.** A label is on the request, may be on it, or could be any label under a prefix, when a group with unknown rules has run.

**Findings are proved, not guessed.** "This rule can never be reached" is reported only when everything it matches is also matched by an earlier rule. Some mistakes are missed, so that none is made up.

**Redacting keeps what it knows, and replaces the rest.** A setting AWS adds tomorrow is hidden until someone lists it. Results always come from the real web ACL, and only the wording comes from the masked one.

**Nothing you paste leaves the browser.** The page's content security policy lets it connect only to its own site, where it loads the simulator, and to GitHub, which it asks for the star count.

## Making changes

| To | Start in |
|---|---|
| Support a new kind of condition | `statement_body` in `compile.blood`, then `check` in `eval.blood` |
| Support a new text transformation | `transform.blood` |
| Let Redact keep a new AWS setting name | `KNOWN_KEYS` in `redact.blood` |
| Change what the page receives | The Blood types, then `engine.ts`, which is copied by hand |
| Change how the graph looks | `graph.tsx`, and `export.ts`, which draws the exported image separately |

Tests sit next to the code as `*_tests.blood`. The broadest, `laws_tests.blood`, checks every chain of up to three rules against a second, simpler evaluator.
