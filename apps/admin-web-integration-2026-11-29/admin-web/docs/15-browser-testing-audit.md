# BuyLink Admin Web - Automated Browser Audit

## Environment

- Playwright 1.65.1
- Chromium headless browser
- Development-only preview workspaces

## Verified Results

- Existing automated tests: 70 passed
- Browser test executions: 282 passed
- Failed browser tests: 0
- Skipped browser tests: 0
- Flaky browser tests: 0

## Browser Coverage

- Desktop: 1440 x 900
- Tablet: 768 x 1024
- Mobile: 390 x 844

Each viewport executes 94 browser tests.

## Tested Areas

- Login page rendering
- Password visibility
- Empty login validation
- Administrator preview workspace
- Purchasing preview workspace
- Finance preview workspace
- Committee preview workspace
- Configured route rendering
- Sidebar navigation policy
- Keyboard skip navigation
- Product search and add dialog
- Horizontal page overflow
- Runtime errors during route rendering
- Official sidebar logo loading

## Run Browser Tests

Run:

    npm run test:browser

The BUYLINK_BROWSER_REPORT_DIR environment variable
can specify a dedicated local report directory.

Without this variable, reports are written beneath
the operating system temporary directory:

    BuyLink-browser-audit

The HTML report is stored in html/index.html.
The JSON report is stored in results.json.

Use playwright show-report with the HTML report
directory to inspect the generated report.

## Infrastructure Notes

The first audit passed all 282 browser assertions
but HTML report creation failed on the Z drive.

Reports and browser artifacts were redirected to
a local Windows filesystem directory.

## Limitations

- Tests use development-only preview routes.
- Preview access checks are not backend security tests.
- API requests matching the configured API route pattern
  are blocked during browser testing.
- Real authentication and business transactions are
  not verified by these tests.
- Full screen-reader and visual accessibility audits
  remain pending.
- Backend API integration remains pending.

## Scope Protection

No backend source, database migrations, API contracts
or production business logic changed.
