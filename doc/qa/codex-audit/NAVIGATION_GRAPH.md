# Observed navigation graph

This is the browser-observed portion of the site graph. The static route registry contains 111 page patterns; edges below are only actions performed or links seen in live UI.

```mermaid
flowchart LR
  Login -->|Quick Demo Persona Switcher| Dashboard
  Dashboard -->|Manage Event| EventWorkspace
  Dashboard -->|View Pass: incorrect target| EventWorkspace
  EventWorkspace -->|AI Copilot exposed| Chat
  Dashboard -->|Sidebar Approvals, admin| Approvals
  Dashboard -->|Sidebar University Budgets, finance| Budgets
  Dashboard -->|My Tickets| Tickets
  Login -->|Public Website| Home
  Home -->|Get Started| Register
  Home -->|Discover| Discover
  PostEvent -->|Settle: visible to Student| Reconciliation
  Reconciliation -->|Create Settlement Draft: enabled for Student| DraftAction
  Tickets -->|Show QR Pass| QRPass
  Tickets -->|Full Ticket| TicketDetail
  TicketDetail -->|Back to Tickets| Tickets
  Tickets -->|View Registrations| Registrations
  Registrations -->|View Ticket: generic list| Tickets
```

`View Pass` and the registration-table `View Ticket` action should resolve to an owned ticket pass or an explicit no-ticket state. The mobile sidebar edge from the menu button is broken at 390px. Student access to a draft settlement control is browser-confirmed; the corresponding API role-check gap is source-confirmed, but no unauthorized mutation was attempted.
