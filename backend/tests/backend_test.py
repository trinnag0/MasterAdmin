"""EduFlow Backend Tests - Auth, RBAC, attendance, fees, budgets, messages, crons."""
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://student-welfare-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

CREDS = {
    "admin": ("admin@eduflow.io", "admin123"),
    "hod": ("hod@eduflow.io", "hod123"),
    "teacher": ("teacher@eduflow.io", "teacher123"),
    "parent": ("parent@eduflow.io", "parent123"),
}


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)
    return r


@pytest.fixture(scope="module")
def tokens():
    out = {}
    for role, (e, p) in CREDS.items():
        r = _login(e, p)
        assert r.status_code == 200, f"login failed for {role}: {r.status_code} {r.text}"
        data = r.json()
        assert "token" in data and "user" in data
        assert data["user"]["role"].lower() == role
        out[role] = data["token"]
    return out


def _h(t):
    return {"Authorization": f"Bearer {t}"}


# --- Auth ---
class TestAuth:
    @pytest.mark.parametrize("role", list(CREDS.keys()))
    def test_login_all_roles(self, role):
        e, p = CREDS[role]
        r = _login(e, p)
        assert r.status_code == 200
        j = r.json()
        assert j["user"]["role"].lower() == role
        assert isinstance(j["token"], str) and len(j["token"]) > 10

    def test_login_bad_password(self):
        r = _login("admin@eduflow.io", "wrong")
        assert r.status_code in (400, 401)


# --- Dashboards ---
class TestDashboards:
    @pytest.mark.parametrize("role", ["admin", "hod", "teacher", "parent"])
    def test_dashboard(self, tokens, role):
        r = requests.get(f"{API}/dashboard/{role}", headers=_h(tokens[role]), timeout=15)
        assert r.status_code == 200, f"{role} dash: {r.status_code} {r.text[:200]}"
        assert isinstance(r.json(), dict)


