<div align="center">

<img src="apps/web/public/icon.svg" alt="" width="72">

# AWS WAF Simulator

**Visualize, test and compare AWS WAF rules in your browser.**

</div>

Paste a web ACL, describe a few sample requests, and see which rule allows or blocks each one, and why. Add an older version to see what changed, and which requests now end differently.

Nothing you paste is uploaded or stored. The simulator is built with [Blood](https://blood-lang.org) and runs as WebAssembly.

This is an independent project, not affiliated with or endorsed by AWS. Results are simulated, so test important changes in AWS too.

![A request blocked by a rule, with its path through the web ACL](docs/screenshot.png)

## What it does

- **Follows a request** through every rule and condition, including rule groups and labels, and shows where it ends. You can step through it or play it back.
- **Compares two versions** of a web ACL: what changed in each rule, and whether your sample requests now end differently.
- **Reports likely mistakes:** rules that can never take effect or match, allow rules that skip later protections, and overrides that do nothing.
- **Shows the rules three ways:** as a graph, as a list with every condition written out, and as a table of all sample requests side by side.
- **Exports the graph** as SVG or PNG. **Redact** replaces names, account IDs, addresses and match values with placeholders first.

## Using it

1. Paste or drop a web ACL. These all work:
   - the JSON from the AWS console
   - the output of `aws wafv2 get-web-acl`
   - CloudFormation JSON
2. If it refers to IP sets, regex pattern sets or your own rule groups, add them under **References**. Without them, the rules that use them are uncertain.
3. Edit the sample requests, or add your own. Addresses can be made up: you say which country each one is in.

Click a rule to see its details and find it in the JSON, or click the JSON to find it in the graph.

## What it can't know

When the answer depends on something the simulator can't see, it says so instead of guessing. You can then assume a match or no match for that rule.

- **AWS managed rule groups.** AWS doesn't publish what's in them.
- **SQL injection and cross-site scripting statements.** AWS doesn't publish how they detect attacks.
- **Rate limits** assume a steady rate from one client. AWS estimates rates and takes a little time to react, so real blocking won't start at exactly the limit.

To test a change in AWS itself, set the rule to Count first. It then reports matches without blocking anyone.

## Building it

You need:

- Node 24
- [Blood](https://blood-lang.org) 0.0.24
- Clang and LLD from the same LLVM release, to build WebAssembly:
  - macOS: `brew install llvm lld` (Apple's own Clang can't do it)
  - Ubuntu: `sudo apt install clang lld`

```sh
./build.sh                      # builds the site into dist/
npm --prefix apps/web run preview # serves it at http://localhost:4179
blood test                      # tests the simulator
```

`dist/` is a static site, so any host will do.

| Folder | What's in it |
|---|---|
| `pkg/waf` | The simulator, in Blood. It knows nothing about the web, so a terminal app could use it too |
| `pkg/waf-wasm` | A thin JSON layer that compiles it to WebAssembly |
| `apps/web` | The site, in React |

[How it fits together](docs/ARCHITECTURE.md) explains the design.

### Publishing to GitHub Pages

Every push to `main` runs the tests, builds the site and publishes it. Turn it on once, under **Settings → Pages → Source → GitHub Actions**.

## Licence

[MIT](LICENSE). The site bundles the [Geist](https://github.com/vercel/geist-font) fonts (SIL Open Font License) and [Lucide](https://lucide.dev) icons (ISC License).
