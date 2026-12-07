<<<<<<< HEAD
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
=======
# 🚇 Metro Mitra — Your Journey, Our Reminder.


---

## 💡 What is Metro Mitra?

**Metro Mitra** is an intelligent metro reminder application designed specifically for Delhi NCR commuters.

Ever fallen asleep in the metro and worried about missing your station? Or gotten distracted by music, calls, or scrolling?

Metro Mitra aims to solve exactly that!

Simply select your boarding station, destination, and preferred reminder mode. The application helps monitor your journey and alerts you before you reach your destination.

**Your journey. Your destination. Your Metro Mitra.**

## ✨ Key Features

### 🔔 1. Smart Reminder Modes

Choose how early you want to be notified:

| Mode           | Reminder          | Designed For                             |
| -------------- | ----------------- | ---------------------------------------- |
| 🟢 Normal Mode | 1 station before  | Regular commuters                        |
| 🔵 Sleep Mode  | 2 stations before | Passengers taking a nap                  |
| 🟣 Hyper Mode  | 3 stations before | Deep sleepers and extra preparation time |

### 🚆 2. Delhi NCR Metro Coverage

Designed to cover the wider Delhi NCR metro network:

**Delhi Metro**

- Red Line
- Yellow Line
- Blue Line
- Green Line
- Violet Line
- Pink Line
- Magenta Line
- Grey Line
- Airport Express Line

**Other Metro Networks**

- Noida Metro — Aqua Line
- Gurugram Rapid Metro

Includes support for interchanges, branch routes, multiple metro lines, and directional station sequences.

### 🗺️ 3. Smart Route Planning

- Search boarding and destination stations.
- Discover available metro routes.
- View interchange stations.
- Explore station-by-station journeys.
- Calculate remaining stations.

### 📳 4. Intelligent Journey Alerts

- Station-based reminder logic.
- Sound and vibration alerts.
- Background notifications where supported.
- Duplicate notification prevention.
- Manual tracking fallback when automatic detection is uncertain.

### 🌙 5. Offline-Friendly Experience

- Locally available metro station database.
- Route calculation without continuous internet connectivity.
- Designed to handle unreliable GPS signals underground.

---

## 🛠️ Tech Stack

| Technology                | Purpose                 |
| ------------------------- | ----------------------- |
| React.js + Vite           | Frontend                |
| Tailwind CSS              | Styling                 |
| Node.js + Express         | Backend                 |
| PostgreSQL                | Database                |
| Progressive Web App (PWA) | Installable application |
| Geolocation APIs          | Location assistance     |
| Device Sensors            | Movement estimation     |
| Web Notifications         | Journey reminders       |

*Technology choices may evolve during development.*

## 🧠 How It Works

```text
       Open Metro Mitra
              |
              v
     Select Boarding Station
              |
              v
      Select Destination
              |
              v
     Choose Reminder Mode
       /       |       \
   Normal    Sleep    Hyper
       \       |       /
              |
              v
       Calculate Route
              |
              v
       Start Journey
              |
              v
    Monitor Journey Progress
              |
              v
     Trigger Smart Reminder
              |
              v
       Reach Your Stop!
```

## 📸 Screenshots

Coming soon!

Application screenshots, UI previews, and feature demonstrations will be added as development progresses.

## 🚀 Development Roadmap

- [ ] Project setup and UI design
- [ ] Delhi NCR metro station database
- [ ] Station search functionality
- [ ] Metro route calculation engine
- [ ] Interchange detection
- [ ] Normal, Sleep and Hyper modes
- [ ] Smart notification engine
- [ ] Live journey dashboard
- [ ] Background tracking support
- [ ] Offline station database
- [ ] PWA installation
- [ ] Testing and optimization

## 🎯 Our Vision

We want to make everyday metro journeys more convenient, comfortable, and stress-free.

No more constantly checking the map. No more worrying about missing your destination.

**You enjoy your journey. Metro Mitra takes care of the reminder.**

## 🤝 Contributions

Have an idea that could make metro journeys smarter?

Contributions, suggestions, feature requests, and feedback are welcome!

Feel free to open an issue or submit a pull request.

## 👩‍💻 Author

**Komal Sharma**

Computer Science Student | Developer | Building practical solutions to everyday problems.

---

<p align="center">
&#x20; <strong>🚇 Metro Mitra — Your Journey, Our Reminder.</strong>
&#x20; <br/>
&#x20; Made with ❤️ for Delhi NCR commuters.
</p>
>>>>>>> d39246bb611b74c80278775ad74434999d6f23c8