# --- RBAC ---
class TestRBAC:
    def test_teacher_cannot_view_budgets(self, tokens):
        r = requests.get(f"{API}/budgets", headers=_h(tokens["teacher"]), timeout=10)
        assert r.status_code == 403
        assert "Budget data restricted" in r.text

    def test_parent_cannot_view_budgets(self, tokens):
        r = requests.get(f"{API}/budgets", headers=_h(tokens["parent"]), timeout=10)
        assert r.status_code == 403

    def test_admin_can_view_budgets(self, tokens):
        r = requests.get(f"{API}/budgets", headers=_h(tokens["admin"]), timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# --- Teacher check-in/out & attendance ---
class TestTeacherFlows:
    def test_teacher_checkin_checkout(self, tokens):
        r1 = requests.post(f"{API}/attendance/teacher/checkin", headers=_h(tokens["teacher"]), timeout=10)
        assert r1.status_code in (200, 201), r1.text
        r2 = requests.post(f"{API}/attendance/teacher/checkout", headers=_h(tokens["teacher"]), timeout=10)
        assert r2.status_code in (200, 201), r2.text

    def test_teacher_mark_own_lecture_attendance(self, tokens):
        lec = requests.get(f"{API}/lectures", headers=_h(tokens["teacher"]), timeout=10)
        assert lec.status_code == 200, lec.text
        lectures = lec.json()
        assert len(lectures) > 0, "no lectures returned for teacher"
        lecture = lectures[0]
        lecture_id = lecture.get("id") or lecture.get("_id")
        # get students in class
        students_r = requests.get(f"{API}/students", headers=_h(tokens["teacher"]), timeout=10)
        assert students_r.status_code == 200
        students = students_r.json()
        entries = [{"student_id": s.get("id") or s.get("_id"), "status": "present"} for s in students[:3]]
        payload = {"lecture_id": lecture_id, "entries": entries}
        r = requests.post(f"{API}/attendance/student", json=payload, headers=_h(tokens["teacher"]), timeout=15)
        assert r.status_code in (200, 201), r.text

    def test_teacher_forbidden_other_lecture(self, tokens):
        # Get all lectures via admin
        all_lec = requests.get(f"{API}/lectures", headers=_h(tokens["admin"]), timeout=10).json()
        my_lec = requests.get(f"{API}/lectures", headers=_h(tokens["teacher"]), timeout=10).json()
        my_ids = {l.get("id") or l.get("_id") for l in my_lec}
        other = next((l for l in all_lec if (l.get("id") or l.get("_id")) not in my_ids), None)
        if not other:
            pytest.skip("No other-teacher lecture available to test forbidden case")
        payload = {"lecture_id": other.get("id") or other.get("_id"), "entries": []}
        r = requests.post(f"{API}/attendance/student", json=payload, headers=_h(tokens["teacher"]), timeout=10)
        assert r.status_code == 403, f"expected 403 got {r.status_code} {r.text[:200]}"


# --- Parent scoping ---
class TestParent:
    def test_parent_students_scoped(self, tokens):
        r = requests.get(f"{API}/students", headers=_h(tokens["parent"]), timeout=10)
        assert r.status_code == 200
        students = r.json()
        assert isinstance(students, list)
        # parent should have limited set (children only), not the full class
        admin_students = requests.get(f"{API}/students", headers=_h(tokens["admin"]), timeout=10).json()
        assert len(students) <= len(admin_students)
        assert len(students) >= 1


# --- Fees payment status transitions ---
class TestFees:
    def test_fee_payment_transitions(self, tokens):
        fees = requests.get(f"{API}/fees", headers=_h(tokens["admin"]), timeout=10).json()
        assert isinstance(fees, list) and len(fees) > 0
        target = next((f for f in fees if f.get("status") in ("unpaid", "partial")), None)
        assert target, "no unpaid/partial fee to test"
        fee_id = target.get("id") or target.get("_id")
        total = target["total_amount"]
        already = target.get("paid_amount", 0)
        # partial
        part = max(1, (total - already) // 2)
        r1 = requests.post(f"{API}/fees/{fee_id}/pay", json={"amount": part}, headers=_h(tokens["admin"]), timeout=10)
        assert r1.status_code == 200, r1.text
        # pay remaining
        remaining = total - already - part
        if remaining > 0:
            r2 = requests.post(f"{API}/fees/{fee_id}/pay", json={"amount": remaining}, headers=_h(tokens["admin"]), timeout=10)
            assert r2.status_code == 200, r2.text
        # verify
        after = requests.get(f"{API}/fees", headers=_h(tokens["admin"]), timeout=10).json()
        updated = next(f for f in after if (f.get("id") or f.get("_id")) == fee_id)
        assert updated["status"] == "paid"
        assert updated["paid_amount"] == total


# --- Broadcast / Messages ---
class TestBroadcast:
    def test_broadcast_all_parents(self, tokens):
        r = requests.post(
            f"{API}/messages/broadcast",
            json={"audience": "all_parents", "subject": "TEST_BROADCAST", "body": "hello"},
            headers=_h(tokens["admin"]),
            timeout=15,
        )
        assert r.status_code in (200, 201), r.text
        j = r.json()
        # look for count-like field
        count = j.get("sent") or j.get("recipients") or j.get("count") or 0
        assert count >= 1, f"expected at least 1 recipient, got {j}"


# --- Crons ---
class TestCrons:
    def test_fee_reminders(self, tokens):
        r = requests.post(f"{API}/cron/fee-reminders", headers=_h(tokens["admin"]), timeout=20)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j.get("sent", 0) > 0, f"expected sent>0, got {j}"

    def test_attendance_summary(self, tokens):
        r = requests.post(f"{API}/cron/attendance-summary", headers=_h(tokens["admin"]), timeout=20)
        assert r.status_code == 200, r.text
        j = r.json()
        assert "sent" in j


# --- HOD budgets ---
class TestHOD:
    def test_hod_create_budget_and_expense(self, tokens):
        payload = {"name": "TEST_dept_budget", "total_amount": 5000, "period": "annual"}
        r = requests.post(f"{API}/budgets", json=payload, headers=_h(tokens["hod"]), timeout=10)
        assert r.status_code in (200, 201), r.text
        budget = r.json()
        bid = budget.get("id") or budget.get("_id")
        assert bid
        before_spent = budget.get("spent_amount", 0)
        r2 = requests.post(
            f"{API}/budgets/expense",
            json={"budget_id": bid, "amount": 250, "description": "TEST_expense"},
            headers=_h(tokens["hod"]),
            timeout=10,
        )
        assert r2.status_code in (200, 201), r2.text
        listing = requests.get(f"{API}/budgets", headers=_h(tokens["hod"]), timeout=10).json()
        updated = next((b for b in listing if (b.get("id") or b.get("_id")) == bid), None)
        assert updated is not None
        assert updated.get("spent_amount", 0) == before_spent + 250
