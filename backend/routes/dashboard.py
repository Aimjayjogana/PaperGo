from datetime import timedelta
from flask import Blueprint, g
from sqlalchemy import func
from extensions import db
from models import Student, Fee, Attendance, AuditLog, FeeStructure, StudentEnrollment
from utils import tenant, local_today

bp = Blueprint("dashboard", __name__)


@bp.get("")
@tenant()
def dashboard():
    sid, today = g.school_id, local_today()
    out = {
        "students": Student.query.filter_by(school_id=sid).count(),
        "present_today": Attendance.query.filter_by(school_id=sid, date=today, status="present").count(),
        "absent_today": Attendance.query.filter_by(school_id=sid, date=today, status="absent").count(),
        "term": g.school.current_term, "session": g.school.current_session,
    }
    if g.role == "admin":  # money figures are hidden from teachers
        start = today - timedelta(days=6)
        rows = db.session.query(Fee.paid_on, func.sum(Fee.amount)).filter(Fee.school_id == sid, Fee.paid_on >= start).group_by(Fee.paid_on).all()
        by = {str(d): int(a) for d, a in rows}
        week = [{"date": str(start + timedelta(days=i)), "amount": by.get(str(start + timedelta(days=i)), 0)} for i in range(7)]
        out["fees_today"] = by.get(str(today), 0)
        out["fees_week"] = week
        expected = {(f.section, f.class_name): f.amount for f in FeeStructure.query.filter_by(school_id=sid)}
        paid = {(a, b): int(c) for a, b, c in db.session.query(Fee.student_id, Fee.section, func.sum(Fee.amount)).filter_by(
            school_id=sid, term=g.school.current_term, session=g.school.current_session).group_by(Fee.student_id, Fee.section)}
        owing = 0
        for e in StudentEnrollment.query.filter_by(school_id=sid):
            exp = expected.get((e.section, e.class_name), 0)
            if exp: owing += max(0, exp - paid.get((e.student_id, e.section), 0))
        out["fees_owing"] = owing
    logs = AuditLog.query.filter_by(school_id=sid).order_by(AuditLog.id.desc()).limit(8).all()
    out["recent"] = [{"action": l.action, "user": l.user_name, "at": l.created_at.isoformat() + "Z"} for l in logs]
    return out
