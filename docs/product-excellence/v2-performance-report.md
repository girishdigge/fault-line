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

## NX-T3 neighbourhood summary and group-page round trips

`GET /api/explore/neighbourhood?id=…` and `GET /api/explore/group?id=…&sig=…&limit=50`, same method as above (median of 5 after one warm-up request). A neighbourhood request runs the node lookup, the generic summary, one facet summary per faceted bucket type, and one page query per inline bucket. "Templates" is the length of `provenance.template`.

| Request | Result | Median of 5 (ms) |
|---|---|---|
| neighbourhood n898 (North Cove) | 9 buckets, 7 inline nodes, 6 groups, 0 deferred / 5 templates | 23.6 |
| neighbourhood n889 (Hospira) | 10 buckets, 2 inline nodes, 8 groups, 0 deferred / 4 templates | 16.1 |
| neighbourhood n950 (Apotheca) | 33 buckets, 15 inline nodes, 9 groups, 18 deferred / 5 templates | 16.3 |
| neighbourhood n888 (GLAND PHARMA) | 27 buckets, 23 inline nodes, 1 group, 18 deferred / 5 templates | 13.7 |
| neighbourhood n1146 (Pharma Nobis) | 25 buckets, 24 inline nodes, 0 groups, 1 deferred / 5 templates | 16.4 |
| neighbourhood n33719 (Ingredient) | 1 bucket (627), 1 group / 2 templates | 4.1 |
| neighbourhood n5673 (LabelVersion) | 4 buckets, 2 inline nodes, 2 groups / 4 templates | 6.0 |
| neighbourhood n7431 (Product) | 7 buckets, 11 inline nodes / 5 templates | 4.8 |
| group n898 Baxter manufacture, offset 0, limit 50 | 50 of 165 | 16.2 |
| group n898 Baxter manufacture, offset 150, limit 50 | 15 of 165 | 13.9 |
| group n33719 CONTAINS, limit 50 | 50 of 627 | 11.2 |
