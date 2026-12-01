# Catalog spec collection – runbook

This folder is the work queue and output for filling the Zobel.Audio catalog with
real specs. Scheduled runs follow this file. **The engine owns every number, so a
wrong number is worse than a missing one: never guess.**

Branch: `catalog/spec-collection` (never commit to `main`). Owner: Zoltan.

## Files

| File | What it is |
|---|---|
| `brands.csv` | Brands in work order (`brand_rank`), and whether each brand's lineup is verified. |
| `devices.csv` | One row per model: the master queue. Sorted by brand rank, then popularity. |
| `specs/<brand-slug>/<id>.json` | One record per model, in the `staged_components` shape (see below). |
| `validate.mjs` | `node catalog/validate.mjs` checks every record against `src/types.ts` and plausible ranges. |
| `RUNLOG.md` | One short entry per run: what was done, what got stuck. Append, newest at top. |

`devices.csv` columns that runs update: `lineup_status` (`verified` / `to_verify` /
`discontinued` / `added`), `spec_status` (`todo` → `collected` → `checked`, or
`needs_review` / `skipped`), `spec_file`, `last_run` (ISO date), `notes`.

## Every run does three phases, in this order

Before starting: `git pull`. After each phase: run the validator, update
`devices.csv`, commit with a clear message, push. Keep each run to roughly
**3 brands of lineup checks, 15 records collected, 15 records checked** – stop
early rather than rush.

### Phase 1 – Lineup check (next `to_verify` brands by `brand_rank`, max 3)

1. Find the brand's official product pages (or a current distributor price list).
2. For each `to_verify` row: confirm the exact current model name → `verified`;
   if no longer sold → `discontinued` (keep the row, add the successor).
3. Add missing current models in scope as new rows with `lineup_status=added`,
   **including flagships with no price cap**. In scope: integrated, pre, power,
   DAC, streamer/CD, phono stage, headphone amp, passive speakers, wired
   headphones/IEMs, turntables (with factory cartridge). Out of scope: active or
   wireless speakers, AV receivers, subwoofers, wireless headphones,
   custom-install amps, cables, accessories.
4. Fill `price_listed` with the price and currency as published, and put the
   source URL in `notes`. Mark the brand `verified` in `brands.csv`.
5. New row ids: `<brand-slug>-<model-slug>`, lowercase, hyphens only.

### Phase 2 – Spec collection (next `todo` rows whose `lineup_status` is verified/added)

Take rows in `devices.csv` order. For each model, build the record:

1. **Sources, best first**: bench measurements (Audio Science Review,
   Stereophile measurements sidebar, SoundStage! / NRC, Erin's Audio Corner,
   Audioholics, Hi-Fi News lab reports; headphones: ASR, Rtings, Crinacle/squig)
   → manufacturer spec sheet / manual PDF → reputable retailer copy of the
   manufacturer specs. Never forum guesses.
2. **Confidence per field** (`field_meta`): `measured` = from a bench
   measurement; `rated` = manufacturer figure; `derived` = calculated from other
   sourced fields with the engine's own maths (`src/units.ts`), and the
   `source` must state the calculation; `estimated_typical` = only where the
   field can't be published (see conventions) and `status` must be `verify`.
   Never write `model_knowledge` values.
3. If measured and rated disagree, keep the measured value and note the rated
   one in `notes`. If two sources agree, set `"corroborated": true`.
4. Anything not found: leave the field `null` and list it in `missing_fields`
   (`{"portType":"inputs","index":0,"field":"minImpedanceOhm"}`).
5. Variants with different electrical specs (e.g. DT 770 Pro 32/80/250 Ω) get
   one record each; add the extra rows to `devices.csv`.
6. Save as `specs/<brand-slug>/<id>.json`, run the validator on it, fix every
   ERROR, then set `spec_status=collected`, `spec_file`, `last_run`.
7. If a model has essentially no published electrical data, set
   `spec_status=needs_review` with a one-line reason instead of a thin record.

### Phase 3 – Check (rows with `spec_status=collected` from an EARLIER run)

The checker must not check records collected in the same run. For each:

1. Re-open every cited source and confirm each value and its unit against it.
2. Look specifically for unit mix-ups: dB/mW vs dB/V; dB/W vs dB/2.83 V (they
   differ at 4 Ω); Vrms vs Vpp; W per channel vs total; mV for MM vs MC;
   kΩ vs Ω.
3. Run the validator; review every WARN.
4. All good → `spec_status=checked`. Any wrong value → fix it with a note in
   `notes` and set `checked`. Doubtful and can't be settled → `needs_review`
   with the reason.

## Record format

Same shape as the `staged_components` table (`db/admin-schema.sql`), so records
can be imported into the admin review queue. Ports follow `src/types.ts`
exactly. Example: `specs/kef/kef-ls50-meta.json`.

```json
{
  "id": "kef-ls50-meta", "name": "LS50 Meta", "category": "speaker", "manufacturer": "KEF",
  "specs": { "inputs": [ { "domain": "speaker", "connector": "speaker_binding", "balanced": false,
      "specs": { "kind": "speaker_load", "nominalImpedanceOhm": 8, "minImpedanceOhm": 3.5,
                 "sensitivityDb_2_83V_1m": 85, "powerHandlingW": 100 } } ], "outputs": [] },
  "field_meta": { "inputs.0.minImpedanceOhm": { "source": "https://…", "confidence": "rated", "status": "filled" } },
  "missing_fields": [], "sources": ["https://…"], "notes": "…"
}
```

## Conventions per category

- **Every physical input/output gets its own port** (RCA and XLR separately,
  each digital input type separately). Line-level ports carry the line specs;
  a balanced port uses `"balanced": true`.
- **Speakers**: one `speaker_load` input. Sensitivity must be at 2.83 V/1 m; if
  only 1 W/1 m is given, convert with `src/units.ts` and mark `derived`.
  If no power handling is published, use the top of the recommended amplifier
  range as `estimated_typical` / `verify`.
- **Amplifiers (integrated/power/tube)**: `speaker_out` with `powerW` for every
  load the maker rates (8, 4, 2 Ω); `outputImpedanceOhm` from the damping
  factor (8 / DF) → `derived`; gain from input sensitivity and rated power →
  `derived`. Integrateds also get a `line_in` per input (and `phono_in` if they
  have a phono stage), and `headphone_out` if they have a headphone jack.
- **DACs / streamers**: `digital_in`/`digital_out` per interface; `line_out`
  per analogue output; fill the `dac` section (dynamic range, THD+N, chipset)
  where published or measured.
- **Headphones/IEMs**: one `headphone_load`; store sensitivity with its unit
  exactly as published.
- **Turntables**: `phono_out` with the factory cartridge's data (type, output
  mV, recommended load). With a built-in phono stage, add a `line_out` too.
- **Phono stages**: category `preamp`, `phono_in` per cartridge type, `line_out`.

## RUNLOG entry template

```
## 2026-12-02 03:00 (Asia/Shanghai)
- Lineup: KEF verified (+4 added incl. Reference 3 Meta, Blade Two Meta)
- Collected: 15 (kef-q1-meta … kef-r11-meta); needs_review: 1 (reason)
- Checked: 12 OK, 2 fixed (unit), 1 needs_review
- Validator: 0 errors, 3 warnings
```
