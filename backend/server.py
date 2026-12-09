"""
EduFlow - School Administration System
FastAPI backend with MongoDB, JWT auth, RBAC, Twilio SMS, and scheduled reminders.
"""
from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
from pathlib import Path
from datetime import datetime, timezone, timedelta, date
import os
import logging
import uuid
import bcrypt
import jwt as pyjwt

# --------------------------------------------------------------------------------------
# Bootstrap
# --------------------------------------------------------------------------------------
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "168"))

TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID", "")
TWILIO_AUTH_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM_NUMBER = os.environ.get("TWILIO_FROM_NUMBER", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="EduFlow API")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("eduflow")


# --------------------------------------------------------------------------------------
# Twilio helper — real SMS if configured, otherwise log-only (still stored in DB inbox)
# --------------------------------------------------------------------------------------
def _twilio_client():
    if TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER:
        try:
            from twilio.rest import Client
            return Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        except Exception as e:
            log.warning(f"Twilio init failed: {e}")
    return None


def send_sms(to_number: str, body: str) -> dict:
    """Attempt to send SMS via Twilio. Returns dict with delivery status."""
    tw = _twilio_client()
    if not tw or not to_number:
        return {"channel": "mock", "delivered": False, "reason": "twilio_not_configured"}
    try:
        msg = tw.messages.create(body=body, from_=TWILIO_FROM_NUMBER, to=to_number)
        return {"channel": "sms", "delivered": True, "sid": msg.sid}
    except Exception as e:
        return {"channel": "sms", "delivered": False, "reason": str(e)}


