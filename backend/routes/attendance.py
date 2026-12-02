from flask import Blueprint, request, g
from extensions import db
from models import Attendance, SchoolClass
from services.results_service import roster
from utils import tenant, err, body, clean_text, parse_date, audit, local_today

bp = Blueprint("attendance", __name__)


def _scope():
    a = request.args if request.method in ("GET", "DELETE") else body()
    section, cls = clean_text(a.get("section"), 60), clean_text(a.get("class_name"), 60)
    day = parse_date(a.get("date"), local_today())
    if not SchoolClass.query.filter_by(school_id=g.school_id, section=section, name=cls).first():
        return None, "Please choose a valid section and class."
    return (section, cls, day), None


def _summary(school_id, section, cls, day):
    rows = Attendance.query.filter_by(school_id=school_id, section=section, class_name=cls, date=day).all()
    p = sum(1 for r in rows if r.status == "present")
    a = len(rows) - p
    return {"present": p, "absent": a, "text": f"{p} Present, {a} Absent"}


@bp.get("")
@tenant()
def get_attendance():
    sc, e = _scope()
    if e: return err(e)
    section, cls, day = sc
    marks = {r.student_id: r.status for r in Attendance.query.filter_by(school_id=g.school_id, section=section, class_name=cls, date=day)}
    return {"date": day.isoformat(), "students": [{"id": s.id, "name": s.name, "photo_url": s.photo_url, "status": marks.get(s.id)}
                                                   for s in roster(g.school_id, section, cls)],
            "summary": _summary(g.school_id, section, cls, day)}


@bp.post("")
@tenant()
def save_attendance():
    sc, e = _scope()
    if e: return err(e)
    section, cls, day = sc
    records = body().get("records")
    if not isinstance(records, list) or not records: return err("There are no students to save.")
    ids = {s.id for s in roster(g.school_id, section, cls)}
    existing = {r.student_id: r for r in Attendance.query.filter_by(school_id=g.school_id, section=section, class_name=cls, date=day)}
    for r in records:
        sid, status = r.get("student_id"), r.get("status")
        if sid not in ids or status not in ("present", "absent"): return err("Some attendance records are not valid.")
        if sid in existing: existing[sid].status = status
        else: db.session.add(Attendance(school_id=g.school_id, student_id=sid, section=section, class_name=cls, date=day, status=status))
    audit(f"Saved attendance: {section} - {cls}, {day}")
    db.session.commit()
    s = _summary(g.school_id, section, cls, day)
    return {"summary": s, "message": f"Attendance saved. {s['text']}"}


@bp.delete("")
@tenant()
def delete_attendance():
    sc, e = _scope()
    if e: return err(e)
    section, cls, day = sc
    Attendance.query.filter_by(school_id=g.school_id, section=section, class_name=cls, date=day).delete()
    audit(f"Cleared attendance: {section} - {cls}, {day}")
    db.session.commit()
    return {"message": "Attendance cleared."}
