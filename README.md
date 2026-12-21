# RPKI Guard

<!-- coolcode:guide -->
Try 8.8.8.8. RIPEstat finds the network announcing that address range and checks its published permission. Choose a network if several appear. Open the exact route form to test a different network or a smaller range. A valid result says nothing about website safety.
<!-- /coolcode:guide -->

Run `python3 scripts/build.py`, then serve `dist/`, or publish it through GitHub Pages. There are no build dependencies or credentials.

Edit the public example buttons in web/index.html. The IP form accepts other IPv4 and IPv6 addresses. With one observed origin, the app automatically checks the pair. With several, the visitor chooses. A link ending in `#ip=8.8.8.8` fills the address without sending it. The result link saves only the exact network and range, so it repeats the permission check even if the observed route later changes.

The browser queries the RIPEstat RPKI Validation and Network Info endpoints after the user submits a form. The former queries Routinator and returns the classification and covering validated payloads. The latter uses observed BGP data. Route history links open CoolCode Route Archaeologist. Shared links populate the query without transmitting it until the user selects Validate.

The first two examples use the RIPE NCC's documented `AS3333 / 193.0.0.0/21` pair and an alternate origin. Actual reports reflect the upstream data at lookup time. See [RIPEstat's validation documentation](https://stat.ripe.net/docs/data-api/api-endpoints/rpki-validation).

Use **Keep for comparison** after a result and submit another check to see the two network/prefix pairs, verdicts and validator times together. **Use an ASN and prefix** opens the exact-route form without a lookup. The comparison is kept only in memory until cleared or reloaded. **Copy lookup link** continues to include the current pair alone.

## Regression checks

Pull requests that change code run logic tests and Chromium checks at this tool’s
Pages subpath, including a real control interaction and 320/390-pixel layouts.
Documentation-only pull requests skip this workflow. Publication waits for the
same checks. Test data stays in a separate job and is never packaged for Pages.

```sh
node --test tests/*.test.mjs
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
```
