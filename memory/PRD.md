EduFlow — Product Requirements
Overview
EduFlow is a comprehensive School Administration mobile app (Expo + FastAPI + MongoDB) with strict role-based access for 4 roles: Admin, HOD, Teacher, Parent.

Tech Stack
Frontend: Expo (React Native) with expo-router file-based navigation
Backend: FastAPI + Motor (async MongoDB)
Auth: JWT (PyJWT) + bcrypt password hashing
SMS: Twilio (falls back to in-app inbox when creds missing)
Scheduling: APScheduler (monthly fee reminders + 3-weekly attendance summary)
Roles & Access
Feature	Admin	HOD	Teacher	Parent
Manage staff / assign subjects	✓			
Annual budget	✓			
Department budget	✓	✓ (own dept)		
Broadcast SMS	✓	targeted only		
Mark student attendance			✓ (own lectures)	
Teacher check-in / check-out		✓	✓	
Monitor teacher attendance	✓	✓ (own dept)		
View child's attendance & fees				✓
Modules Delivered
Attendance: per-lecture student marking (P/A/L) + teacher check-in/out
Fees: term-based invoices, payments, partial payments, status tracking
Budgets: annual (admin) + department (HOD) with expense tracking
Projects: with deadlines, department-scoped for HOD
Performance: grades / results endpoint
Communication: broadcast + targeted SMS, in-app inbox
Scheduled tasks: monthly fee reminder cron + 3-weekly attendance summary cron
Seed Data
On startup: 6 users, 2 classes, 3 subjects, 8 students, 3 lectures, 8 fees (mix of paid/partial/unpaid), 3 budgets, 2 projects, 42 attendance records.

RBAC Enforcement (Requirement #3 from problem)
Teacher requesting /api/budgets → returns HTTP 403 {"detail": "Budget data restricted"}. Verified with curl.

Business Enhancement
The messages inbox doubles as a compliance ledger — every SMS attempt (real or mocked) is logged to MongoDB with delivery status, providing an audit trail that schools need for parent communication policies.