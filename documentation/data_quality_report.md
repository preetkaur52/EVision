# EVision data-quality report

Inspection date: 30 November 2026.

The raw files were read only. Nothing in `data/raw/` was edited, renamed, or repaired on disk.

Inspection used Python 3.14. The ACN file was parsed in memory after a temporary closing `]` and `}` were added, because the stored file is unfinished JSON. Those extra characters were not written back.

## Files inspected

| File on disk | Size | Role in EVision |
|---|---:|---|
| `data/raw/acn_caltech.json.json` | 9,054,991 bytes | Caltech charging sessions |
| `data/raw/india_charging_stations.csv` | 6,125,746 bytes | Indian charging-station locations |

The ACN download is named `acn_caltech.json.json` (the `.json` extension is repeated). There is no file named `acn_caltech.json`.

## Dataset A — Caltech ACN sessions

### Structure

The file is one JSON object with two keys:

- `_meta`: describes the query that produced the download.
- `_items`: a list of charging-session objects.

`_meta` contains:

| Field | Value |
|---|---|
| `site` | `caltech` |
| `start` | `Tue, 01 May 2018 19:41:00 GMT` |
| `end` | `Mon, 30 Nov 2026 19:45:00 GMT` |
| `min_kWh` | `null` |

The stored file is not valid JSON. It stops after session object 14,999, ends with a comma, and never closes the list or the outer object. Python cannot load it until those endings are added in memory.

That means this is a partial download. `_meta.end` is the end of the requested window, 30 November 2026. The last complete session connects on 1 January 2019. Sessions after that date are absent. Results from this file describe Caltech only from May 2018 through 1 January 2019.

### How many sessions

Complete session objects recovered: **14,999**.

Every session has the same 13 fields:

`_id`, `clusterID`, `connectionTime`, `disconnectTime`, `doneChargingTime`, `kWhDelivered`, `sessionID`, `siteID`, `spaceID`, `stationID`, `timezone`, `userID`, `userInputs`.

### Fields

| Field | Empty or null | Stored type | Meaning |
|---|---:|---|---|
| `_id` | 0 | text | Database id. 14,999 unique values. |
| `sessionID` | 0 | text | Session id. 14,999 unique values. |
| `stationID` | 0 | text | Charger id. 54 distinct chargers. |
| `spaceID` | 0 | text | Parking-space id. 54 distinct spaces, one space per station. |
| `siteID` | 0 | text or number | Site code. See the encoding warning below. |
| `clusterID` | 0 | text or number | Charger-cluster code. Same encoding warning. |
| `timezone` | 0 | text | `America/Los_Angeles` on all 14,999 rows. |
| `connectionTime` | 0 | text | When the vehicle was plugged in. |
| `disconnectTime` | 0 | text | When the vehicle was unplugged. |
| `doneChargingTime` | 7 | text | When energy delivery stopped. Null on 7 sessions. |
| `kWhDelivered` | 0 | number | Energy delivered, in kilowatt-hours. |
| `userID` | 12,503 | text when present | User id on the session. Missing for 83.4% of sessions. |
| `userInputs` | 12,503 | list when present | Driver-entered requests. Missing on the same 12,503 sessions. |

`userInputs` is present on 2,496 sessions and contains 3,890 individual request records. A session can contain more than one request. The largest list has 27 records. Each request has these fields, and none of those inner fields is null:

`userID` (number), `kWhRequested`, `milesRequested`, `WhPerMile`, `minutesAvailable`, `modifiedAt`, `requestedDeparture`, `paymentRequired` (true/false).

The session-level `userID` is text. The `userID` inside `userInputs` is a number. On all 2,496 sessions that have inputs, those two ids do not match. They are different identifiers and must not be treated as the same person key without further documentation.

### Timestamps and timezone

Every present timestamp uses the same text format, for example:

`Tue, 01 May 2018 19:41:01 GMT`

