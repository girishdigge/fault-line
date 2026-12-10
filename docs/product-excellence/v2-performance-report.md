# Fault Line V2 performance report

Measurements are appended per task. Method: the real explorer routes on the packaged read-only store, served on a loopback port; each figure is the median of 5 HTTP round trips (client `fetch` to parsed JSON body), run in one process after the store was open. Node 26.13.1, Relate 1.5.0.

## NX-T2 search round trips

`GET /api/explore/search?q=…`. Each returned entity type costs one search query and one batched preview query (NX-D§3).

| q | Result | Median of 5 (ms) |
|---|---|---|
| `059140764` (DUNS) | 1 hit / 3 templates | 8.3 |
| `1025114` (FEI) | 1 hit / 2 templates | 5.9 |
| `0338-0049` (product NDC) | 1 hit / 2 templates | 12.2 |
| `0006-4175-88` (package NDC) | 1 hit / 2 templates | 1.4 |
| `000886ff-2ed7-4dbb-af17-78bf96d10c1f` (set ID) | 1 hit / 2 templates | 4.1 |
| `000886ff-2ed7-4dbb-af17-78bf96d10c1f@2` (label version) | 1 hit / 2 templates | 2.5 |
| `north cove` (text) | 1 hit / 5 templates | 15.7 |
| `fenwal` (text) | 2 hits / 6 templates | 17.3 |
| `baxter` (text, 3 types, truncated) | 12 hits / 7 templates | 28.3 |

"Templates" is the length of `provenance.template` (search templates that ran, plus preview templates that returned).
