import json
from datetime import timedelta
from flask import Blueprint, request, g
from flask_jwt_extended import create_access_token
from werkzeug.security import generate_password_hash, check_password_hash
from sqlalchemy.exc import IntegrityError
from extensions import db, limiter
from models import School, SchoolSection, SchoolClass, Teacher
from config import STARTER_CLASSES, TRIAL_DAYS
from services import cloudinary_service
from utils import err, clean_text, clean_email, valid_email, clean_phone, valid_phone, read_image, audit, tenant, utcnow

bp = Blueprint("auth", __name__)


def default_session():
    now = utcnow()
    return f"{now.year}/{now.year + 1}" if now.month >= 9 else f"{now.year - 1}/{now.year}"


def make_token(school, role="admin", user_id=None, name=None, readonly=False, expires=None):
    claims = {"school_id": school.id, "role": role, "user_id": user_id, "name": name or school.owner_name}
    if readonly:
        claims["readonly"] = True
    return create_access_token(identity=f"school:{school.id}:{role}:{user_id or 0}", additional_claims=claims,
                               expires_delta=expires)


def school_dict(school):
    sections = SchoolSection.query.filter_by(school_id=school.id).order_by(SchoolSection.id).all()
    classes = SchoolClass.query.filter_by(school_id=school.id).order_by(SchoolClass.id).all()
    return {
        "id": school.id, "name": school.name, "owner_name": school.owner_name, "email": school.email, "phone": school.phone,
        "address": school.address, "logo_url": school.logo_url, "plan": school.plan, "status": school.status,
        "access_state": school.access_state(), "days_left": school.days_left(),
        "trial_ends_at": school.trial_ends_at.isoformat() if school.trial_ends_at else None,
        "subscription_ends_at": school.subscription_ends_at.isoformat() if school.subscription_ends_at else None,
        "current_term": school.current_term, "current_session": school.current_session, "result_mode": school.result_mode,
        "sections": [{"id": s.id, "name": s.name,
                      "classes": [{"id": c.id, "name": c.name} for c in classes if c.section == s.name]} for s in sections],
    }


def email_taken(email):
    return School.query.filter_by(email=email).first() or Teacher.query.filter_by(email=email).first()


@bp.post("/signup")
@limiter.limit("10 per hour")
def signup():
    f = request.form
    name, owner = clean_text(f.get("school_name"), 150), clean_text(f.get("owner_name"), 120)
    email, phone = clean_email(f.get("email")), clean_phone(f.get("phone"))
    address, password = clean_text(f.get("address"), 255), f.get("password") or ""
    try:
        sections = json.loads(f.get("sections") or "[]")
    except ValueError:
        sections = []
    sections = list(dict.fromkeys(clean_text(s, 60) for s in sections if clean_text(s, 60)))
    if len(name) < 2: return err("Please enter the school name.")
    if len(owner) < 2: return err("Please enter the owner's name.")
    if not valid_email(email): return err("Please enter a valid email address.")
    if not valid_phone(phone): return err("Please enter a valid phone number.")
    if len(address) < 3: return err("Please enter the school address.")
    if len(password) < 8: return err("Password must be at least 8 characters.")
    if not sections: return err("Please choose at least one section.")
    if len(sections) > 10: return err("Too many sections. Maximum is 10.")
    if email_taken(email): return err("This email is already registered. Try logging in.", 409)
    logo = request.files.get("logo")
    if not logo: return err("Please upload your school logo.")
    try:
        data, _ = read_image(logo)
        logo_url = cloudinary_service.upload_logo(data)
    except ValueError as e:
        return err(str(e))
    except cloudinary_service.UploadError as e:
        return err(str(e), 502)
    now = utcnow()
    school = School(name=name, owner_name=owner, email=email, phone=phone, address=address, logo_url=logo_url,
                    password_hash=generate_password_hash(password), plan="trial", status="active",
                    trial_ends_at=now + timedelta(days=TRIAL_DAYS), current_term="First Term", current_session=default_session())
    db.session.add(school)
    try:
        db.session.flush()
        for s in sections:
            db.session.add(SchoolSection(school_id=school.id, name=s))
            for c in STARTER_CLASSES.get(s, []):
                db.session.add(SchoolClass(school_id=school.id, section=s, name=c))
        audit("School registered", school.id, None, owner)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return err("This email is already registered.", 409)
    return {"token": make_token(school), "school": school_dict(school),
            "user": {"role": "admin", "name": owner}}, 201


@bp.post("/login")
@limiter.limit("5 per 15 minutes", deduct_when=lambda r: r.status_code in (400, 401))  # only FAILED attempts count
def login():
    data = request.get_json(silent=True) or {}
    email, password = clean_email(data.get("email")), data.get("password") or ""
    if not email or not password:
        return err("Please enter your email and password.")
    school = School.query.filter_by(email=email).first()
    if school and check_password_hash(school.password_hash, password):
        role, user, name = "admin", None, school.owner_name
    else:
        teacher = Teacher.query.filter_by(email=email).first()
        if not teacher or not check_password_hash(teacher.password_hash, password):
            return err("Wrong email or password.", 401)
        school, role, user, name = db.session.get(School, teacher.school_id), "teacher", teacher.id, teacher.name
    if school.status == "suspended":
        return err("This school account is suspended. Please contact PaperGo support.", 403, code="suspended")
    return {"token": make_token(school, role, user, name), "school": school_dict(school), "user": {"role": role, "name": name}}


@bp.get("/me")
@tenant(allow_expired=True)
def me():
    return {"school": school_dict(g.school), "user": {"role": g.role, "name": g.user_name}, "readonly": g.readonly}
