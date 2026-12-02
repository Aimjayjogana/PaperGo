"""Demo data for `flask seed`. Never runs in production."""
from datetime import timedelta
import click
from werkzeug.security import generate_password_hash
from extensions import db
from models import (School, SchoolSection, SchoolClass, Student, StudentEnrollment, FeeStructure, Fee, Attendance, Teacher,
                    Payment, AiUsage, AuditLog, Result)
from config import STARTER_CLASSES
from services.results_service import build_report_sheets
from utils_time import utcnow, local_today

PW = "Password123"
FEES = {"Primary": 20000, "Junior Secondary": 30000, "Senior Secondary": 38000, "Islamiyya": 5000}


def wipe():
    for m in (Result, Attendance, Fee, FeeStructure, StudentEnrollment, Student, Teacher, SchoolClass, SchoolSection,
              Payment, AiUsage, AuditLog):
        m.query.delete()
    from models import ReportSheet
    ReportSheet.query.delete()
    School.query.delete()
    db.session.commit()


def make_school(name, owner, email, phone, address, sections, plan, sub_days=None, trial_days=None, mode="average"):
    now = utcnow()
    s = School(name=name, owner_name=owner, email=email, phone=phone, address=address, password_hash=generate_password_hash(PW),
               plan=plan, status="active", current_term="First Term", current_session="2026/2027", result_mode=mode,
               trial_ends_at=now + timedelta(days=trial_days if trial_days is not None else -1),
               subscription_ends_at=now + timedelta(days=sub_days) if sub_days else None,
               created_at=now - timedelta(days=20))
    db.session.add(s)
    db.session.flush()
    for sec in sections:
        db.session.add(SchoolSection(school_id=s.id, name=sec))
        for i, c in enumerate(STARTER_CLASSES[sec], 1):
            db.session.add(SchoolClass(school_id=s.id, section=sec, name=c))
            db.session.add(FeeStructure(school_id=s.id, section=sec, class_name=c, amount=FEES[sec] + i * 1000 * (sec != "Islamiyya")))
    db.session.flush()
    return s


def add_student(school, name, gender, phone, enrollments, n):
    st = Student(school_id=school.id, name=name, gender=gender, parent_phone=phone, admission_no=f"ADM/2026/{n:04d}")
    db.session.add(st)
    db.session.flush()
    for sec, cls in enrollments:
        db.session.add(StudentEnrollment(school_id=school.id, student_id=st.id, section=sec, class_name=cls))
    return st


def pay(school, st, sec, cls, amount, days_ago, n, method="Cash"):
    day = local_today() - timedelta(days=days_ago)
    db.session.add(Fee(school_id=school.id, student_id=st.id, section=sec, class_name=cls, amount=amount, term="First Term",
                       session="2026/2027", method=method, receipt_no=f"RCPT-{local_today().year}-{n:03d}", paid_on=day,
                       created_by=school.owner_name))


