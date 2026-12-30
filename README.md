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
bank-index.json     bank and paper catalogue (ids, titles, question counts only)
figures/            figures for the questions that have one
```

Paper files are not in this repository. When a student opens a paper, `assets/app.js` fetches it from the Apps Script web app (`ENDPOINT`) with the student's name and phone. The script reads the paper from the private Drive folder and answers only when that name and phone match a row on the Signups sheet, with a rate limit on repeat requests. Otherwise it returns `{ok:false,error:"auth"|"rate"|"missing"}` and the app shows the matching message with a retry button.

Open `index.html` from any static host, or locally with `python3 -m http.server`.

## Sign-up gate

After the first paper, students enter a name and an Egyptian mobile number before the next paper unlocks. The form posts to the same Google Apps Script web app, which appends a row to the leads sheet on the Connect Academy Drive. That row is what unlocks papers from then on.

## Content

Questions and explanations come from the Connect Academy question banks (MRCOG mock bank; MRCPCH FOP/TAS papers). Practice material only, not affiliated with the RCOG or the RCPCH.
