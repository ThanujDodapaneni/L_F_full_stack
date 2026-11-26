# Campus Lost & Found

A full-stack web platform to report, search, and return lost and found items on campus.

- **Author:** Thanuj D (`ENG25AD0103`, Section B)
- **Department:** CSE (Artificial Intelligence & Data Science), Dayananda Sagar University
- **Course:** Full Stack Development

## Features

- **Report an Item:** Post lost or found items with type toggle, item name, category, campus location, date, contact details, description, and optional photo upload.
- **Colour-Coded Board:** Pink accents for **Lost** items and Teal accents for **Found** items, with dimmed styling for **Returned** items.
- **Live Search & Filters:** Filter instantly by keyword (name, location, description), type (`All`, `Lost`, `Found`), category, and status (`All`, `Open Only`, `Returned Only`).
- **Return Tracking & Deletion:** Mark items as returned or reopen them, delete entries, and track live header counts (`Lost`, `Found`, `Returned`).
- **Dark & Light Mode:** Toggle between light and dark themes (persisted in `localStorage`).
- **Full-Stack Persistence:** Express REST API backed by SQLite (`node:sqlite`), persisting all posts across refreshes and server restarts.

## Tech Stack

- **Frontend:** HTML5, CSS3 (Grid, Flexbox, CSS Variables, Responsive & Dark Mode), Vanilla JavaScript, Google Fonts (`Sora`)
- **Backend:** Node.js, Express
- **Database:** SQLite (`node:sqlite`)

## Getting Started

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

### Run Tests

```bash
npm test
```

## Repository Contents

- `server.js` — Express backend & REST API
- `src/db.js` — SQLite (`node:sqlite`) persistence & validation
- `public/` — Responsive frontend (`index.html`, `styles.css`, `app.js`)
- `tests/api.test.js` — Automated integration tests (`npm test`)
- `screenshots/` — Live application screenshots (desktop light/dark & mobile)
- `Campus_Lost_Found_Presentation.pptx` — Updated full-stack presentation with screenshots & GitHub link
- `Campus_Lost_Found_Project_Report.docx` & `.pdf` — Complete project report with architecture, API docs, screenshots & test results
- `Campus_Lost_Found_Demo_Video.mp4` — Two-minute narrated full-stack walkthrough video

## API Endpoints

- `GET /api/health` — Health check
- `GET /api/items?q=&type=&category=&status=` — Fetch filtered items and live counter stats
- `POST /api/items` — Validate and create a lost/found item
- `PATCH /api/items/:id` — Toggle or set `claimed` (returned) status
- `DELETE /api/items/:id` — Delete an item
