# Fixed model status history grid

## Goal

Make the public `/model-status` history comparable across time ranges while keeping each model row at 72 cells. The user approved this design and implementation in the conversation.

## Requirements

- Preserve the 6h, 24h, 72h and 30d choices; default to 24h.
- Display 72 cells for every model, with respective durations of 5m, 20m, 1h and 10h. Show the selected range and cell duration.
- Use one shared rolling time window for all models, oldest on the left. Fill intervals without recorded checks with gray cells.
- Distinguish current status from historical aggregation: green means successful checks, yellow means slow checks or mixed success/failure, red means all recorded checks failed, gray means no usable checks.
- Show complete interval timestamps and check counts in cell descriptions. Keep the existing Chinese/English site language behavior.
- Preserve history API behavior for consumers that do not request the fixed grid.

## Acceptance Criteria

- Every supported range renders 72 cells per model, including models without history.
- Cells cover exactly the selected rolling range and share boundaries across rows.
- Boundary checks appear once; checks outside the selected window do not affect status or success rate.
- Mixed failures remain visible without labeling the whole interval as an outage.
- Range changes never label data from a previous range as the newly selected range.
- Focused backend and UI regressions, site type checking, lint and production build pass; commit and push the changes.

## Scope

Modify the public site component/API types and existing in-memory aggregation. Database models, queries, migrations, probe scheduling, billing, the console status page and deployment are outside this task.
