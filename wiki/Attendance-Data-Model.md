# Attendance data model

Each subject has a `records` object keyed by `YYYY-MM-DD`. Each date maps to an array of marks:

```json
{
  "2026-12-02": ["present", "absent", "present"]
}
```

Repeated marks represent repeated classes on the same date. Adding a mark appends to the array. The day editor can change or remove one array item, while **Clear this day** removes the complete date entry.

Subject-level `basePresent` and `baseTotal` values represent historical totals entered separately from dated records. Attendance totals combine those base values with all dated marks.