This is an RFC 1123 date. The suffix `GMT` means the clock time is UTC, not California local time. All 44,990 present timestamp strings end in `GMT`, and all of them parse. The only missing timestamps are the 7 null `doneChargingTime` values.

The separate `timezone` field says the site is in `America/Los_Angeles`. Local hour is therefore UTC minus 7 hours during Pacific Daylight Time, and UTC minus 8 hours during Pacific Standard Time. For this file the change is 4 November 2018 at 09:00 UTC.

`sessionID` also contains a timestamp, with microseconds, for example `2018-05-01 19:41:01.364275`. That embedded clock matches `connectionTime` to within one second on 14,998 sessions:

- 7,624 match exactly.
- 7,372 are one second earlier in `sessionID`.
- 2 are one second later.
- 1 session differs by 1,967 seconds.

On 14,831 sessions, `connectionTime` is the embedded timestamp rounded to the nearest second. Most of the remaining one-second differences are values just above half a second that were truncated instead of rounded. The single 1,967-second case is a genuine mismatch.

Observed time range:

| Event | Earliest | Latest |
|---|---|---|
| Connection | 2018-05-01 19:41:01 UTC | 2019-01-01 19:18:53 UTC |
| Disconnect | 2018-05-01 23:56:31 UTC | 2019-01-02 02:39:32 UTC |
| Done charging | 2018-05-01 20:58:34 UTC | 2019-01-01 20:16:10 UTC |

No disconnect time is earlier than its connection time. No session has equal connection and disconnect times.

Other time checks:

- `doneChargingTime` is after `disconnectTime` on 761 sessions. Every one of those gaps is 1–60 seconds (median 58 seconds).
- `doneChargingTime` is before `connectionTime` on 18 sessions. The largest gap is 2,482 seconds, about 41 minutes.
- Plugged-in duration ranges from 0.09 hours to 245.27 hours. 152 sessions last more than 24 hours, 51 last more than 48 hours, and 1 lasts more than 7 days.

### Energy, ids, and site encoding

`kWhDelivered` is present for every session. Minimum 0.501, maximum 69.373. There are no negative values and no zeros. `_meta.min_kWh` is null, so the file does not declare an energy filter.

Duplicate checks:

- Duplicate `sessionID`: 0.
- Duplicate `_id`: 0.
- Duplicate pair of `stationID` + `connectionTime`: 0.

`siteID` uses two encodings of one site:

- text `"0002"` on 12,918 sessions
- number `2` on 2,081 sessions

`clusterID` does the same:

- text `"0039"` on 12,918 sessions
- number `39` on 2,081 sessions

The number encoding first appears at session index 10,385, on 1 October 2018, and the two encodings are mixed after that. Grouping on the raw value would create two fake sites. A later cleaning step should turn both into one site code.

There are 54 stations. Session counts per station range from 4 to 702.

### Can this file support hourly demand?

Yes, for this partial Caltech extract.

Hourly demand can be defined as the number of sessions whose `connectionTime` falls in a clock hour. The needed fields exist: a parseable connection time, a station id, and one known site timezone. Using America/Los_Angeles, sessions start in 4,035 distinct hours. Among those occupied hours, the smallest count is 1, the largest is 30, and the mean is 3.717. Hours with zero sessions are not included in that mean.

The same timestamps can also support an occupancy version: count sessions whose connection-to-disconnect interval overlaps an hour. `kWhDelivered` can be summed by hour, with the understanding that the energy was delivered across the whole plugged-in interval, not necessarily inside the connection hour.

Limits that must stay attached to any later model:

- One site, Caltech, not India and not a national sample.
- History in this file ends on 1 January 2019 even though the query asked for data through 30 November 2026.
- 54 chargers only.
- User id is missing for most sessions, so user-level prediction is not supported.
- Very long sessions and the 18 impossible done-charging times need a cleaning rule before occupancy hours are calculated.

## Dataset B — Indian charging stations

### Structure and size

`india_charging_stations.csv` is a comma-separated file with a header and **28,553** data rows. It has no byte-order mark. Quoted commas inside addresses are handled correctly by a normal CSV reader. Every row has the same 22 columns:

