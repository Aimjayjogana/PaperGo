"""Platform owner panel. Separate login, separate table, role claim = super_admin."""
import uuid
from datetime import timedelta
from flask import Blueprint, request, g
from flask_jwt_extended import create_access_token
from sqlalchemy import func
from werkzeug.security import check_password_hash
from extensions import db, limiter
from models import (School, SuperAdmin, Student, Teacher, Payment, AuditLog, AiUsage, SchoolSection, SchoolClass,
                    StudentEnrollment, FeeStructure, Fee, Attendance, Result, ReportSheet)
from config import PLANS
from routes.auth import make_token
from routes.billing import activate_subscription
from utils import superadmin_required, err, body, clean_email, clean_text, audit, utcnow

bp = Blueprint("superadmin", __name__)


@bp.post("/login")
@limiter.limit("3 per 15 minutes", deduct_when=lambda r: r.status_code in (400, 401))  # stricter than schools
def login():
    d = body()
    email, pw = clean_email(d.get("email")), d.get("password") or ""
    admin = SuperAdmin.query.filter_by(email=email).first()
    if not admin or not check_password_hash(admin.password_hash, pw):
        return err("Wrong email or password.", 401)
    token = create_access_token(identity=f"superadmin:{admin.id}", additional_claims={"role": "super_admin", "admin_id": admin.id})
    return {"token": token, "admin": {"email": admin.email}}


def _state_counts():
    now = utcnow()
    trial = paying = expired = suspended = 0
    for s in School.query.all():
        st = s.access_state()
        trial += st == "trial"; paying += st == "active"; expired += st == "expired"; suspended += st == "suspended"
    return trial, paying, expired, suspended


@bp.get("/overview")
@superadmin_required
def overview():
    trial, paying, expired, suspended = _state_counts()
    mrr = sum(PLANS[s.plan]["amount"] for s in School.query.all() if s.access_state() == "active" and s.plan in PLANS)
    revenue = db.session.query(func.coalesce(func.sum(Payment.amount), 0)).filter_by(status="success").scalar()
    return {"schools": School.query.count(), "students": Student.query.count(), "active_trials": trial, "paying_schools": paying,
            "expired": expired, "suspended": suspended, "mrr": mrr, "total_revenue": int(revenue),
            "new_schools_30d": School.query.filter(School.created_at >= utcnow() - timedelta(days=30)).count()}


def _school_row(s, counts):
    return {"id": s.id, "name": s.name, "owner_name": s.owner_name, "email": s.email, "phone": s.phone, "plan": s.plan,
            "status": s.status, "access_state": s.access_state(), "students": counts.get(s.id, 0),
            "trial_ends_at": s.trial_ends_at.isoformat() if s.trial_ends_at else None,
            "subscription_ends_at": s.subscription_ends_at.isoformat() if s.subscription_ends_at else None,
            "created_at": s.created_at.isoformat() + "Z"}


@bp.get("/schools")
@superadmin_required
def schools():
    q = School.query
    term = clean_text(request.args.get("q"), 60).replace("%", "").replace("_", "")
    if term:
        like = f"%{term}%"
        q = q.filter(School.name.ilike(like) | School.email.ilike(like) | School.owner_name.ilike(like))
    counts = dict(db.session.query(Student.school_id, func.count(Student.id)).group_by(Student.school_id).all())
    return {"schools": [_school_row(s, counts) for s in q.order_by(School.id.desc()).limit(500)]}


def _school(sid):
    return db.session.get(School, sid)


@bp.get("/schools/<int:sid>")
@superadmin_required
def school_detail(sid):
    s = _school(sid)
    if not s: return err("School not found.", 404)
    month = utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    row = _school_row(s, {s.id: Student.query.filter_by(school_id=sid).count()})
    row.update({"address": s.address, "teachers": Teacher.query.filter_by(school_id=sid).count(),
                "ai_scans_month": AiUsage.query.filter(AiUsage.school_id == sid, AiUsage.created_at >= month).count(),
                "payments": [{"reference": p.reference, "plan": p.plan, "amount": p.amount, "status": p.status, "method": p.method,
                              "created_at": p.created_at.isoformat() + "Z"} for p in Payment.query.filter_by(school_id=sid).order_by(Payment.id.desc()).limit(10)]})
    return {"school": row}


@bp.patch("/schools/<int:sid>/status")
@superadmin_required
def set_status(sid):
    s = _school(sid)
    st = body().get("status")
    if not s: return err("School not found.", 404)
    if st not in ("active", "suspended"): return err("Status must be active or suspended.")
    s.status = st
    audit(f"Super admin {'suspended' if st == 'suspended' else 'reactivated'} school {s.name}", None, None, g.admin.email)
    db.session.commit()
    return {"message": f"School {'suspended' if st == 'suspended' else 'reactivated'}."}