# --------------------------------------------------------------------------------------
# Models
# --------------------------------------------------------------------------------------
Role = Literal["admin", "hod", "teacher", "parent"]
AttendanceStatus = Literal["present", "absent", "late"]
FeeStatus = Literal["unpaid", "partial", "paid"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _uid() -> str:
    return str(uuid.uuid4())


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    role: Role
    phone: Optional[str] = None
    department: Optional[str] = None  # for hod / teacher
    subject_ids: List[str] = Field(default_factory=list)


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: Role
    phone: Optional[str] = None
    department: Optional[str] = None
    subject_ids: List[str] = Field(default_factory=list)
    on_leave: bool = False
    child_ids: List[str] = Field(default_factory=list)  # for parents


class GuardianInfo(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    relation: str = "parent"


class StudentCreate(BaseModel):
    full_name: str
    class_id: str
    roll_number: str
    date_of_birth: Optional[str] = None
    guardian: GuardianInfo
    parent_user_id: Optional[str] = None  # link to a Parent user


class ClassCreate(BaseModel):
    name: str  # e.g. "Grade 8-A"
    grade: str
    section: str


class SubjectCreate(BaseModel):
    name: str
    code: str
    department: str


class LectureCreate(BaseModel):
    subject_id: str
    class_id: str
    teacher_id: str
    scheduled_at: str  # ISO
    duration_min: int = 45
    topic: Optional[str] = None


class AttendanceMark(BaseModel):
    student_id: str
    status: AttendanceStatus


class MarkAttendanceRequest(BaseModel):
    lecture_id: str
    marks: List[AttendanceMark]


class TeacherCheckIn(BaseModel):
    note: Optional[str] = None


class FeeCreate(BaseModel):
    student_id: str
    term_label: str  # e.g. "Term 1 2026"
    amount: float
    due_date: str  # ISO date


class FeePayment(BaseModel):
    amount: float
    method: str = "cash"
    note: Optional[str] = None


class BudgetCreate(BaseModel):
    scope: Literal["annual", "department"]
    department: Optional[str] = None
    fiscal_year: str
    total_amount: float
    notes: Optional[str] = None


class ExpenseCreate(BaseModel):
    budget_id: str
    category: str
    amount: float
    description: Optional[str] = None


class ProjectCreate(BaseModel):
    title: str
    description: str
    department: Optional[str] = None
    deadline: str  # ISO
    owner_id: Optional[str] = None
    status: Literal["planned", "in_progress", "done"] = "planned"


class PerformanceCreate(BaseModel):
    student_id: str
    subject_id: str
    term_label: str
    marks: float
    max_marks: float = 100
    grade: Optional[str] = None
    remarks: Optional[str] = None


class BroadcastRequest(BaseModel):
    subject: str
    body: str
    audience: Literal["all_staff", "all_parents", "everyone"]


class TargetedMessage(BaseModel):
    recipient_user_ids: List[str]
    subject: str
    body: str


# --------------------------------------------------------------------------------------
# Auth utilities & RBAC
# --------------------------------------------------------------------------------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not cred:
        raise HTTPException(401, "Missing credentials")
    try:
        payload = pyjwt.decode(cred.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except pyjwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user


def require_roles(*roles: str):
    async def guard(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, f"Access denied. Requires role: {roles}")
        return user
    return guard


# --------------------------------------------------------------------------------------
# Auth endpoints
# --------------------------------------------------------------------------------------
@api.post("/auth/login")
async def login(req: LoginRequest):
    user = await db.users.find_one({"email": req.email.lower()})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    token = create_token(user["id"], user["role"])
    user.pop("_id", None)
    user.pop("password_hash", None)
    return {"token": token, "user": user}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


# --------------------------------------------------------------------------------------
# Users / Staff management (Admin only)
# --------------------------------------------------------------------------------------
@api.post("/users", response_model=UserOut)
async def create_user(payload: UserCreate, _=Depends(require_roles("admin"))):
    existing = await db.users.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    doc = {
        "id": _uid(),
        "email": payload.email.lower(),
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name,
        "role": payload.role,
        "phone": payload.phone,
        "department": payload.department,
        "subject_ids": payload.subject_ids,
        "on_leave": False,
        "child_ids": [],
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc


@api.get("/users")
async def list_users(role: Optional[str] = None, user=Depends(require_roles("admin", "hod"))):
    q = {}
    if role:
        q["role"] = role
    if user["role"] == "hod":
        # HOD can only see teachers in their department
        q["role"] = "teacher"
        q["department"] = user.get("department")
    docs = await db.users.find(q, {"_id": 0, "password_hash": 0}).to_list(500)
    return docs


@api.patch("/users/{uid}/leave")
async def toggle_leave(uid: str, on_leave: bool, _=Depends(require_roles("admin"))):
    await db.users.update_one({"id": uid}, {"$set": {"on_leave": on_leave}})
    return {"ok": True}


@api.post("/users/{uid}/assign-subjects")
async def assign_subjects(uid: str, subject_ids: List[str], _=Depends(require_roles("admin"))):
    await db.users.update_one({"id": uid}, {"$set": {"subject_ids": subject_ids}})
    return {"ok": True}


# --------------------------------------------------------------------------------------
# Classes & Subjects
# --------------------------------------------------------------------------------------
@api.post("/classes")
async def create_class(payload: ClassCreate, _=Depends(require_roles("admin"))):
    doc = {"id": _uid(), **payload.model_dump(), "created_at": now_iso()}
    await db.classes.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/classes")
async def list_classes(user=Depends(get_current_user)):
    return await db.classes.find({}, {"_id": 0}).to_list(500)


@api.post("/subjects")
async def create_subject(payload: SubjectCreate, _=Depends(require_roles("admin"))):
    doc = {"id": _uid(), **payload.model_dump(), "created_at": now_iso()}
    await db.subjects.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/subjects")
async def list_subjects(user=Depends(get_current_user)):
    return await db.subjects.find({}, {"_id": 0}).to_list(500)


# --------------------------------------------------------------------------------------
# Students
# --------------------------------------------------------------------------------------
@api.post("/students")
async def create_student(payload: StudentCreate, _=Depends(require_roles("admin"))):
    doc = {
        "id": _uid(),
        **payload.model_dump(),
        "created_at": now_iso(),
    }
    await db.students.insert_one(doc)
    # link to parent user if provided
    if payload.parent_user_id:
        await db.users.update_one(
            {"id": payload.parent_user_id},
            {"$addToSet": {"child_ids": doc["id"]}},
        )
    doc.pop("_id", None)
    return doc


@api.get("/students")
async def list_students(class_id: Optional[str] = None, user=Depends(get_current_user)):
    q = {}
    if class_id:
        q["class_id"] = class_id
    if user["role"] == "parent":
        q["id"] = {"$in": user.get("child_ids", [])}
    return await db.students.find(q, {"_id": 0}).to_list(1000)


@api.get("/students/{sid}")
async def get_student(sid: str, user=Depends(get_current_user)):
    s = await db.students.find_one({"id": sid}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Student not found")
    return s


# --------------------------------------------------------------------------------------
# Lectures
# --------------------------------------------------------------------------------------
@api.post("/lectures")
async def create_lecture(payload: LectureCreate, _=Depends(require_roles("admin", "hod"))):
    doc = {"id": _uid(), **payload.model_dump(), "created_at": now_iso()}
    await db.lectures.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/lectures")
async def list_lectures(user=Depends(get_current_user)):
    q = {}
    if user["role"] == "teacher":
        q["teacher_id"] = user["id"]
    return await db.lectures.find(q, {"_id": 0}).sort("scheduled_at", -1).to_list(500)


# --------------------------------------------------------------------------------------
# Student Attendance
# --------------------------------------------------------------------------------------
@api.post("/attendance/student")
async def mark_student_attendance(
    req: MarkAttendanceRequest, user=Depends(require_roles("teacher", "admin"))
):
    """Teacher marks per-lecture attendance for students."""
    lecture = await db.lectures.find_one({"id": req.lecture_id}, {"_id": 0})
    if not lecture:
        raise HTTPException(404, "Lecture not found")
    if user["role"] == "teacher" and lecture["teacher_id"] != user["id"]:
        raise HTTPException(403, "Not your lecture")

    records = []
    for m in req.marks:
        rec = {
            "id": _uid(),
            "lecture_id": req.lecture_id,
            "student_id": m.student_id,
            "class_id": lecture["class_id"],
            "subject_id": lecture["subject_id"],
            "teacher_id": lecture["teacher_id"],
            "status": m.status,
            "marked_at": now_iso(),
        }
        records.append(rec)

    if records:
        # replace any existing marks for this lecture
        await db.student_attendance.delete_many({"lecture_id": req.lecture_id})
        await db.student_attendance.insert_many(records)
    return {"ok": True, "count": len(records)}


@api.get("/attendance/student")
async def get_student_attendance(
    student_id: Optional[str] = None,
    lecture_id: Optional[str] = None,
    class_id: Optional[str] = None,
    user=Depends(get_current_user),
):
    q = {}
    if student_id:
        q["student_id"] = student_id
    if lecture_id:
        q["lecture_id"] = lecture_id
    if class_id:
        q["class_id"] = class_id
    if user["role"] == "parent":
        q["student_id"] = {"$in": user.get("child_ids", [])}
    return await db.student_attendance.find(q, {"_id": 0}).sort("marked_at", -1).to_list(2000)


# --------------------------------------------------------------------------------------
# Teacher Attendance (check-in / check-out)
# --------------------------------------------------------------------------------------
@api.post("/attendance/teacher/checkin")
async def teacher_checkin(payload: TeacherCheckIn, user=Depends(require_roles("teacher", "hod"))):
    today = datetime.now(timezone.utc).date().isoformat()
    existing = await db.teacher_attendance.find_one({"teacher_id": user["id"], "date": today})
    if existing and existing.get("check_in"):
        raise HTTPException(400, "Already checked in today")
    rec = {
        "id": _uid(),
        "teacher_id": user["id"],
        "teacher_name": user["full_name"],
        "date": today,
        "check_in": now_iso(),
        "check_out": None,
        "note": payload.note,
        "status": "present",
    }
    if existing:
        await db.teacher_attendance.update_one({"id": existing["id"]}, {"$set": rec})
    else:
        await db.teacher_attendance.insert_one(rec)
    rec.pop("_id", None)
    return rec


@api.post("/attendance/teacher/checkout")
async def teacher_checkout(user=Depends(require_roles("teacher", "hod"))):
    today = datetime.now(timezone.utc).date().isoformat()
    rec = await db.teacher_attendance.find_one({"teacher_id": user["id"], "date": today})
    if not rec:
        raise HTTPException(400, "Not checked in yet")
    await db.teacher_attendance.update_one(
        {"id": rec["id"]}, {"$set": {"check_out": now_iso()}}
    )
    return {"ok": True}


@api.get("/attendance/teacher/me")
async def teacher_own_attendance(user=Depends(require_roles("teacher", "hod"))):
    docs = await db.teacher_attendance.find(
        {"teacher_id": user["id"]}, {"_id": 0}
    ).sort("date", -1).to_list(90)
    return docs


@api.get("/attendance/teacher/all")
async def all_teacher_attendance(user=Depends(require_roles("admin", "hod"))):
    q = {}
    docs = await db.teacher_attendance.find(q, {"_id": 0}).sort("date", -1).to_list(500)
    return docs


@api.post("/attendance/teacher/mark-status")
async def admin_mark_teacher(
    teacher_id: str, status_: Literal["present", "absent", "on_leave"],
    _=Depends(require_roles("admin"))
):
    today = datetime.now(timezone.utc).date().isoformat()
    teacher = await db.users.find_one({"id": teacher_id}, {"_id": 0})
    if not teacher:
        raise HTTPException(404, "Teacher not found")
    rec = {
        "id": _uid(),
        "teacher_id": teacher_id,
        "teacher_name": teacher.get("full_name"),
        "date": today,
        "check_in": None,
        "check_out": None,
        "note": None,
        "status": status_,
    }
    await db.teacher_attendance.update_one(
        {"teacher_id": teacher_id, "date": today},
        {"$set": rec},
        upsert=True,
    )
    return {"ok": True}


# --------------------------------------------------------------------------------------
# Fees
# --------------------------------------------------------------------------------------
@api.post("/fees")
async def create_fee(payload: FeeCreate, _=Depends(require_roles("admin"))):
    doc = {
        "id": _uid(),
        **payload.model_dump(),
        "paid_amount": 0.0,
        "status": "unpaid",
        "payments": [],
        "created_at": now_iso(),
    }
    await db.fees.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/fees")
async def list_fees(student_id: Optional[str] = None, user=Depends(get_current_user)):
    q = {}
    if student_id:
        q["student_id"] = student_id
    if user["role"] == "parent":
        q["student_id"] = {"$in": user.get("child_ids", [])}
    return await db.fees.find(q, {"_id": 0}).sort("due_date", -1).to_list(500)


@api.post("/fees/{fee_id}/pay")
async def pay_fee(fee_id: str, payload: FeePayment, _=Depends(require_roles("admin"))):
    fee = await db.fees.find_one({"id": fee_id})
    if not fee:
        raise HTTPException(404, "Fee not found")
    paid = float(fee.get("paid_amount", 0)) + payload.amount
    new_status: FeeStatus = "paid" if paid >= fee["amount"] else ("partial" if paid > 0 else "unpaid")
    payment_entry = {"amount": payload.amount, "method": payload.method,
                     "note": payload.note, "at": now_iso()}
    await db.fees.update_one(
        {"id": fee_id},
        {"$set": {"paid_amount": paid, "status": new_status},
         "$push": {"payments": payment_entry}},
    )
    updated = await db.fees.find_one({"id": fee_id}, {"_id": 0})
    return updated


# --------------------------------------------------------------------------------------
# Budgets
# --------------------------------------------------------------------------------------
@api.post("/budgets")
async def create_budget(payload: BudgetCreate, user=Depends(require_roles("admin", "hod"))):
    if payload.scope == "annual" and user["role"] != "admin":
        raise HTTPException(403, "Only admin can create annual budget")
    if payload.scope == "department" and user["role"] == "hod":
        # HOD forced to own department
        payload.department = user.get("department")
    doc = {
        "id": _uid(),
        **payload.model_dump(),
        "spent_amount": 0.0,
        "created_by": user["id"],
        "created_at": now_iso(),
    }
    await db.budgets.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/budgets")
async def list_budgets(user=Depends(get_current_user)):
    # Explicit RBAC: Teachers and Parents cannot see budgets
    if user["role"] not in ("admin", "hod"):
        raise HTTPException(403, "Budget data restricted")
    q = {}
    if user["role"] == "hod":
        q = {"$or": [
            {"scope": "department", "department": user.get("department")},
        ]}
    return await db.budgets.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.post("/budgets/expense")
async def add_expense(payload: ExpenseCreate, user=Depends(require_roles("admin", "hod"))):
    budget = await db.budgets.find_one({"id": payload.budget_id})
    if not budget:
        raise HTTPException(404, "Budget not found")
    if user["role"] == "hod" and budget.get("department") != user.get("department"):
        raise HTTPException(403, "Not your department's budget")
    exp = {
        "id": _uid(),
        "budget_id": payload.budget_id,
        "category": payload.category,
        "amount": payload.amount,
        "description": payload.description,
        "created_by": user["id"],
        "created_at": now_iso(),
    }
    await db.expenses.insert_one(exp)
    await db.budgets.update_one(
        {"id": payload.budget_id},
        {"$inc": {"spent_amount": payload.amount}},
    )
    exp.pop("_id", None)
    return exp


@api.get("/budgets/{bid}/expenses")
async def list_expenses(bid: str, user=Depends(require_roles("admin", "hod"))):
    return await db.expenses.find({"budget_id": bid}, {"_id": 0}).to_list(500)


# --------------------------------------------------------------------------------------
# Projects
# --------------------------------------------------------------------------------------
@api.post("/projects")
async def create_project(payload: ProjectCreate, user=Depends(require_roles("admin", "hod"))):
    doc = {"id": _uid(), **payload.model_dump(), "created_at": now_iso()}
    await db.projects.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/projects")
async def list_projects(user=Depends(get_current_user)):
    if user["role"] == "parent":
        raise HTTPException(403, "Restricted")
    q = {}
    if user["role"] == "hod":
        q["department"] = user.get("department")
    return await db.projects.find(q, {"_id": 0}).sort("deadline", 1).to_list(200)


@api.patch("/projects/{pid}")
async def update_project(pid: str, status_: str, _=Depends(require_roles("admin", "hod"))):
    await db.projects.update_one({"id": pid}, {"$set": {"status": status_}})
    return {"ok": True}


# --------------------------------------------------------------------------------------
# Performance
# --------------------------------------------------------------------------------------
@api.post("/performance")
async def add_performance(payload: PerformanceCreate, _=Depends(require_roles("teacher", "hod", "admin"))):
    doc = {"id": _uid(), **payload.model_dump(), "created_at": now_iso()}
    await db.performance.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/performance")
async def list_performance(student_id: Optional[str] = None, user=Depends(get_current_user)):
    q = {}
    if student_id:
        q["student_id"] = student_id
    if user["role"] == "parent":
        q["student_id"] = {"$in": user.get("child_ids", [])}
    return await db.performance.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


# --------------------------------------------------------------------------------------
# Messages / SMS Engine
# --------------------------------------------------------------------------------------
async def _log_message(recipient_user_id: str, recipient_name: str, phone: Optional[str],
                       subject: str, body: str, category: str, delivery: dict):
    doc = {
        "id": _uid(),
        "recipient_user_id": recipient_user_id,
        "recipient_name": recipient_name,
        "phone": phone,
        "subject": subject,
        "body": body,
        "category": category,
        "delivery": delivery,
        "created_at": now_iso(),
        "read": False,
    }
    await db.messages.insert_one(doc)
    return doc


@api.post("/messages/broadcast")
async def broadcast(payload: BroadcastRequest, _=Depends(require_roles("admin"))):
    q = {}
    if payload.audience == "all_staff":
        q = {"role": {"$in": ["admin", "hod", "teacher"]}}
    elif payload.audience == "all_parents":
        q = {"role": "parent"}
    recipients = await db.users.find(q, {"_id": 0, "password_hash": 0}).to_list(2000)
    sent = 0
    for r in recipients:
        delivery = send_sms(r.get("phone") or "", f"{payload.subject}\n{payload.body}")
        await _log_message(r["id"], r["full_name"], r.get("phone"),
                           payload.subject, payload.body, "broadcast", delivery)
        sent += 1
    return {"sent": sent}


@api.post("/messages/send")
async def send_targeted(payload: TargetedMessage, _=Depends(require_roles("admin", "hod"))):
    sent = 0
    for uid in payload.recipient_user_ids:
        r = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
        if not r:
            continue
        delivery = send_sms(r.get("phone") or "", f"{payload.subject}\n{payload.body}")
        await _log_message(uid, r["full_name"], r.get("phone"),
                           payload.subject, payload.body, "targeted", delivery)
        sent += 1
    return {"sent": sent}


@api.get("/messages")
async def list_messages(user=Depends(get_current_user)):
    q = {}
    if user["role"] != "admin":
        q["recipient_user_id"] = user["id"]
    return await db.messages.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/messages/{mid}/read")
async def mark_read(mid: str, user=Depends(get_current_user)):
    await db.messages.update_one({"id": mid}, {"$set": {"read": True}})
    return {"ok": True}


# --------------------------------------------------------------------------------------
# Scheduled tasks: fee reminders + 3-week attendance summary
# --------------------------------------------------------------------------------------
async def send_monthly_fee_reminders():
    """Runs monthly. Finds unpaid/partial fees past due date and SMS parents."""
    log.info("Cron: send_monthly_fee_reminders start")
    today = datetime.now(timezone.utc).date().isoformat()
    fees = await db.fees.find({"status": {"$in": ["unpaid", "partial"]},
                               "due_date": {"$lte": today}}).to_list(2000)
    count = 0
    for f in fees:
        student = await db.students.find_one({"id": f["student_id"]})
        if not student:
            continue
        parent_uid = student.get("parent_user_id")
        parent = await db.users.find_one({"id": parent_uid}) if parent_uid else None
        subject = f"Fee Reminder: {f['term_label']}"
        body = (f"Dear {student['guardian']['name']}, "
                f"Fee for {student['full_name']} for {f['term_label']} is outstanding. "
                f"Balance: ${f['amount'] - f.get('paid_amount',0):.2f}. Please pay soon.")
        phone = student["guardian"].get("phone")
        delivery = send_sms(phone or "", body)
        await _log_message(parent_uid or "", student['guardian']['name'], phone,
                           subject, body, "fee_reminder", delivery)
        count += 1
    log.info(f"Cron: sent {count} fee reminders")
    return count


async def send_attendance_summary_3_weeks():
    """Runs every 3 weeks. Aggregates per-student attendance and messages parents."""
    log.info("Cron: send_attendance_summary_3_weeks start")
    since = (datetime.now(timezone.utc) - timedelta(days=21)).isoformat()
    students = await db.students.find({}).to_list(5000)
    count = 0
    for s in students:
        records = await db.student_attendance.find(
            {"student_id": s["id"], "marked_at": {"$gte": since}}
        ).to_list(1000)
        total = len(records)
        if total == 0:
            continue
        present = sum(1 for r in records if r["status"] == "present")
        absent = sum(1 for r in records if r["status"] == "absent")
        late = sum(1 for r in records if r["status"] == "late")
        pct = (present / total) * 100
        subject = "3-Week Attendance Summary"
        body = (f"Dear {s['guardian']['name']}, attendance summary for {s['full_name']} "
                f"(last 3 weeks): Present {present}, Absent {absent}, Late {late}. "
                f"Attendance rate: {pct:.1f}%.")
        phone = s["guardian"].get("phone")
        delivery = send_sms(phone or "", body)
        await _log_message(s.get("parent_user_id") or "", s['guardian']['name'], phone,
                           subject, body, "attendance_summary", delivery)
        count += 1
    log.info(f"Cron: sent {count} attendance summaries")
    return count


@api.post("/cron/fee-reminders")
async def trigger_fee_reminders(_=Depends(require_roles("admin"))):
    n = await send_monthly_fee_reminders()
    return {"sent": n}


@api.post("/cron/attendance-summary")
async def trigger_attendance_summary(_=Depends(require_roles("admin"))):
    n = await send_attendance_summary_3_weeks()
    return {"sent": n}


# --------------------------------------------------------------------------------------
# Dashboard stats
# --------------------------------------------------------------------------------------
@api.get("/dashboard/admin")
async def admin_dashboard(_=Depends(require_roles("admin"))):
    total_students = await db.students.count_documents({})
    total_teachers = await db.users.count_documents({"role": "teacher"})
    total_classes = await db.classes.count_documents({})
    unpaid_fees = await db.fees.count_documents({"status": {"$in": ["unpaid", "partial"]}})
    on_leave = await db.users.count_documents({"role": "teacher", "on_leave": True})
    today = datetime.now(timezone.utc).date().isoformat()
    present_today = await db.teacher_attendance.count_documents({"date": today, "status": "present"})
    return {
        "total_students": total_students,
        "total_teachers": total_teachers,
        "total_classes": total_classes,
        "unpaid_fees": unpaid_fees,
        "teachers_on_leave": on_leave,
        "teachers_present_today": present_today,
    }


@api.get("/dashboard/hod")
async def hod_dashboard(user=Depends(require_roles("hod"))):
    dept = user.get("department")
    teachers = await db.users.count_documents({"role": "teacher", "department": dept})
    budgets = await db.budgets.find({"department": dept}, {"_id": 0}).to_list(20)
    total = sum(b.get("total_amount", 0) for b in budgets)
    spent = sum(b.get("spent_amount", 0) for b in budgets)
    projects = await db.projects.count_documents({"department": dept})
    return {
        "department": dept,
        "teachers_in_dept": teachers,
        "budget_total": total,
        "budget_spent": spent,
        "active_projects": projects,
    }


@api.get("/dashboard/teacher")
async def teacher_dashboard(user=Depends(require_roles("teacher"))):
    today = datetime.now(timezone.utc).date().isoformat()
    my_lectures = await db.lectures.count_documents({"teacher_id": user["id"]})
    today_att = await db.teacher_attendance.find_one({"teacher_id": user["id"], "date": today})
    return {
        "my_lectures": my_lectures,
        "checked_in": bool(today_att and today_att.get("check_in")),
        "checked_out": bool(today_att and today_att.get("check_out")),
    }


@api.get("/dashboard/parent")
async def parent_dashboard(user=Depends(require_roles("parent"))):
    kids = await db.students.find({"id": {"$in": user.get("child_ids", [])}},
                                  {"_id": 0}).to_list(20)
    unpaid = await db.fees.count_documents({
        "student_id": {"$in": user.get("child_ids", [])},
        "status": {"$in": ["unpaid", "partial"]}
    })
    unread = await db.messages.count_documents({"recipient_user_id": user["id"], "read": False})
    return {"children": kids, "unpaid_fees": unpaid, "unread_messages": unread}


# --------------------------------------------------------------------------------------
# Demo seeding
# --------------------------------------------------------------------------------------
async def seed_demo_data():
    if await db.users.count_documents({}) > 0:
        log.info("Seed skipped — data exists")
        return
    log.info("Seeding demo data...")

    # Users
    admin_id, hod_id, t1_id, t2_id, p1_id, p2_id = [_uid() for _ in range(6)]
    users = [
        {"id": admin_id, "email": "admin@eduflow.io", "password_hash": hash_password("admin123"),
         "full_name": "Priya Admin", "role": "admin", "phone": "+15551110001",
         "department": None, "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
        {"id": hod_id, "email": "hod@eduflow.io", "password_hash": hash_password("hod123"),
         "full_name": "Rajesh Kumar", "role": "hod", "phone": "+15551110002",
         "department": "Science", "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
        {"id": t1_id, "email": "teacher@eduflow.io", "password_hash": hash_password("teacher123"),
         "full_name": "Sara Ahmed", "role": "teacher", "phone": "+15551110003",
         "department": "Science", "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
        {"id": t2_id, "email": "teacher2@eduflow.io", "password_hash": hash_password("teacher123"),
         "full_name": "David Chen", "role": "teacher", "phone": "+15551110004",
         "department": "Mathematics", "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
        {"id": p1_id, "email": "parent@eduflow.io", "password_hash": hash_password("parent123"),
         "full_name": "Maria Lopez", "role": "parent", "phone": "+15551110005",
         "department": None, "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
        {"id": p2_id, "email": "parent2@eduflow.io", "password_hash": hash_password("parent123"),
         "full_name": "John Smith", "role": "parent", "phone": "+15551110006",
         "department": None, "subject_ids": [], "on_leave": False, "child_ids": [], "created_at": now_iso()},
    ]
    await db.users.insert_many(users)

    # Classes & Subjects
    class1 = {"id": _uid(), "name": "Grade 8-A", "grade": "8", "section": "A", "created_at": now_iso()}
    class2 = {"id": _uid(), "name": "Grade 9-B", "grade": "9", "section": "B", "created_at": now_iso()}
    await db.classes.insert_many([class1, class2])

    subj1 = {"id": _uid(), "name": "Biology", "code": "BIO101", "department": "Science", "created_at": now_iso()}
    subj2 = {"id": _uid(), "name": "Algebra", "code": "MAT201", "department": "Mathematics", "created_at": now_iso()}
    subj3 = {"id": _uid(), "name": "Chemistry", "code": "CHE101", "department": "Science", "created_at": now_iso()}
    await db.subjects.insert_many([subj1, subj2, subj3])

    await db.users.update_one({"id": t1_id}, {"$set": {"subject_ids": [subj1["id"], subj3["id"]]}})
    await db.users.update_one({"id": t2_id}, {"$set": {"subject_ids": [subj2["id"]]}})

    # Students
    students = []
    student_ids = []
    for i, name in enumerate(["Aarav Lopez", "Meera Lopez", "Lucas Smith", "Emma Smith",
                              "Ravi Patel", "Sofia Garcia", "Ken Tanaka", "Zara Khan"]):
        sid = _uid()
        student_ids.append(sid)
        parent_uid = p1_id if i < 2 else (p2_id if i < 4 else None)
        parent_name = "Maria Lopez" if i < 2 else ("John Smith" if i < 4 else "Guardian")
        parent_phone = "+15551110005" if i < 2 else ("+15551110006" if i < 4 else "+15550000000")
        students.append({
            "id": sid,
            "full_name": name,
            "class_id": class1["id"] if i < 4 else class2["id"],
            "roll_number": f"R{i+1:03d}",
            "date_of_birth": "2011-05-10",
            "guardian": {"name": parent_name, "phone": parent_phone,
                         "email": None, "relation": "parent"},
            "parent_user_id": parent_uid,
            "created_at": now_iso(),
        })
    await db.students.insert_many(students)
    await db.users.update_one({"id": p1_id}, {"$set": {"child_ids": student_ids[:2]}})
    await db.users.update_one({"id": p2_id}, {"$set": {"child_ids": student_ids[2:4]}})

    # Lectures
    lectures = [
        {"id": _uid(), "subject_id": subj1["id"], "class_id": class1["id"],
         "teacher_id": t1_id, "scheduled_at": now_iso(), "duration_min": 45,
         "topic": "Cell Structure", "created_at": now_iso()},
        {"id": _uid(), "subject_id": subj3["id"], "class_id": class1["id"],
         "teacher_id": t1_id, "scheduled_at": now_iso(), "duration_min": 45,
         "topic": "Periodic Table", "created_at": now_iso()},
        {"id": _uid(), "subject_id": subj2["id"], "class_id": class2["id"],
         "teacher_id": t2_id, "scheduled_at": now_iso(), "duration_min": 45,
         "topic": "Linear Equations", "created_at": now_iso()},
    ]
    await db.lectures.insert_many(lectures)

    # Fees (some unpaid, some paid)
    fees = []
    today = datetime.now(timezone.utc).date()
    for i, sid in enumerate(student_ids):
        fees.append({
            "id": _uid(), "student_id": sid, "term_label": "Term 1 2026",
            "amount": 1200.0, "due_date": (today - timedelta(days=5)).isoformat(),
            "paid_amount": 1200.0 if i % 3 == 0 else (500.0 if i % 3 == 1 else 0.0),
            "status": "paid" if i % 3 == 0 else ("partial" if i % 3 == 1 else "unpaid"),
            "payments": [], "created_at": now_iso(),
        })
    await db.fees.insert_many(fees)

    # Budgets
    budgets = [
        {"id": _uid(), "scope": "annual", "department": None, "fiscal_year": "2026",
         "total_amount": 500000.0, "spent_amount": 125000.0,
         "notes": "Annual school budget", "created_by": admin_id, "created_at": now_iso()},
        {"id": _uid(), "scope": "department", "department": "Science", "fiscal_year": "2026",
         "total_amount": 80000.0, "spent_amount": 22000.0,
         "notes": "Science dept equipment", "created_by": hod_id, "created_at": now_iso()},
        {"id": _uid(), "scope": "department", "department": "Mathematics", "fiscal_year": "2026",
         "total_amount": 45000.0, "spent_amount": 8000.0,
         "notes": "Math dept resources", "created_by": admin_id, "created_at": now_iso()},
    ]
    await db.budgets.insert_many(budgets)

    # Projects
    projects = [
        {"id": _uid(), "title": "Science Fair 2026", "description": "Annual science exhibition.",
         "department": "Science", "deadline": (today + timedelta(days=60)).isoformat(),
         "owner_id": hod_id, "status": "in_progress", "created_at": now_iso()},
        {"id": _uid(), "title": "Library Expansion", "description": "Add 2000 new books.",
         "department": None, "deadline": (today + timedelta(days=120)).isoformat(),
         "owner_id": admin_id, "status": "planned", "created_at": now_iso()},
    ]
    await db.projects.insert_many(projects)

    # Some sample attendance history
    attendance_records = []
    for sid in student_ids[:4]:
        for days_back in range(1, 15):
            attendance_records.append({
                "id": _uid(), "lecture_id": lectures[0]["id"], "student_id": sid,
                "class_id": class1["id"], "subject_id": subj1["id"], "teacher_id": t1_id,
                "status": "present" if days_back % 4 != 0 else "absent",
                "marked_at": (datetime.now(timezone.utc) - timedelta(days=days_back)).isoformat(),
            })
    await db.student_attendance.insert_many(attendance_records)

    # A welcome message for each parent
    for pid, pname, phone in [(p1_id, "Maria Lopez", "+15551110005"),
                               (p2_id, "John Smith", "+15551110006")]:
        await _log_message(pid, pname, phone,
                           "Welcome to EduFlow",
                           "Your parent account is ready. You'll receive fee & attendance updates here.",
                           "welcome", {"channel": "mock", "delivered": True})

    log.info("Seed complete")


# --------------------------------------------------------------------------------------
# App wiring
# --------------------------------------------------------------------------------------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

scheduler = AsyncIOScheduler()


@app.on_event("startup")
async def _startup():
    await seed_demo_data()
    # Monthly fee reminders: 9am on the 1st of each month
    scheduler.add_job(send_monthly_fee_reminders, "cron", day=1, hour=9)
    # Every 3 weeks: on Monday every 3rd week at 8am
    scheduler.add_job(send_attendance_summary_3_weeks, "interval", weeks=3)
    scheduler.start()
    log.info("EduFlow ready. Scheduler started.")


@app.on_event("shutdown")
async def _shutdown():
    scheduler.shutdown(wait=False)
    client.close()


@api.get("/")
async def root():
    return {"service": "EduFlow", "status": "ok"}
