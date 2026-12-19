// Demonstration invoices for the MOCK payment adapter. Fixture data only:
// invented organizations, .example addresses, no real client data. The
// BG-2027-0001 entry mirrors the kit's sample invoice
// (documents/invoice/sample-invoice.json) so the pay page, the printed
// invoice, and the tests all describe the same bill.
export const FIXTURE_INVOICES = [
  {
    number: "BG-2027-0001",
    customer: "Badger Supports",
    billingEmail: "billing@badgersupports.example",
    currency: "USD",
    status: "open",
    period: "1–31 January 2027",
    due: "31 January 2027",
    lines: [
      { description: "Public website", detail: "Monthly subscription", amount: 100 },
      { description: "Connect Intranet", detail: "Monthly subscription", amount: 100 },
      { description: "Supporter Platform", detail: "Monthly subscription", amount: 100 },
      { description: "Administration", detail: "Accounts, access, settings", amount: 25 },
      { description: "Apps Script tools", detail: "Workbook, identity, and policy sync", amount: 30 },
      { description: "Backups and recovery", detail: "Scheduled backups, tested recovery", amount: 20 },
    ],
    oneTime: [
      { description: "Setup fee — January", detail: "One-time — waived", amount: 0 },
    ],
    total: 375,
  },
  {
    number: "BG-2026-0012",
    customer: "Badger Supports",
    billingEmail: "billing@badgersupports.example",
    currency: "USD",
    status: "paid",
    period: "1–31 December 2026",
    due: "30 January 2027",
    lines: [
      { description: "Public website", detail: "Monthly subscription", amount: 100 },
      { description: "Connect Intranet", detail: "Monthly subscription", amount: 100 },
      { description: "Supporter Platform", detail: "Monthly subscription", amount: 100 },
      { description: "Administration", detail: "Accounts, access, settings", amount: 25 },
      { description: "Apps Script tools", detail: "Workbook, identity, and policy sync", amount: 30 },
      { description: "Backups and recovery", detail: "Scheduled backups, tested recovery", amount: 20 },
    ],
    oneTime: [],
    total: 375,
  },
  {
    number: "BG-2026-0007",
    customer: "Lakeshore Community Choir",
    billingEmail: "billing@lakeshorechoir.example",
    currency: "USD",
    status: "paid",
    period: "1–31 December 2026",
    due: "31 December 2026",
    lines: [
      { description: "Public website", detail: "Monthly subscription", amount: 150 },
      { description: "Administration", detail: "Accounts, access, settings", amount: 25 },
    ],
    oneTime: [],
    total: 175,
  },
  {
    number: "BG-2026-0011",
    customer: "Lakeshore Student Union",
    billingEmail: "billing@lakeshorestudentunion.example",
    currency: "USD",
    status: "open",
    period: "1–31 December 2026",
    due: "31 December 2026",
    lines: [
      { description: "Public website", detail: "Monthly subscription", amount: 150 },
      { description: "Connect Intranet", detail: "Monthly subscription", amount: 100 },
    ],
    oneTime: [],
    total: 250,
  },
];
