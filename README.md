# AttendAI — Smart Attendance & Anti-Proxy System 🎓🛡️

AttendAI is a comprehensive, AI-powered attendance management and anti-proxy system designed for modern universities and educational institutions. It features rotating anti-proxy QR codes, real-time student check-in, Random Forest attendance risk prediction, interactive what-if recovery simulation, and role-based portals for **Faculty**, **Students**, and **Administrators**.

---

## 🌟 Key Features

* **🛡️ Anti-Proxy Rotating QR Attendance**: Generates cryptographically signed, dynamic QR tokens that rotate every 5 seconds to prevent screenshot sharing or proxy attendance.
* **📱 Dual Scanning Modes**: Integrated camera QR scanner (powered by `Html5Qrcode`) with camera-flip and token fallback.
* **🤖 Predictive Risk Analytics**: Random Forest machine learning model predicts student risk tier (`SAFE`, `MODERATE RISK`, `HIGH RISK`) based on attendance velocity and absence trends.
* **📈 What-If Recovery Simulator**: Interactive target attendance simulator calculating the exact number of consecutive classes a student must attend to reach or maintain university thresholds (e.g. 75%).
* **⚡ One-Click Demo Logins**: Pre-configured demo accounts for immediate testing with single-click autofill.
* **📊 Command Center UI**: Modern, dark obsidian & glowing emerald aesthetic across all portals with live real-time synchronization.

---

## 👥 User Roles & Demo Credentials

| Role | Username | Password | Access Portal |
| :--- | :--- | :--- | :--- |
| **👨‍🏫 Faculty / Teacher** | `teacher01` | `password123` | Faculty Command Center (`dashboard.html`) |
| **🎓 Student (Enrolled)** | `student01` | `password123` | Student Academic Portal (`dashboard.html`) |
| **🎓 Student (Enrolled)** | `U24CS4089` | `password123` | Student Academic Portal (`dashboard.html`) |
| **🛡️ System Administrator** | `attendaiadmin` | `admin123` | Admin Command Center (`admin_dashboard.html`) |

---

## 🚀 Quick Start Guide

### 1. Prerequisites
* **Node.js** (v18 or higher recommended)
* **SQLite3** (embedded, zero-configuration)

### 2. Launch the Application

Run the backend and frontend in separate terminals:

**Terminal 1 — Backend API Server (Port 5000):**
```powershell
cd node_backend
node server.js
```

**Terminal 2 — Frontend Reverse Proxy & Static Server (Port 8080):**
```powershell
node frontend-server.js
```

### 3. Open in Browser
Navigate to:
```
http://localhost:8080
```
Click any of the **One-Click Demo Sign-In** chips (Faculty, Student, or Admin) and click **Sign In** to explore the system!

---

## 📁 System Architecture

```
Attend AI/
├── frontend/                     # Modern Web UI
│   ├── index.html                # Landing, Auth & One-Click Demo Switcher
│   ├── dashboard.html            # Unified Faculty & Student Command Center
│   ├── admin_dashboard.html      # Comprehensive Administrator Console
│   ├── attendance.html           # Standalone Class Session & Attendance Manager
│   ├── qr-attendance.html        # Standalone Anti-Proxy QR Generator
│   ├── qr-scanner.html           # Standalone Student Camera QR Scanner
│   ├── risk_prediction.html      # Standalone Attendance Risk & ML Predictor
│   ├── what_if_analysis.html     # Standalone Recovery Target Simulator
│   ├── students.html             # Faculty Student Roster
│   ├── subjects.html             # Faculty Course Catalog
│   └── app.js                    # Client-side Auth & Session Utilities
│
├── node_backend/                 # Express.js REST API Backend
│   ├── database/                 # SQLite Database (attendai.db)
│   ├── routes/                   # API Endpoints
│   │   ├── adminRoutes.js        # Global Admin KPI, Users & System Diagnostics
│   │   ├── attendanceRoutes.js   # Attendance Sessions & What-If Recovery Logic
│   │   ├── authRoutes.js         # JWT Registration & Authentication
│   │   ├── mlRoutes.js           # Random Forest Predictive Risk Scoring
│   │   ├── qrRoutes.js           # Anti-Proxy QR Rotation & Verification
│   │   ├── sessionRoutes.js      # Class Session Scheduling
│   │   ├── studentRoutes.js      # Student Dashboard & Rosters
│   │   └── subjectRoutes.js      # Academic Course Catalog
│   ├── middleware/               # JWT Authentication & Role Authorization
│   └── server.js                 # Express Application Entry Point
│
├── ml_model/                     # Machine Learning Pipeline
│   ├── attendance_risk_model.joblib # Trained Random Forest Model
│   └── predict_model.py          # Python Inference Bridge
│
├── frontend-server.js            # Port 8080 Reverse Proxy & Mobile LAN Server
└── package.json                  # NPM Project Configuration
```

---

## 🧪 Verification & Testing

To run the automated end-to-end verification suite:
```powershell
node node_backend/scripts/test_e2e_dashboards.js
```
Runs 11 automated verification tests covering authentication, session scheduling, QR generation, student check-in, what-if calculation, and ML risk inference.

---

## 📄 License
AttendAI © 2026. All rights reserved.
