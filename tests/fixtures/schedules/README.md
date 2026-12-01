# Synthetic schedule OCR corpus

30 deterministic images, ten layout families (table, agenda, cards, spreadsheet, tickets, shifts, planner, notebook, mobile, timeline) in three themes. All people/content are synthetic. The corresponding HTML is the reproducible source; `manifest.json` is the expected title/date/start/duration for each image.

From repository root with Node 22+:

```sh
npm ci --prefix tests
npm ci --prefix desktop
node tests/generate-schedule-images.cjs
node tests/verify-schedule-images.cjs
```

The benchmark performs real offline Tesseract English/Vietnamese OCR, spatial reconstruction and Fri's local parser. It does not substitute expected records for OCR output. Results go to ignored `test-results/schedule-images/results.json`. Acceptance: exact equality, four events per image, no extra or missing events.

The corpus uses typed English titles and explicit ISO dates in February 2030. It does not establish accuracy for handwriting, blurry photographs, rotated tables, ambiguous locale dates or Vietnamese weekday-only timetables. Those need separate samples and missing-date questions; never invent dates or silently import incomplete records. Images are test data, not website marketing assets.
