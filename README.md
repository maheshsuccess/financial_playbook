# Artha finance dashboard demo

A static, mobile-friendly prototype using fictional financial data only.
It has no login, backend, bank connection, document uploads, or cross-device sync.
Do not enter or publish real financial information.

## Run locally

Open `index.html` in a browser. No installation or build is required.

## Publish

The application files (`index.html`, `styles.css`, `forecast-model.js`, `app.js`,
`timeline.js`, `forecasts.js`, `trackers.js`, and `voice.js`) can be
published to a static host such as GitHub Pages. Follow the host's setup and
access requirements. The resulting site may be public, so publish sample data
only. This prototype is not a secure storage solution for financial records.

The red timeline window initially selects the latest 30 days (or all available
days if fewer) and selects an inclusive start and end date. Drag its
middle to move it, or drag its upper-left and lower-right handles to resize it.
The date fields also set the endpoints; focus a handle and use the arrow keys
to change it by one day, or focus the window and use left/right to move it.
Use the calendar arrows or drag its background to pan. Zoom with + and -; when
the background is focused, scrolling also zooms. Zooming and panning never
change the selected dates. A dashed edge and the scale status indicate when
some or all of the selection is outside the visible calendar. "Back to today"
moves the range to end on the device's local date, retaining its duration when
possible.
The fictional sample begins on 1 September 2026; if the device date is earlier,
the sample values are unavailable. The timeline extends 20 years beyond the
device's local date; its purple background and values indicate future scenarios.

Balances use values through the end of the selected range. Savings use the
latest fictional snapshot on or before that date
(1 September, 1 October, and 30 November 2026). Investments have only one
snapshot, on 30 November 2026. A prior value is unavailable rather than guessed;
later values are labelled with their snapshot date and may be stale. Assets and
net worth are unavailable if any required component is missing. Historical charts
use these same snapshots and dated tracker entries. Lines between observed
points do not establish intermediate valuations.

## Forecast scenarios

Open the savings, investments or loan cards, or expand the construction tracker,
to adjust the fictional assumptions and select Apply. Controls are available
even in a read-only timeline view. Assumptions reset on refresh. Each breakdown
shows observed sample data in green and projected monthly steps in dashed purple;
the vertical marker is the selected range end. Investment history has just one
sample point. The latest savings and investment snapshots are carried forward
to today as the starting balances and may be stale.

The scenario advances on monthly anniversaries of today (short months use their
last day). Until the next anniversary, the previous monthly values are displayed.
Savings earn the assumed annual rate divided by 12, then monthly income is added
and living costs, actual forecast loan payments, investment contributions and
construction spending are deducted. Investment growth is applied before the
contribution. Investment returns are an assumption, not an observed trend; rates
may be negative. Amounts are rounded to paise each month; most totals are
displayed rounded to whole rupees, while EMI and loan interest show paise.

Loan interest is the assumed nominal annual rate divided by 12. The EMI can be
calculated from the starting balance, rate and remaining tenure, or entered
manually, with an additional recurring prepayment. The final payment is capped
at the outstanding amount plus interest. Closure comparisons are hypothetical,
assume all payments can be funded and ignore fees, rate changes and lender
rules; they are not affordability advice. Historical sample repayments are
principal only and do not model interest.

Construction defaults to the sum of entries in the latest 90 days divided by
three; at least two different entry dates are required or a manual monthly
amount must be selected. The completion date is adjustable in monthly
anniversary steps relative to today, so those dates move when the day changes.
The adjustable forecast budget does not change the recorded sample budget or
today's alert rule. Spending continues until completion even if it exceeds the
scenario budget. The projected comparison shows the total and amount under or
over budget; construction property value is not included in net worth.

Negative scenario cash is a funding shortfall, not cash or assumed borrowing.
The largest cumulative shortfall is shown, and projected total assets and net
worth remain unavailable after any funding gap, even if later income covers it.
Other projected values after a gap assume unmodelled funding and are labelled
accordingly. No future transactions are inserted into the activity or tracker
tables. These simplified calculations are illustrations, not financial advice.
Fees, taxes, inflation, real-world payment timing and uncertainty are not
modelled.

Loan and construction starting amounts are dated 1 September 2026. Cumulative
balances and progress are calculated through the range end; the separate period
totals, tracker entries, and recent activity cover both range endpoints.
Tracker entries also
appear in recent activity, but are not bank transactions. The separate sample
activity is not used to calculate savings snapshots. Transaction filters run
entirely in the browser and do not save changes.

The home loan and construction trackers in `trackers.js` allow adding and
removing fictional entries and changing in-page alert thresholds. Changes exist
only in memory and reset on refresh. Historical savings snapshots are independent
of recorded loan and construction entries; only future scenario flows are
integrated. Alerts appear only on the page, not as background or phone
notifications.

Alert settings let you preview email and SMS choices for each sample tracker.
They collect no contact details, send no messages, and reset on refresh. The
rule status and thresholds reflect today's tracker settings, regardless of the
timeline selection. Moving the timeline or changing assumptions never creates notifications.
Historical and future views are read-only for records: return to today to add or remove tracker entries or change
alert settings. Entries, including assistant-confirmed entries, must be dated
between the sample start and today.
The in-app bell counts unread demo notifications whenever a tracker condition
changes from not met to met. Marking them read changes only the in-memory
preview; notifications reset on refresh and do not arrive while the page is
closed.

The app-wide voice assistant can propose additions to either sample tracker.
Open it from the floating button, tap the microphone, and review or complete
the preview before confirming. Try "Add 5000 rupees for cement to construction
today." It does not support editing, deleting, or changing alerts by voice.

The microphone uses the browser's speech-recognition service, which may send
audio to a provider. Use fictional data only. Browser support and microphone
permissions vary; a secure HTTPS origin is typically required on phones.
Unrecognized or ambiguous fields must be entered manually. This application
does not save audio or transcripts, although the browser's speech provider may
process or retain them under its own terms.

To run the dependency-free model tests with Node.js, use
`node --test forecast-model.test.js`.
