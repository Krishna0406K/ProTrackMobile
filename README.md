# 🚀 ProTrack Mobile - Field Force Management System

A complete geo-verified field force management SaaS platform with mobile app, admin dashboard, and backend API.

## 📋 Features

### 🎯 Core Features
- ✅ **Geo-Verified Attendance** - Punch in/out with GPS location tracking
- ✅ **Task Management** - Assign and track field tasks with target locations
- ✅ **Geo-Compliance Verification** - Automatic distance calculation (50m threshold)
- ✅ **Mock Location Detection** - Prevents GPS spoofing on Android
- ✅ **Adaptive GPS Tracking** - Smart tracking (5min idle, 60s active task)
- ✅ **Photo Proof Submission** - Capture and submit task completion photos
- ✅ **Real-time Dashboard** - Admin dashboard with live statistics
- ✅ **PostGIS Integration** - Advanced geospatial queries and calculations

### 📱 Mobile App (React Native/Expo)
- Employee attendance tracking
- Task list and management
- GPS location tracking
- Camera integration for proof photos
- Mock location detection
- Offline-ready architecture

### 💻 Admin Dashboard (React Web)
- Real-time statistics
- Geo-verification reports
- Task monitoring
- Employee management
- Distance compliance tracking

### 🔧 Backend API (Node.js/Express)
- RESTful API endpoints
- JWT authentication
- PostGIS geospatial queries
- PostgreSQL database
- CORS enabled for cross-origin requests

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     ProTrack Mobile System                   │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐      ┌──────────────┐      ┌───────────┐ │
│  │   Mobile App │◄────►│  Backend API │◄────►│ PostgreSQL│ │
│  │  (Expo/RN)   │      │  (Express)   │      │  +PostGIS │ │
│  └──────────────┘      └──────────────┘      └───────────┘ │
│         │                      ▲                             │
│         │                      │                             │
│         └──────────────────────┘                             │
│                                │                             │
│                    ┌───────────▼──────────┐                 │
│                    │   Admin Dashboard    │                 │
│                    │   (React Web App)    │                 │
│                    └──────────────────────┘                 │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Node.js v16+ ([Download](https://nodejs.org/))
- PostgreSQL 12+ with PostGIS ([Download](https://www.postgresql.org/download/))
- Expo CLI: `npm install -g expo-cli`

### 1. Database Setup

```bash
# Create database
psql -U postgres
CREATE DATABASE protrack_mobile;
\c protrack_mobile
CREATE EXTENSION postgis;
\q

# Load schema
psql -U postgres -d protrack_mobile -f database/schema.sql
```

### 2. Backend Setup

```bash
cd backend
npm install

# Update .env with your PostgreSQL password
# Then start server
node api_server.js
```

### 3. Admin Dashboard Setup

```bash
cd protrack-admin
npm install
npm start
```

### 4. Mobile App Setup

```bash
cd employee_app/ProTrackMobile
npm install

# Update API_BASE_URL in App.js with your local IP
# Then start app
expo start
```

## 🧪 Testing the System

Run the automated test script:

```bash
node test-system.js
```

This will verify:
- ✅ Database connection and schema
- ✅ User accounts and password hashes
- ✅ Backend API endpoints
- ✅ File structure
- ✅ Dependencies installation

## 📖 Documentation

- **[SETUP_GUIDE.md](SETUP_GUIDE.md)** - Complete setup instructions with troubleshooting
- **[API Documentation](#api-endpoints)** - API endpoint reference
- **Database Schema** - See `database/schema.sql`

## 🔐 Default Credentials

| User Type   | Email                      | Password  | Role       |
|-------------|----------------------------|-----------|------------|
| Admin       | admin@protrack.com         | admin123  | admin      |
| Supervisor  | supervisor@protrack.com    | admin123  | supervisor |
| Employee    | alice@protrack.com         | admin123  | employee   |

**⚠️ Change these passwords in production!**

## 📡 API Endpoints

### Authentication
- `POST /api/auth/login` - User login

### Attendance
- `POST /api/attendance/punch-in` - Record punch-in with GPS
- `POST /api/attendance/punch-out` - Record punch-out with GPS

### Tasks
- `GET /api/tasks/my-tasks` - Get assigned tasks
- `POST /api/tasks/start` - Start a task
- `POST /api/tasks/complete` - Complete task with geo-verification

### Location Tracking
- `POST /api/location/ping` - Send location update (adaptive tracking)

### Admin
- `GET /api/admin/dashboard/stats` - Dashboard statistics
- `GET /api/admin/tasks/verification` - Geo-verification reports

### Health Check
- `GET /health` - Server health status
- `GET /api/test` - Connection test

## 🗂️ Project Structure

```
protrack-mobile/
├── backend/                    # Express API Server
│   ├── api_server.js          # Main server file
│   ├── package.json           # Backend dependencies
│   └── .env                   # Environment variables
├── database/                   # Database files
│   └── schema.sql             # PostgreSQL schema with PostGIS
├── employee_app/              # Mobile application
│   └── ProTrackMobile/
│       ├── App.js             # Main mobile app
│       ├── package.json       # Mobile dependencies
│       └── app.json           # Expo configuration
├── protrack-admin/            # Admin web dashboard
│   ├── src/
│   │   └── App.js             # Main dashboard app
│   ├── package.json           # Dashboard dependencies
│   └── public/                # Static assets
├── SETUP_GUIDE.md             # Detailed setup guide
├── README.md                  # This file
├── test-system.js             # Automated test script
└── start-all.bat              # Windows quick start script
```

## 🔧 Configuration

### Backend (.env)
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=protrack_mobile
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=your_secret_key
PORT=3000
```

### Mobile App (App.js)
```javascript
const API_BASE_URL = 'http://YOUR_IP:3000/api';
```

### Admin Dashboard (src/App.js)
```javascript
const API_BASE_URL = 'http://localhost:3000/api';
```

## 🌐 Network Configuration

### Local Network Testing
1. Find your computer's IP address:
   - Windows: `ipconfig`
   - Mac/Linux: `ifconfig`
2. Update mobile app API_BASE_URL: `http://192.168.x.x:3000/api`
3. Ensure phone and computer are on same WiFi

### Remote Testing (ngrok)
1. Install ngrok: https://ngrok.com/download
2. Run: `ngrok http 3000`
3. Update API_BASE_URL in both apps with ngrok URL

## 🐛 Troubleshooting

### Database Connection Failed
- Verify PostgreSQL is running
- Check credentials in `.env`
- Ensure database exists: `psql -U postgres -l`

### Backend Port Already in Use
```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Mac/Linux
lsof -ti:3000 | xargs kill -9
```

### Mobile App Can't Connect
- Verify backend is running: `http://localhost:3000/health`
- Check API_BASE_URL matches your backend
- Ensure same WiFi network
- Try using ngrok for remote testing

### Login Errors
```sql
-- Reset password hashes
UPDATE users 
SET password_hash = '$2b$10$kYFgis7H5XU/kFw5CZLAm.dRNBykmNpLJcjpLD5G/FkvxlgJsmmYu' 
WHERE email IN ('admin@protrack.com', 'supervisor@protrack.com', 'alice@protrack.com');
```

## 📊 Database Schema

### Tables
- **users** - User accounts (employees, supervisors, admins)
- **attendance_logs** - Punch in/out records with GPS
- **tasks** - Field tasks with target locations
- **task_proofs** - Task completion proofs with geo-compliance
- **location_pings** - Periodic GPS tracking data

### Key Features
- PostGIS geography columns for precise location storage
- ST_Distance for accurate distance calculations
- Automatic timestamp triggers
- Geo-compliance views for reporting

## 🎯 Geo-Compliance System

The system uses PostGIS ST_Distance to calculate the distance between:
- Employee's actual location (when submitting proof)
- Task's target location

**Compliance Rules:**
- ✅ **Compliant**: Distance ≤ 50 meters
- ❌ **Non-Compliant**: Distance > 50 meters

**Mock Location Detection:**
- Android devices are checked for mock location providers
- Submissions with mock locations are blocked
- Warning displayed to user

## 📱 Mobile App Features

### Attendance Management
- One-tap punch in/out
- GPS location capture
- Mock location detection
- Device info logging

### Task Management
- View assigned tasks
- Start/complete tasks
- Photo proof capture
- Geo-compliance verification

### Location Tracking
- **Idle Mode**: 5-minute intervals (punched in, no active task)
- **Active Mode**: 60-second intervals (task in progress)
- Automatic mode switching
- Battery-efficient tracking

## 💻 Admin Dashboard Features

### Overview Tab
- Active employees count
- Tasks in progress
- Pending verifications
- Non-compliant submissions
- Today's punch-ins

### Geo-Verification Tab
- All task submissions
- Distance calculations
- Compliance status
- Employee details
- Filtering and search

## 🔒 Security Features

- JWT token authentication
- Bcrypt password hashing
- Mock location detection
- CORS configuration
- SQL injection prevention (parameterized queries)
- Input validation

## 🚀 Production Deployment

### Backend
- Deploy to AWS, Heroku, or DigitalOcean
- Set up environment variables
- Configure PostgreSQL with PostGIS
- Enable HTTPS
- Set up monitoring

### Admin Dashboard
- Deploy to Netlify, Vercel, or AWS S3
- Update API_BASE_URL to production backend
- Configure build settings

### Mobile App
- Build for iOS: `expo build:ios`
- Build for Android: `expo build:android`
- Submit to App Store / Play Store
- Configure push notifications

## 📈 Future Enhancements

- [ ] Real-time notifications
- [ ] Cloud photo storage (AWS S3, Cloudinary)
- [ ] Advanced analytics and reporting
- [ ] Route optimization
- [ ] Offline mode with sync
- [ ] Multi-language support
- [ ] Dark mode
- [ ] Export reports (PDF, Excel)
- [ ] Geofencing alerts
- [ ] Team chat/messaging

## 🤝 Contributing

This is a complete working system. Feel free to:
- Add new features
- Improve UI/UX
- Optimize performance
- Add tests
- Improve documentation

## 📄 License

This project is provided as-is for educational and commercial use.

## 📞 Support

For issues and questions:
1. Check SETUP_GUIDE.md for detailed instructions
2. Run `node test-system.js` to diagnose issues
3. Check console logs for errors
4. Verify all services are running

## 🎉 Success Checklist

- [ ] PostgreSQL installed and running
- [ ] Database created with PostGIS
- [ ] Schema loaded successfully
- [ ] Backend server running (port 3000)
- [ ] Admin dashboard accessible
- [ ] Mobile app starts without errors
- [ ] Can login on both apps
- [ ] Attendance tracking works
- [ ] Tasks can be completed
- [ ] Geo-compliance checks working
- [ ] Admin dashboard shows data

---

**Built with:** Node.js, Express, PostgreSQL, PostGIS, React, React Native, Expo

**Version:** 1.0.0  
**Last Updated:** December 2025

---

## 🌟 Key Technologies

- **Backend**: Node.js, Express.js, JWT, Bcrypt
- **Database**: PostgreSQL 12+, PostGIS (geospatial extension)
- **Mobile**: React Native, Expo, Expo Location, Expo Camera
- **Web**: React 19, Axios, Tailwind CSS
- **Geospatial**: PostGIS ST_Distance, Geography types, SRID 4326

---

**Made with ❤️ for field force management**
