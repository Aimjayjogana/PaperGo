from flask import Blueprint, request, g
from werkzeug.security import generate_password_hash
from extensions import db
from models import (School, SchoolSection, SchoolClass, StudentEnrollment, Teacher)
from config import TERMS, STARTER_CLASSES
from routes.auth import school_dict, email_taken
from services import cloudinary_service
from utils import (tenant, err, body, clean_text, clean_email, valid_email, clean_phone, valid_phone, read_image, audit)
import re

bp = Blueprint("settings", __name__)
admin = lambda: tenant(admin_only=True)


@bp.get("")
@admin()
def get_settings():
    return {"school": school_dict(g.school)}


@bp.put("")
@admin()
def update_settings():
    d, s = body(), g.school
    if "name" in d:
        v = clean_text(d["name"], 150)
        if len(v) < 2: return err("Please enter the school name.")
        s.name = v
    if "owner_name" in d:
        v = clean_text(d["owner_name"], 120)
        if len(v) < 2: return err("Please enter the owner's name.")
        s.owner_name = v
    if "phone" in d:
        v = clean_phone(d["phone"])
        if not valid_phone(v): return err("Please enter a valid phone number.")
        s.phone = v
    if "address" in d:
        v = clean_text(d["address"], 255)
        if len(v) < 3: return err("Please enter the school address.")
        s.address = v
    if "current_term" in d:
        if d["current_term"] not in TERMS: return err("Please choose a valid term.")
        s.current_term = d["current_term"]
    if "current_session" in d:
        v = clean_text(d["current_session"], 20)
        if not re.match(r"^\d{4}/\d{4}$", v): return err("Session must look like 2026/2027.")
        s.current_session = v
    if "result_mode" in d:
        if d["result_mode"] not in ("average", "position"): return err("Choose Average or Position.")
        s.result_mode = d["result_mode"]
    audit("Updated school settings")
    db.session.commit()
    return {"school": school_dict(s), "message": "Settings saved."}


@bp.post("/logo")
@admin()
def logo():
    f = request.files.get("logo")
    if not f: return err("Please choose a logo picture.")
    try:
        data, _ = read_image(f)
        g.school.logo_url = cloudinary_service.upload_logo(data)
    except ValueError as e:
        return err(str(e))
    except cloudinary_service.UploadError as e:
        return err(str(e), 502)
    audit("Changed school logo")
    db.session.commit()
    return {"school": school_dict(g.school), "message": "Logo updated."}


# ---- sections & classes ----
@bp.get("/sections")
@tenant()
def sections():
    return {"sections": school_dict(g.school)["sections"]}


@bp.post("/sections")
@admin()
def add_section():
    name = clean_text(body().get("name"), 60)
    if len(name) < 2: return err("Please enter a section name.")
    if SchoolSection.query.filter_by(school_id=g.school_id).count() >= 10: return err("You can have at most 10 sections.")
    if SchoolSection.query.filter_by(school_id=g.school_id, name=name).first(): return err("That section already exists.", 409)
    db.session.add(SchoolSection(school_id=g.school_id, name=name))
    for c in STARTER_CLASSES.get(name, []):
        db.session.add(SchoolClass(school_id=g.school_id, section=name, name=c))
    audit(f"Added section {name}")
    db.session.commit()
    return {"school": school_dict(g.school)}, 201


@bp.delete("/sections/<int:sid>")
@admin()
def delete_section(sid):
    sec = SchoolSection.query.filter_by(id=sid, school_id=g.school_id).first()
    if not sec: return err("Section not found.", 404)
    if StudentEnrollment.query.filter_by(school_id=g.school_id, section=sec.name).first():
        return err("This section still has students. Move or delete them first.")
    SchoolClass.query.filter_by(school_id=g.school_id, section=sec.name).delete()
    audit(f"Deleted section {sec.name}")
    db.session.delete(sec)
    db.session.commit()
    return {"school": school_dict(g.school)}


@bp.post("/classes")
@admin()
def add_class():
    d = body()
    section, name = clean_text(d.get("section"), 60), clean_text(d.get("name"), 60)
    if not SchoolSection.query.filter_by(school_id=g.school_id, name=section).first(): return err("Please choose a section.")
    if len(name) < 1: return err("Please enter a class name.")
    if SchoolClass.query.filter_by(school_id=g.school_id, section=section, name=name).first(): return err("That class already exists.", 409)
    db.session.add(SchoolClass(school_id=g.school_id, section=section, name=name))
    audit(f"Added class {name} ({section})")
    db.session.commit()
    return {"school": school_dict(g.school)}, 201


@bp.delete("/classes/<int:cid>")
@admin()
def delete_class(cid):
    c = SchoolClass.query.filter_by(id=cid, school_id=g.school_id).first()
    if not c: return err("Class not found.", 404)
    if StudentEnrollment.query.filter_by(school_id=g.school_id, section=c.section, class_name=c.name).first():
        return err("This class still has students. Move or delete them first.")
    audit(f"Deleted class {c.name}")
    db.session.delete(c)
    db.session.commit()
    return {"school": school_dict(g.school)}


# ---- teachers ----
@bp.get("/teachers")
@admin()
def teachers():
    return {"teachers": [{"id": t.id, "name": t.name, "email": t.email} for t in Teacher.query.filter_by(school_id=g.school_id).order_by(Teacher.name)]}


@bp.post("/teachers")
@admin()
def add_teacher():
    d = body()
    name, email, pw = clean_text(d.get("name"), 120), clean_email(d.get("email")), d.get("password") or ""
    if len(name) < 2: return err("Please enter the teacher's name.")
    if not valid_email(email): return err("Please enter a valid email address.")
    if len(pw) < 8: return err("Password must be at least 8 characters.")
    if email_taken(email): return err("This email is already in use.", 409)
    t = Teacher(school_id=g.school_id, name=name, email=email, password_hash=generate_password_hash(pw))
    db.session.add(t)
    audit(f"Added teacher {name}")
    db.session.commit()
    return {"teacher": {"id": t.id, "name": t.name, "email": t.email}}, 201


@bp.put("/teachers/<int:tid>")
@admin()
def reset_teacher(tid):
    t = Teacher.query.filter_by(id=tid, school_id=g.school_id).first()
    if not t: return err("Teacher not found.", 404)
    pw = body().get("password") or ""
    if len(pw) < 8: return err("Password must be at least 8 characters.")
    t.password_hash = generate_password_hash(pw)
    audit(f"Reset password for teacher {t.name}")
    db.session.commit()
    return {"message": "Password changed."}


@bp.delete("/teachers/<int:tid>")
@admin()
def delete_teacher(tid):
    t = Teacher.query.filter_by(id=tid, school_id=g.school_id).first()
    if not t: return err("Teacher not found.", 404)
    audit(f"Removed teacher {t.name}")
    db.session.delete(t)
    db.session.commit()
    return {"message": "Teacher removed."}