def run_seed():
    wipe()
    logins = []
    # ---- School 1: all four sections, Big plan ----
    s1 = make_school("Al-Noor Academy", "Hajiya Amina Bello", "admin@alnoor.test", "08031234567", "12 Zoo Road, Kano",
                     ["Primary", "Junior Secondary", "Senior Secondary", "Islamiyya"], "big", sub_days=25, mode="position")
    fatima = add_student(s1, "Fatima Musa", "Female", "08030000001", [("Primary", "Primary 3"), ("Islamiyya", "Islamiyya 2")], 1)
    yusuf = add_student(s1, "Yusuf Abdullahi", "Male", "08030000002", [("Junior Secondary", "JSS 2"), ("Islamiyya", "Islamiyya 1")], 2)
    aisha = add_student(s1, "Aisha Garba", "Female", "08030000003", [("Islamiyya", "Islamiyya 1")], 3)
    p3 = [("Zainab Bello", "Female"), ("Ibrahim Sani", "Male"), ("Maryam Ado", "Female"), ("Abdullahi Garba", "Male"),
          ("Hauwa Ibrahim", "Female"), ("Usman Kabir", "Male"), ("Sadiq Lawal", "Male")]
    p3_students = [fatima] + [add_student(s1, n, g, f"0803000{10 + i:04d}", [("Primary", "Primary 3")], 4 + i) for i, (n, g) in enumerate(p3)]
    others = [add_student(s1, n, g, f"0805000{i:04d}", [("Senior Secondary", "SSS 1")], 20 + i)
              for i, (n, g) in enumerate([("Khadija Umar", "Female"), ("Bashir Yakubu", "Male"), ("Nafisa Idris", "Female")])]
    # fees: full, partial, none
    pay(s1, fatima, "Primary", "Primary 3", 23000, 0, 1)
    pay(s1, fatima, "Islamiyya", "Islamiyya 2", 3000, 1, 2, "Transfer")
    pay(s1, yusuf, "Junior Secondary", "JSS 2", 20000, 2, 3, "Transfer")
    pay(s1, p3_students[1], "Primary", "Primary 3", 23000, 3, 4)
    pay(s1, p3_students[2], "Primary", "Primary 3", 12000, 4, 5)
    pay(s1, others[0], "Senior Secondary", "SSS 1", 39000, 5, 6, "Transfer")
    pay(s1, p3_students[3], "Primary", "Primary 3", 23000, 0, 7)
    # attendance (today and yesterday) for Primary 3
    for d in (0, 1):
        for i, st in enumerate(p3_students):
            db.session.add(Attendance(school_id=s1.id, student_id=st.id, section="Primary", class_name="Primary 3",
                                      date=local_today() - timedelta(days=d), status="absent" if (i + d) % 5 == 4 else "present"))
    # teacher
    db.session.add(Teacher(school_id=s1.id, name="Malam Sani Danjuma", email="teacher@alnoor.test", password_hash=generate_password_hash(PW)))
    # Primary 3 results: Fatima and Zainab tie for 1st -> positions 1, 1, 3, 4, 5, 6, 7, 8
    subjects = ["English", "Mathematics", "Basic Science", "Social Studies", "Hausa", "Islamic Studies"]
    totals = {"Fatima Musa": [88, 92, 85, 90, 80, 95], "Zainab Bello": [90, 85, 92, 88, 85, 90],
              "Ibrahim Sani": [80, 78, 85, 82, 75, 88], "Maryam Ado": [75, 80, 70, 78, 72, 85],
              "Abdullahi Garba": [70, 65, 72, 68, 66, 74], "Hauwa Ibrahim": [65, 60, 68, 62, 64, 70],
              "Usman Kabir": [55, 58, 50, 60, 52, 62], "Sadiq Lawal": [45, 40, 48, 42, 50, 44]}
    for st in p3_students:
        for subj, tot in zip(subjects, totals[st.name]):
            test = round(tot * 0.4)
            db.session.add(Result(school_id=s1.id, student_id=st.id, section="Primary", class_name="Primary 3", term="First Term",
                                  session="2026/2027", subject=subj, test=test, exam=tot - test, total=tot))
    db.session.flush()
    build_report_sheets(s1.id, "Primary", "Primary 3", "First Term", "2026/2027")
    db.session.add(Payment(school_id=s1.id, plan="big", amount=20000, reference="DEMO-AL-NOOR-1", status="success",
                           method="paystack", paid_at=utcnow() - timedelta(days=5)))
    db.session.add(AiUsage(school_id=s1.id, kind="students", images=4))
    db.session.add(AiUsage(school_id=s1.id, kind="results", images=6))
    db.session.add(AuditLog(school_id=s1.id, user_name=s1.owner_name, action="Seeded demo data"))
    logins += [("Al-Noor Academy (Big plan, 4 sections)", "admin@alnoor.test"), ("  Teacher account", "teacher@alnoor.test")]

    # ---- School 2: Primary + Islamiyya, Small plan ----
    s2 = make_school("Bright Future School", "Mr. Kabiru Lawan", "admin@brightfuture.test", "08099887766", "5 Gwarzo Road, Kano",
                     ["Primary", "Islamiyya"], "small", sub_days=10)
    k = [add_student(s2, n, g, f"0809000{i:04d}", [("Primary", "Primary 1"), ("Islamiyya", "Islamiyya 1")], 1 + i)
         for i, (n, g) in enumerate([("Sa'adatu Aliyu", "Female"), ("Nura Hassan", "Male")])]
    pay(s2, k[0], "Primary", "Primary 1", 21000, 1, 1, "Transfer")
    logins.append(("Bright Future School (Small plan)", "admin@brightfuture.test"))

    # ---- School 3: free trial ----
    s3 = make_school("Hikma Model Islamiyya", "Malam Garba Shehu", "admin@hikma.test", "07011223344", "Gezawa, Kano State",
                     ["Islamiyya"], "trial", trial_days=9)
    add_student(s3, "Amina Shehu", "Female", "07010000001", [("Islamiyya", "Islamiyya 3")], 1)
    logins.append(("Hikma Model Islamiyya (free trial)", "admin@hikma.test"))

    db.session.commit()
    click.echo("\nDemo data loaded. Demo logins (password for all: %s):" % PW)
    for label, email in logins:
        click.echo(f"  {label}: {email}")
    click.echo("\nSuper admin: run `flask create-superadmin` (uses SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD).")
