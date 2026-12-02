from datetime import datetime
from flask import Blueprint, request, g
from extensions import db
from models import Student, StudentEnrollment, SchoolClass
from services import cloudinary_service
from utils import tenant, err, body, clean_text, clean_phone, valid_phone, audit, read_image

bp = Blueprint("students", __name__)


def check_enrollments(school_id, items):
    """1 or 2 enrollments, different sections, each class must exist in THIS school."""
    if not isinstance(items, list) or not 1 <= len(items) <= 2:
        return None, "Choose one section and class (or two sections)."
    out, seen = [], set()
    for it in items:
        sec, cls = clean_text(it.get("section"), 60), clean_text(it.get("class_name"), 60)
        if not SchoolClass.query.filter_by(school_id=school_id, section=sec, name=cls).first():
            return None, "Please choose a valid section and class."
        if sec in seen:
            return None, "A student cannot be in the same section twice."
        seen.add(sec)
        out.append((sec, cls))
    return out, None


def gen_admission_numbers(school_id, n):
    year = datetime.utcnow().year
    existing = {r[0] for r in db.session.query(Student.admission_no).filter_by(school_id=school_id)}
    count = len(existing)
    out = []
    while len(out) < n:
        count += 1
        no = f"ADM/{year}/{count:04d}"
        if no not in existing:
            existing.add(no)
            out.append(no)
    return out


def read_student(data):
    name = clean_text(data.get("name"), 120)
    gender = clean_text(data.get("gender"), 10).capitalize()
    phone = clean_phone(data.get("parent_phone"))
    if len(name) < 2: return None, "Please enter the student's name."
    if gender not in ("Male", "Female", ""): return None, "Gender must be Male or Female."
    if phone and not valid_phone(phone): return None, "Please enter a valid parent phone number."
    return {"name": name, "gender": gender, "parent_phone": phone}, None


@bp.get("")
@tenant()
def list_students():
    q = Student.query.filter_by(school_id=g.school_id)
    section, cls, search = request.args.get("section"), request.args.get("class_name"), clean_text(request.args.get("q"), 60)
    if section or cls:
        q = q.join(StudentEnrollment, StudentEnrollment.student_id == Student.id).filter(StudentEnrollment.school_id == g.school_id)
        if section: q = q.filter(StudentEnrollment.section == section)
        if cls: q = q.filter(StudentEnrollment.class_name == cls)
    if search:
        q = q.filter(Student.name.ilike(f"%{search.replace('%', '').replace('_', '')}%"))
    return {"students": [s.to_dict() for s in q.order_by(Student.name).limit(2000).all()]}


@bp.post("")
@tenant()
def create_student():
    data = body()
    info, e = read_student(data)
    if e: return err(e)
    enr, e = check_enrollments(g.school_id, data.get("enrollments"))
    if e: return err(e)
    s = Student(school_id=g.school_id, admission_no=gen_admission_numbers(g.school_id, 1)[0], **info)
    db.session.add(s)
    db.session.flush()
    for sec, cls in enr:
        db.session.add(StudentEnrollment(school_id=g.school_id, student_id=s.id, section=sec, class_name=cls))
    audit(f"Added student {s.name}")
    db.session.commit()
    return {"student": s.to_dict()}, 201


def _get(sid):
    return Student.query.filter_by(id=sid, school_id=g.school_id).first()


@bp.get("/<int:sid>")
@tenant()
def get_student(sid):
    s = _get(sid)
    return ({"student": s.to_dict()}) if s else err("Student not found.", 404)


@bp.put("/<int:sid>")
@tenant()
def update_student(sid):
    s = _get(sid)
    if not s: return err("Student not found.", 404)
    data = body()
    info, e = read_student(data)
    if e: return err(e)
    enr, e = check_enrollments(g.school_id, data.get("enrollments"))
    if e: return err(e)
    for k, v in info.items(): setattr(s, k, v)
    s.enrollments.clear()
    db.session.flush()
    for sec, cls in enr:
        s.enrollments.append(StudentEnrollment(school_id=g.school_id, section=sec, class_name=cls))
    audit(f"Updated student {s.name}")
    db.session.commit()
    return {"student": s.to_dict()}


@bp.delete("/<int:sid>")
@tenant()
def delete_student(sid):
    from models import Fee, Attendance, Result, ReportSheet
    s = _get(sid)
    if not s: return err("Student not found.", 404)
    name = s.name
    for m in (Fee, Attendance, Result, ReportSheet):
        m.query.filter_by(school_id=g.school_id, student_id=sid).delete()
    db.session.delete(s)
    audit(f"Deleted student {name}")
    db.session.commit()
    return {"message": "Student deleted."}


@bp.post("/<int:sid>/photo")
@tenant()
def student_photo(sid):
    s = _get(sid)
    if not s: return err("Student not found.", 404)
    f = request.files.get("photo")
    if not f: return err("Please choose a picture.")
    try:
        data, _ = read_image(f)
        s.photo_url = cloudinary_service.upload_student_photo(data)
    except ValueError as e:
        return err(str(e))
    except cloudinary_service.UploadError as e:
        return err(str(e), 502)
    db.session.commit()
    return {"student": s.to_dict()}
