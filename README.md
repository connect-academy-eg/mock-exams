# Connect Academy · Exam Simulator

Static practice-paper simulator for Connect Academy students.

- **MRCOG Part 1** — 10 mock exams × 2 papers × 100 SBAs (150 minutes each)
- **MRCPCH** — FOP and TAS papers, 2019–2025 × 100 SBAs (120 minutes each)

Each paper runs on a live countdown, keeps answers and flags in the browser, submits itself at zero, then shows the score, the correct answer for every question, the explanation and a topic breakdown.

## Layout

```
index.html          app shell
assets/app.css      styles (light + dark)
assets/app.js       all app logic, no build step
data/index.json     bank and paper catalogue
data/<paper>.json   one file per paper (questions, options, answer key, explanations)
figures/            figures for the questions that have one
```

Open `index.html` from any static host, or locally with `python3 -m http.server`.

## Sign-up gate

After the first paper, students enter a name and an Egyptian mobile number before the next paper unlocks. The form posts to a Google Apps Script web app (`ENDPOINT` in `assets/app.js`) that appends a row to the leads sheet on the Connect Academy Drive.

## Content

Questions and explanations come from the Connect Academy question banks (MRCOG mock bank; MRCPCH FOP/TAS papers). Practice material only, not affiliated with the RCOG or the RCPCH.