`name`, `operator`, `network`, `state`, `district`, `city`, `address`, `postcode`, `lat`, `lng`, `connectors`, `max_power_kw`, `ac_points`, `dc_points`, `n_points`, `access`, `pricing`, `phone`, `url`, `sources`, `n_sources`, `last_updated`.

This is a directory of charging locations. It has station coordinates, operator names, connector text, and power. It has no charging-session id, no plug-in time, no energy delivered, and no hourly usage. It cannot train a demand model. It can support a map, a coverage-gap analysis, and a description of installed power where those fields are filled.

### Missing values

| Column | Blank rows | Share of 28,553 |
|---|---:|---:|
| `url` | 28,553 | 100% |
| `phone` | 28,490 | 99.8% |
| `postcode` | 18,377 | 64.4% |
| `last_updated` | 16,778 | 58.8% |
| `pricing` | 15,308 | 53.6% |
| `max_power_kw` | 14,600 | 51.1% |
| `connectors` | 14,180 | 49.7% |
| `n_points` | 14,154 | 49.6% |
| `dc_points` | 12,682 | 44.4% |
| `ac_points` | 12,460 | 43.6% |
| `city` | 9,355 | 32.8% |
| `address` | 6,039 | 21.2% |
| `access` | 3,894 | 13.6% |
| `network` | 3,351 | 11.7% |
| `operator` | 356 | 1.2% |
| `district` | 235 | 0.8% |
| `name` | 203 | 0.7% |
| `state` | 7 | 0.02% |
| `lat`, `lng`, `sources`, `n_sources` | 0 | 0% |

`sources` is present on every row. `n_sources` is an integer from 1 to 6: 13,696 rows have one source, 12,667 have two, and the rest have three to six.

Where `last_updated` is present, it parses as an ISO-8601 UTC timestamp such as `2026-11-14T16:55:06.332Z`. That is the record's update time, not a charging session.

### Coordinates

All 28,553 rows have numeric latitude and longitude.

| Check | Result |
|---|---|
| Latitude range | 8.0838011 to 34.5242206 |
| Longitude range | 68.8429 to 96.4921809 |
| Outside the world range (latitude −90 to 90, longitude −180 to 180) | 0 |
| Outside an India window of latitude 6.0–37.2 and longitude 68.0–97.5 | 0 |

The India window includes the mainland, Ladakh, the Andaman and Nicobar Islands, and Lakshadweep. A coordinate inside that window still does not prove that the pin sits on the correct street.

### Duplicate stations

| Check | Groups with a duplicate | Extra rows |
|---|---:|---:|
| Entire row identical | 2 | 2 |
| Same `name`, `address`, latitude, and longitude | 2 | 2 |
| Same latitude and longitude | 57 | 57 |

Both exact pairs appear twice and nowhere more than twice. Their names are `Zamooria` and `E-Smart electricals and Lighting`.

The 57 coordinate pairs are also pairs, not larger clusters. Two of them are the exact duplicate rows. The other 55 share a point but differ in name, operator, or address. Several examples are the same Ather location listed twice under slightly different names, such as `Ather EC - Tikamgarh` and `Ather Tikamgarh` at latitude 24.781532, longitude 78.83304.

### State names

37 state or union-territory names are non-blank. The largest counts are Maharashtra 4,014, Karnataka 2,735, Tamil Nadu 2,596, Uttar Pradesh 2,402, and Gujarat 1,924.

Some names need a later standardisation rule. They are real values in the file, not coordinates errors:

- `Arunanchal Pradesh` (56 rows) beside the usual spelling Arunachal Pradesh.
- `Tamilnadu` (1 row) beside `Tamil Nadu` (2,596).
- `Dadara & Nagar Havelli` (9), `Daman & Diu` (12), and `Dadra and Nagar Haveli and Daman and Diu` (2) are split or misspelled forms of one union territory.
- `Andaman & Nicobar Island` uses the singular word `Island`.

