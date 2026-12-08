// Migration 001 (proposed for Stage 7 packaging; spiked on a scratch copy only).
// Additive: adds sourced date context to the Helene event. Changes no existing property, node or relationship.
// Sources: Baxter press release 2024-09-29 as reported by AHA Special Bulletin 2024-10-02;
//          CDC HAN 00518 (2024-10-12) "over several days in late September 2024";
//          Baxter final update 2025-05-13 (return to pre-hurricane production announced Feb 2025).
MATCH (e:Event {eid_s:'E-HELENE-2024'})
SET e.impact_period = 'late September 2024',
    e.impact_source = 'CDC HAN 00518 (2024-10-12); Baxter Hurricane Helene summary (2025-05-13)',
    e.closure_announced = date('2024-09-29'),
    e.closure_source = 'Baxter press release 2024-09-29, reported in AHA Special Bulletin 2024-10-02',
    e.production_restored_announced = '2025-02 (Baxter update 2025-02-17, per Baxter summary 2025-05-13)',
    e.snapshot_cutoff = e.asof_date,
    e.snapshot_rule = 'Label version in force = highest version with DailyMed publish date on or before snapshot_cutoff',
    e.date_note = 'date is the Stage 5B storm reference date and is not sourced to the day; it is not a site-disruption date. Use closure_announced for the disruption announcement and snapshot_cutoff for the label snapshot.'
RETURN e.eid_s AS eid, toString(e.date) AS date, toString(e.snapshot_cutoff) AS snapshot_cutoff, toString(e.closure_announced) AS closure_announced;