@bp.put("/schools/<int:sid>/plan")
@superadmin_required
def set_plan(sid):
    s, plan = _school(sid), body().get("plan")
    if not s: return err("School not found.", 404)
    if plan not in ("trial", "small", "big"): return err("Choose trial, small or big.")
    s.plan = plan
    audit(f"Super admin changed plan of {s.name} to {plan}", None, None, g.admin.email)
    db.session.commit()
    return {"message": "Plan changed."}


@bp.post("/schools/<int:sid>/extend")
@superadmin_required
def extend(sid):
    s, d = _school(sid), body()
    if not s: return err("School not found.", 404)
    try:
        days = int(d.get("days"))
    except (TypeError, ValueError):
        return err("Enter the number of days.")
    if not 1 <= days <= 3650: return err("Days must be between 1 and 3650.")
    if d.get("target") == "trial":
        s.trial_ends_at = max(utcnow(), s.trial_ends_at or utcnow()) + timedelta(days=days)
    else:
        activate_subscription(s, s.plan if s.plan in PLANS else "small", days)
    audit(f"Super admin extended {s.name} by {days} days ({d.get('target') or 'subscription'})", None, None, g.admin.email)
    db.session.commit()
    return {"message": f"Extended by {days} days."}


@bp.delete("/schools/<int:sid>")
@superadmin_required
def delete_school(sid):
    s = _school(sid)
    if not s: return err("School not found.", 404)
    if clean_text(body().get("confirm_name"), 150).lower() != s.name.lower():
        return err("Type the school name exactly to confirm.")
    name = s.name
    for m in (Fee, Attendance, Result, ReportSheet, StudentEnrollment, FeeStructure, SchoolClass, SchoolSection,
              Student, Teacher, Payment, AiUsage, AuditLog):
        m.query.filter_by(school_id=sid).delete()
    db.session.delete(s)
    audit(f"Super admin deleted school {name}", None, None, g.admin.email)
    db.session.commit()
    return {"message": "School deleted."}


@bp.get("/payments")
@superadmin_required
def payments():
    rows = Payment.query.order_by(Payment.id.desc()).limit(300).all()
    return {"payments": [{"id": p.id, "school_id": p.school_id, "school": p.school.name if p.school else "-", "plan": p.plan,
                          "amount": p.amount, "reference": p.reference, "status": p.status, "method": p.method,
                          "created_at": p.created_at.isoformat() + "Z"} for p in rows]}


@bp.post("/payments/manual")
@superadmin_required
def manual_payment():
    d = body()
    s = _school(d.get("school_id") if isinstance(d.get("school_id"), int) else -1)
    plan = d.get("plan")
    if not s: return err("Please choose a school.")
    if plan not in PLANS: return err("Please choose a plan.")
    try:
        amount = int(d.get("amount", PLANS[plan]["amount"]))
        days = int(d.get("days", 30))
    except (TypeError, ValueError):
        return err("Amount and days must be numbers.")
    if amount < 0 or not 1 <= days <= 3650: return err("Check the amount and days.")
    db.session.add(Payment(school_id=s.id, plan=plan, amount=amount, reference=f"MAN-{uuid.uuid4().hex[:12]}", status="success",
                           method="manual", paid_at=utcnow()))
    activate_subscription(s, plan, days)
    audit(f"Super admin marked {s.name} as paid ({plan}, NGN {amount:,}, {days} days)", None, None, g.admin.email)
    db.session.commit()
    return {"message": f"{s.name} marked as paid."}


@bp.get("/audit-logs")
@superadmin_required
def audit_logs():
    q = AuditLog.query
    if request.args.get("school_id", "").isdigit(): q = q.filter_by(school_id=int(request.args["school_id"]))
    names = dict(db.session.query(School.id, School.name).all())
    return {"logs": [{"id": l.id, "school": names.get(l.school_id, "Platform"), "user": l.user_name, "action": l.action,
                      "created_at": l.created_at.isoformat() + "Z"} for l in q.order_by(AuditLog.id.desc()).limit(300)]}


@bp.get("/ai-usage")
@superadmin_required
def ai_usage():
    month = utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    names = dict(db.session.query(School.id, School.name).all())
    rows = (db.session.query(AiUsage.school_id, func.count(AiUsage.id), func.coalesce(func.sum(AiUsage.images), 0))
            .filter(AiUsage.created_at >= month).group_by(AiUsage.school_id).all())
    out = sorted(({"school_id": sid, "school": names.get(sid, "Deleted school"), "scans": n, "images": int(i)} for sid, n, i in rows),
                 key=lambda r: -r["images"])
    return {"usage": out, "total_scans": sum(r["scans"] for r in out), "total_images": sum(r["images"] for r in out)}


@bp.post("/schools/<int:sid>/impersonate")
@superadmin_required
def impersonate(sid):
    s = _school(sid)
    if not s: return err("School not found.", 404)
    if s.status == "suspended": return err("Reactivate this school first to view it.")
    audit(f"Super admin opened read-only view of {s.name}", None, None, g.admin.email)
    db.session.commit()
    from routes.auth import school_dict
    return {"token": make_token(s, "admin", None, "Super Admin (view only)", readonly=True, expires=timedelta(hours=1)),
            "school": school_dict(s)}