### Power and connectors

`max_power_kw`, when present, is numeric. Minimum 0.69 kW, maximum 375.0 kW. No negative or zero values were found. The most common recorded values are 30.0 kW (4,204 rows), 60.0 kW (2,689), 3.3 kW (2,559), and 7.4 kW (1,105).

Connector text uses two patterns, sometimes on the same row:

- `CCS2@30kW`
- `CCS2@60kWx2` (type, power, and a count)

Of the 14,373 rows with connector text, 9,208 use only the first pattern, 4,394 use only the `xCount` pattern, and 256 mix them. 522 rows include at least one token with no power number, such as `Unknownx1` or `Type2x1`.

Token counts, not station counts, for the parsed connector names:

| Connector text | Tokens |
|---|---:|
| CCS2 | 9,974 |
| Type2 | 3,110 |
| 3-pin/15A | 3,007 |
| Bharat AC-001 | 508 |
| Type6 | 451 |
| CHAdeMO | 364 |
| GB/T | 281 |
| Unknown | 259 |
| Others | 157 |
| others | 75 |
| Bharat DC-001 | 59 |
| IEC-60309 | 42 |
| Type1 | 15 |
| Type M | 8 |
| Industrial Socket | 4 |
| IEC-AC | 1 |
| Three Phase 5-Pin (AS/NZ 3123) | 1 |
| Blue Commando (2P+E) | 1 |

`Others` and `others` are separate spellings. `Type6` and the two Australian socket names are unusual for an India-only directory and should be kept visible rather than silently relabelled.

Rows with both connector text and `max_power_kw`: 13,952. On 588 of those rows, the largest kW written in the connector text differs from `max_power_kw`. 421 rows have connector text but no `max_power_kw`. 1 row has power but no connector text.

`ac_points`, `dc_points`, and `n_points` are integers wherever they are filled. On 940 rows all three are filled and `ac_points + dc_points` does not equal `n_points`. The difference is not a single repeated offset, so those three columns need a check before they are used as the number of plugs.

### Access field

`access` is not in one consistent form:

| Form | Rows | Example as stored |
|---|---:|---|
| A pipe between every character | 13,915 | `P\|u\|b\|l\|i\|c` |
| Plain number | 10,720 | `10` (10,628 rows), `20` (92 rows) |
| Blank | 3,894 | |
| Two codes joined by a pipe | 24 | `20\|10` (16), `10\|20` (8) |

The character-pipe form is limited to `access`. Removing those pipes turns `P|u|b|l|i|c` into `Public`. The same treatment must not be applied to `20|10`, because those pipes separate two codes rather than two letters. This report does not assign a meaning to codes `10` and `20`; the file does not define them.

## What each dataset can be used for

| Question | ACN Caltech file | India stations file |
|---|---|---|
| Hourly session demand | Yes, for Caltech, May 2018–1 January 2019 | No session times are present |
| Energy delivered | Yes, `kWhDelivered` | No |
| Train a demand model | Only on this Caltech history, after cleaning | No. There is no demand label |
| Map existing stations | 54 Caltech chargers, no latitude in this file | Yes, 28,553 coordinates |
| Coverage gaps in India | No | Yes, as a geographic analysis |
| Claim India utilisation or forecast accuracy | No | No |

## Cleaning implications for the next phase

These are observations, not cleaning code.

1. Repair or re-download the ACN file before a Spark job depends on it. The current file is truncated JSON and ends on 1 January 2019.
2. Parse ACN timestamps as UTC, then convert to `America/Los_Angeles` for local hours.
3. Normalise `siteID` `2` / `"0002"` and `clusterID` `39` / `"0039"`.
4. Decide how to treat 152 sessions longer than 24 hours and 18 sessions whose done-charging time is before connection.
5. For India, build the map from `lat` and `lng`, and decide a duplicate rule for the 57 shared coordinates.
6. Do not fill Indian demand, utilisation, or model scores from this CSV. Those values are not in the file.
