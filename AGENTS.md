# Notes for agents

A static site that shows how AWS WAF would handle a request. The README says what it does and how to build it.

| Folder | What's in it |
|---|---|
| `pkg/waf` | The simulator, in Blood. Pure: no web, no I/O |
| `pkg/waf-wasm` | JSON in and out, compiled to WebAssembly |
| `apps/web` | The site: React, Tailwind, shadcn |

## Follow the AWS docs

- When code follows documented AWS behaviour, link the page in a comment above it, with the section's anchor if it has one:

  ```
  /// A valid token turns CAPTCHA and Challenge into Count.
  /// AWS: https://docs.aws.amazon.com/waf/latest/developerguide/waf-captcha-and-challenge-actions.html
  ```

- Open the page and check that it says so. Don't link or describe it from memory.
- If the code differs from the docs on purpose, say how and why in the same comment.
- Never guess. What AWS doesn't publish, or the request doesn't say, is `Unknown`.

## Keep these true

- Nothing the user pastes leaves the browser. The page asks GitHub for the star count and nothing else. Don't add requests to other sites; the content security policy in `apps/web/vite.config.ts` blocks them.
- Redaction keeps only words it knows and replaces everything else. A new AWS setting name goes in `pkg/waf/src/redact.blood`.
- Colours have meanings: blue is the request's path, green allowed, red blocked, violet CAPTCHA, Challenge or payment, orange uncertain, grey not reached.
- `apps/web/src/export.ts` draws the graph separately from the screen. Change both together.
- Style with Tailwind and the shadcn components, not new CSS.

## Before you finish

- Run `blood test` after changing Blood code. Add a test for new WAF behaviour.
- Run `./build.sh`, which also checks the types.
- Look at UI changes in a browser: light, dark and phone width.
- Commit or push only when asked.
