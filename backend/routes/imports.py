from flask import Blueprint, request, g
from extensions import db, limiter
from models import Student, StudentEnrollment, SchoolClass, AiUsage
from services import gemini_service
from services.results_service import roster, match_student, norm, save_results
from routes.students import gen_admission_numbers
from utils import (tenant, err, body, clean_text, clean_phone, valid_phone, read_image, audit, school_rate_key, utcnow)

bp = Blueprint("imports", __name__)
AI_LIMIT = "20 per hour"  # per school


def _images():
    files = request.files.getlist("images")
    if not 1 <= len(files) <= 10:
        return None, "Please add between 1 and 10 pictures."
    out = []
    for f in files:
        try:
            out.append(read_image(f))
        except ValueError as e:
            return None, str(e)
    return out, None


def _class_ok(section, class_name):
    return SchoolClass.query.filter_by(school_id=g.school_id, section=section, name=class_name).first()


@bp.post("/students/scan")
@tenant()
@limiter.limit(AI_LIMIT, key_func=school_rate_key)
def scan_students():
    section, cls = clean_text(request.form.get("section"), 60), clean_text(request.form.get("class_name"), 60)
    if not _class_ok(section, cls): return err("Please choose a valid section and class.")
    images, e = _images()
    if e: return err(e)
    try:
        raw = gemini_service.extract_students(images)
    except gemini_service.AIError as ex:
        return err(str(ex), 502)
    db.session.add(AiUsage(school_id=g.school_id, kind="students", images=len(images)))
    db.session.commit()
    students = []
    for r in raw:
        if not isinstance(r, dict): continue
        name = clean_text(r.get("name"), 120)
        if not name: continue
        gender = clean_text(r.get("gender"), 10).capitalize()
        students.append({"name": name, "gender": gender if gender in ("Male", "Female") else "",
                         "parent_phone": clean_phone(r.get("parent_phone"))})
    return {"students": students}


@bp.post("/students/confirm")
@tenant()
def confirm_students():
    data = body()
    section, cls = clean_text(data.get("section"), 60), clean_text(data.get("class_name"), 60)
    if not _class_ok(section, cls): return err("Please choose a valid section and class.")
    rows = data.get("students")
    if not isinstance(rows, list) or not rows: return err("There are no students to import.")
    if len(rows) > 500: return err("Please import at most 500 students at a time.")
    existing = {norm(s.name) for s in roster(g.school_id, section, cls)}
    clean = []
    for i, r in enumerate(rows, 1):
        name = clean_text(r.get("name"), 120)
        if not name: continue
        phone = clean_phone(r.get("parent_phone"))
        if phone and not valid_phone(phone): return err(f"Row {i} ({name}): the phone number is not valid.")
        gender = clean_text(r.get("gender"), 10).capitalize()
        if norm(name) in existing: continue  # skip duplicates already in this class
        existing.add(norm(name))
        clean.append({"name": name, "gender": gender if gender in ("Male", "Female") else "", "parent_phone": phone})
    skipped = len(rows) - len(clean)
    if not clean: return err("These students are already in this class.")
    numbers = gen_admission_numbers(g.school_id, len(clean))
    for info, no in zip(clean, numbers):
        s = Student(school_id=g.school_id, admission_no=no, **info)
        db.session.add(s)
        db.session.flush()
        db.session.add(StudentEnrollment(school_id=g.school_id, student_id=s.id, section=section, class_name=cls))
    audit(f"Imported {len(clean)} students into {section} - {cls}")
    db.session.commit()
    return {"imported": len(clean), "skipped": skipped, "message": f"{len(clean)} students imported successfully!"}


@bp.post("/results/scan")
@tenant()
@limiter.limit(AI_LIMIT, key_func=school_rate_key)
def scan_results():
    section, cls = clean_text(request.form.get("section"), 60), clean_text(request.form.get("class_name"), 60)
    if not _class_ok(section, cls): return err("Please choose a valid section and class.")
    images, e = _images()
    if e: return err(e)
    try:
        raw = gemini_service.extract_results(images)
    except gemini_service.AIError as ex:
        return err(str(ex), 502)
    db.session.add(AiUsage(school_id=g.school_id, kind="results", images=len(images)))
    db.session.commit()
    students = roster(g.school_id, section, cls)
    rows = []
    for r in raw:
        if not isinstance(r, dict): continue
        name = clean_text(r.get("name"), 120)
        if not name: continue
        subs = []
        for s in r.get("subjects") or []:
            if not isinstance(s, dict): continue
            subject = clean_text(s.get("subject"), 80)
            if subject:
                subs.append({"subject": subject, "test": s.get("test") or 0, "exam": s.get("exam") or 0, "total": s.get("total") or 0})
        m = match_student(name, students)
        rows.append({"name": name, "student_id": m.id if m else None, "subjects": subs})
    return {"rows": rows}


@bp.post("/results/confirm")
@tenant()
def confirm_results():
    data = body()
    return finish_results(data, "Imported results")


def finish_results(data, label):
    from config import TERMS
    section, cls = clean_text(data.get("section"), 60), clean_text(data.get("class_name"), 60)
    if not _class_ok(section, cls): return err("Please choose a valid section and class.")
    term = clean_text(data.get("term"), 30) or g.school.current_term
    session = clean_text(data.get("session"), 20) or g.school.current_session
    if term not in TERMS: return err("Please choose a valid term.")
    rows = data.get("rows")
    if not isinstance(rows, list): return err("There are no results to save.")
    count, created, e = save_results(g.school_id, section, cls, term, session, rows)
    if e:
        db.session.rollback()
        return err(e)
    audit(f"{label}: {section} - {cls}, {term} {session} ({count} students)")
    db.session.commit()
    return {"sheets_generated": count, "created_students": created, "section": section, "class_name": cls,
            "term": term, "session": session, "message": f"{count} Report Sheets Generated"}
