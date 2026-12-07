# Metro Reminder — Delhi NCR

A mobile-first Progressive Web App (PWA) built to help Delhi NCR metro passengers never miss their station while sleeping, listening to music, or reading.

## Coverage
- **Delhi Metro (DMRC)**: Red, Yellow, Blue (+ Vaishali branch), Green (+ Kirti Nagar branch), Violet, Pink (completed Ring + Shiv Vihar spur), Magenta (Krishna Park Extension–Botanical Garden + Phase-4 Majlis Park–Deepali Chowk section), Grey, Airport Express.
- **Noida Metro (NMRC)**: Aqua Line (Noida Sector 51 – Depot Station) with Noida Sector 52 ↔ Sector 51 walkway interchange.
- **Rapid Metro Gurugram (RMGL)**: Sector 55-56 – Sikanderpur & unidirectional Cyber City Loop with Yellow Line Sikanderpur interchange.

## Updating Network Data
All station sequences, coordinates, underground flags, and interchanges are isolated in `data/delhi-ncr-metro.v1.json`. After updating the JSON dataset, run:

```bash
npm run seed
```

## Running Locally
Ensure Node.js (v22+ with built-in `node:sqlite`) is on `PATH`:

```bash
# Development (Express API on :4000 + Vite on :5173)
npm run dev

# Production build & start (serves client/dist from Express on :4000)
npm run build
npm start

# Run automated tests
npm test
```
