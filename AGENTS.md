# Repository Guidelines

## Project Structure

ShopLedger is a Node.js and Express POS, inventory, Khata credit ledger, and GST invoicing app. `server.js` serves `public/` and mounts the Express routers in `routes/` under `/api`. Put request handling in the routers and business rules in `lib/`. Browser behavior is in `public/js/app.js`, markup in `public/index.html`, and styles in `public/css/style.css`. Shop settings, GST slabs, and coupon rules live in `config.js`. The app persists operational records in `data/db.json`. See [the architecture diagram](docs/architecture.svg) for the order flow.

## Development Commands

- `npm ci` installs the locked dependencies from the repository root.
- `npm start` runs `node server.js`. The default port is 3000. Set `PORT` to override it.
- `npm test` runs the automated `node:test` suite (`node --test`) across `test/*.test.js`.
- `node --check lib/pricing.js` checks JavaScript syntax. Substitute the file you changed.

The project has no separate build step.

## Coding Style

Match nearby code. Use two-space indentation, single quotes, and camelCase for JavaScript identifiers. Server modules use CommonJS (`require`, `exports`, and `module.exports`). Use lowercase filenames that describe the module's responsibility, such as `lib/pricing.js`. There is no configured linter or formatter.

## Verification and Data Handling

Run `npm test` to verify inventory reservations/cancellations, invoice and GST reconciliation, order date filtering, and Khata settlements (no separate coverage target is configured). For checkout changes, verify the cart preview, saved order, printed invoice, and GST reconciliation with mixed GST slabs and capped coupons. Historical invoice reprints must match the stored checkout subtotal, discount, GST, and total. For order or Khata changes, verify stock and ledger balances using disposable data. Write operations replace the JSON store, so leave incidental changes to `data/db.json` out of your patch.

## Commits and Pull Requests

Use a short imperative commit subject, such as “Preserve saved totals on invoice reprints.” In the PR, explain what changed and how you verified it. Link the relevant issue if available and include a screenshot for visible UI or invoice changes.
