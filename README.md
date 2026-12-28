<div align="center">

<img src="apps/web/public/icon.svg" alt="" width="72">

# AWS WAF Simulator

**Visualize, test and compare AWS WAF rules in your browser.**

[Open the simulator](https://rezigned.com/aws-waf-simulator/)

</div>

Paste a web ACL, add sample requests, and see which rule allows or blocks each one, and why. Built with [Blood](https://blood-lang.org) and WebAssembly.

> [!NOTE]
> Nothing you paste is uploaded or stored.

> [!IMPORTANT]
> Independent project, not affiliated with or endorsed by AWS. Results are simulated, so test important changes in AWS too.

![A request blocked by a rule, with its path through the web ACL](docs/screenshot.png)

## Features

- **Trace a request** through every rule, group and label, step by step.
- **Compare two versions** to see what changed and which requests now end differently.
- **Find likely mistakes,** such as rules that can never match or take effect.
- **View the rules** as a graph, list or table.
- **Export** the graph as SVG or PNG.
- **Redact** names, account IDs, addresses and match values before sharing.

## Usage

1. Paste or drop a web ACL: JSON from the AWS console, `aws wafv2 get-web-acl` or CloudFormation.
2. Add any IP sets, regex pattern sets and rule groups it uses under **References**.
3. Edit the sample requests, or add your own. Addresses can be made up.

## Limits

When the simulator can't know a result, it says so, and you can assume a match or no match.

- **AWS managed rule groups,** and **SQL injection and cross-site scripting statements:** AWS doesn't publish how they work.
- **Rate limits** assume a steady rate from one client. AWS estimates rates, so real blocking won't start exactly at the limit.

To test a rule safely in AWS, set it to Count first.

## Development

You need Node 24, [Blood](https://blood-lang.org) 0.0.24, and Clang with LLD:

- macOS: `brew install llvm lld` (Apple's Clang can't build WebAssembly)
- Ubuntu: `sudo apt install clang lld`

```sh
./build.sh                        # build the site into dist/
npm --prefix apps/web run preview # serve it at http://localhost:4179
blood test                        # test the simulator
```

| Folder | Contents |
|---|---|
| `pkg/waf` | The simulator, in Blood |
| `pkg/waf-wasm` | JSON and WebAssembly layer |
| `apps/web` | The site, in React |

See [Architecture](docs/ARCHITECTURE.md) for the design.

## Licence

[MIT](LICENSE). Bundles [Geist](https://github.com/vercel/geist-font) (SIL Open Font License) and [Lucide](https://lucide.dev) (ISC License).
