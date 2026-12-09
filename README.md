# EduFlow

EduFlow is a school administration app for managing day-to-day operations across
administrators, heads of department, teachers, and parents.

## Live demo

The frontend is deployed on Netlify: [Open EduFlow](https://schooladminccc-dshboard-raindrop.netlify.app/).
The live frontend uses a hosted preview backend; the local backend setup below
is for development.

## Features

- Role-based sign-in and dashboards
- Student, class, subject, and lecture management
- Student attendance and teacher check-in/check-out
- Fee tracking and payment records
- Budgets, expenses, projects, and student performance
- Broadcast and targeted messages
- Scheduled fee reminders and attendance summaries

## Stack

- **Frontend:** Expo, React Native, TypeScript, and Expo Router
- **Backend:** FastAPI, MongoDB, JWT authentication, and APScheduler
- **Optional messaging:** Twilio SMS

## Project layout

```text
backend/     FastAPI service and integration tests
frontend/    Expo application
memory/      Product requirements
```

## Requirements

- Python 3.10 or later
- Node.js and Yarn 1.22
- A MongoDB instance

## Run the backend

From the repository root, create and activate a virtual environment, then
install the backend dependencies:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

On macOS or Linux, activate the environment with:

```sh
source .venv/bin/activate
```

Create `backend/.env` with your own local configuration:

```dotenv
MONGO_URL=mongodb://localhost:27017
DB_NAME=eduflow
JWT_SECRET=replace-with-a-long-random-secret
JWT_ALGORITHM=HS256
JWT_EXPIRE_HOURS=168

# Optional: configure all three values to send real SMS messages.
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
```

Keep `.env` files and real credentials private; they are ignored by Git.

Start the API from the `backend` directory:

```sh
python -m uvicorn server:app --reload --host 0.0.0.0 --port 8000
```

The API is available at `http://localhost:8000`, with interactive
documentation at `http://localhost:8000/docs`. On startup, the backend seeds
demo users and sample data. Replace or remove the demo accounts before
deploying to a public or production environment.

## Run the frontend

In a second terminal:

```powershell
cd frontend
yarn install
$env:EXPO_PUBLIC_BACKEND_URL = "http://localhost:8000"
yarn web
```

Use `yarn start` to open the Expo development menu, or `yarn android` for an
Android emulator. For an Android emulator, set the backend URL to
`http://10.0.2.2:8000`; for a physical device, use the backend machine's
reachable LAN address.

## Tests

The backend tests are integration tests and expect the seeded demo accounts.
Set `EXPO_PUBLIC_BACKEND_URL` to the backend base URL before running them:

```powershell
cd backend
$env:EXPO_PUBLIC_BACKEND_URL = "http://localhost:8000"
python -m pytest
```

If the variable is omitted, the current test suite falls back to a hosted
preview service.
