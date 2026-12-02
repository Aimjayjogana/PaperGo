import re
from flask import Blueprint, request, g, Response
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from extensions import db
from models import Fee, FeeStructure, Student, StudentEnrollment, SchoolClass
from config import TERMS
from services.pdf_service import receipt_pdf
from utils import tenant, err, body, clean_text, audit, parse_date, local_today, whatsapp_number

bp = Blueprint("fees", __name__)
admin = lambda: tenant(admin_only=True)  # fees are admin-only (teachers cannot use them)


def expected_fee(school_id, section, class_name):
    fs = FeeStructure.query.filter_by(school_id=school_id, section=section, class_name=class_name).first()
    return fs.amount if fs else 0


def paid_sum(school_id, student_id, section, term, session):
    return db.session.query(func.coalesce(func.sum(Fee.amount), 0)).filter_by(
        school_id=school_id, student_id=student_id, section=section, term=term, session=session).scalar() or 0


def next_receipt_no(school_id):
    prefix = f"RCPT-{local_today().year}-"
    n = Fee.query.filter(Fee.school_id == school_id, Fee.receipt_no.like(prefix + "%")).count() + 1
    while Fee.query.filter_by(school_id=school_id, receipt_no=f"{prefix}{n:03d}").first():
        n += 1
    return f"{prefix}{n:03d}"


def fee_dict(f):
    return {"id": f.id, "student_id": f.student_id, "student_name": f.student.name, "section": f.section,
            "class_name": f.class_name, "amount": f.amount, "term": f.term, "session": f.session, "method": f.method,
            "receipt_no": f.receipt_no, "paid_on": f.paid_on.isoformat() if f.paid_on else None}


@bp.get("")
@admin()
def list_fees():
    a = request.args
    q = Fee.query.filter_by(school_id=g.school_id)
    for key, col in (("section", Fee.section), ("class_name", Fee.class_name), ("term", Fee.term), ("session", Fee.session)):
        if a.get(key): q = q.filter(col == a[key])
    if a.get("student_id", "").isdigit(): q = q.filter(Fee.student_id == int(a["student_id"]))
    if parse_date(a.get("date_from")): q = q.filter(Fee.paid_on >= parse_date(a["date_from"]))
    if parse_date(a.get("date_to")): q = q.filter(Fee.paid_on <= parse_date(a["date_to"]))
    fees = q.order_by(Fee.id.desc()).limit(500).all()
    return {"fees": [fee_dict(f) for f in fees], "total": sum(f.amount for f in fees)}


@bp.post("")
@admin()
def create_fee():
    d = body()
    student = Student.query.filter_by(id=d.get("student_id") if isinstance(d.get("student_id"), int) else -1, school_id=g.school_id).first()
    if not student: return err("Please choose a student.")
    section = clean_text(d.get("section"), 60)
    enr = {e.section: e for e in student.enrollments}
    if not section:
        if len(enr) != 1: return err("Please choose which section this payment is for.")
        section = next(iter(enr))
    if section not in enr: return err("This student is not in that section.")
    try:
        amount = int(float(d.get("amount")))
    except (TypeError, ValueError):
        return err("Please enter a valid amount.")
    if not 1 <= amount <= 10_000_000: return err("Amount must be between 1 and 10,000,000.")
    term = clean_text(d.get("term"), 30) or g.school.current_term
    session = clean_text(d.get("session"), 20) or g.school.current_session
    method = clean_text(d.get("method"), 20).capitalize()
    if term not in TERMS: return err("Please choose a valid term.")
    if not re.match(r"^\d{4}/\d{4}$", session): return err("Session must look like 2026/2027.")
    if method not in ("Cash", "Transfer"): return err("Payment method must be Cash or Transfer.")
    for _ in range(3):
        fee = Fee(school_id=g.school_id, student_id=student.id, section=section, class_name=enr[section].class_name,
                  amount=amount, term=term, session=session, method=method, receipt_no=next_receipt_no(g.school_id),
                  paid_on=parse_date(d.get("paid_on"), local_today()), created_by=g.user_name)
        db.session.add(fee)
        try:
            audit(f"Recorded fee NGN {amount:,} for {student.name} ({fee.receipt_no})")
            db.session.commit()
            return {"fee": fee_dict(fee), "message": "Payment recorded."}, 201
        except IntegrityError:
            db.session.rollback()
    return err("Could not create a receipt number. Please try again.", 500)


@bp.put("/<int:fid>")
@admin()
def update_fee(fid):
    fee = Fee.query.filter_by(id=fid, school_id=g.school_id).first()
    if not fee: return err("Payment not found.", 404)
    d = body()
    try:
        fee.amount = int(float(d.get("amount", fee.amount)))
    except (TypeError, ValueError):
        return err("Please enter a valid amount.")
    if not 1 <= fee.amount <= 10_000_000: return err("Amount must be between 1 and 10,000,000.")
    m = clean_text(d.get("method", fee.method), 20).capitalize()
    if m not in ("Cash", "Transfer"): return err("Payment method must be Cash or Transfer.")
    fee.method = m
    audit(f"Edited fee {fee.receipt_no}")
    db.session.commit()
    return {"fee": fee_dict(fee)}


@bp.delete("/<int:fid>")
@admin()
def delete_fee(fid):
    fee = Fee.query.filter_by(id=fid, school_id=g.school_id).first()
    if not fee: return err("Payment not found.", 404)
    audit(f"Deleted fee {fee.receipt_no} (NGN {fee.amount:,})")
    db.session.delete(fee)
    db.session.commit()
    return {"message": "Payment deleted."}


@bp.get("/receipt/<int:fid>")
@admin()
def receipt(fid):
    fee = Fee.query.filter_by(id=fid, school_id=g.school_id).first()
    if not fee: return err("Payment not found.", 404)
    exp = expected_fee(g.school_id, fee.section, fee.class_name)
    paid = paid_sum(g.school_id, fee.student_id, fee.section, fee.term, fee.session)
    pdf = receipt_pdf(g.school, fee, exp, paid)
    return Response(pdf, mimetype="application/pdf", headers={"Content-Disposition": f'inline; filename="{fee.receipt_no}.pdf"'})


@bp.get("/owing")
@admin()
def owing():
    a = request.args
    term, session = a.get("term") or g.school.current_term, a.get("session") or g.school.current_session
    q = (db.session.query(Student, StudentEnrollment).join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
         .filter(Student.school_id == g.school_id, StudentEnrollment.school_id == g.school_id))
    if a.get("section"): q = q.filter(StudentEnrollment.section == a["section"])
    if a.get("class_name"): q = q.filter(StudentEnrollment.class_name == a["class_name"])
    expected = {(f.section, f.class_name): f.amount for f in FeeStructure.query.filter_by(school_id=g.school_id)}
    paid = {(sid, sec): amt for sid, sec, amt in db.session.query(Fee.student_id, Fee.section, func.sum(Fee.amount)).filter_by(
        school_id=g.school_id, term=term, session=session).group_by(Fee.student_id, Fee.section)}
    rows = []
    for s, e in q.all():
        exp = expected.get((e.section, e.class_name), 0)
        p = int(paid.get((s.id, e.section), 0))
        if exp and exp - p > 0:
            rows.append({"student_id": s.id, "name": s.name, "section": e.section, "class_name": e.class_name, "expected": exp,
                         "paid": p, "balance": exp - p, "parent_phone": s.parent_phone or "",
                         "whatsapp": whatsapp_number(s.parent_phone) if s.parent_phone else ""})
    rows.sort(key=lambda r: -r["balance"])
    return {"owing": rows, "total": sum(r["balance"] for r in rows), "term": term, "session": session,
            "school_name": g.school.name}


@bp.get("/structures")
@admin()
def get_structures():
    amounts = {(f.section, f.class_name): f.amount for f in FeeStructure.query.filter_by(school_id=g.school_id)}
    classes = SchoolClass.query.filter_by(school_id=g.school_id).order_by(SchoolClass.id).all()
    return {"structures": [{"section": c.section, "class_name": c.name, "amount": amounts.get((c.section, c.name), 0)} for c in classes]}


@bp.put("/structures")
@admin()
def put_structures():
    items = body().get("structures")
    if not isinstance(items, list): return err("Nothing to save.")
    valid = {(c.section, c.name) for c in SchoolClass.query.filter_by(school_id=g.school_id)}
    for it in items:
        key = (clean_text(it.get("section"), 60), clean_text(it.get("class_name"), 60))
        try:
            amount = int(float(it.get("amount") or 0))
        except (TypeError, ValueError):
            return err(f"Invalid amount for {key[1]}.")
        if key not in valid: return err("Unknown class in fee list.")
        if not 0 <= amount <= 10_000_000: return err(f"Amount for {key[1]} must be between 0 and 10,000,000.")
        fs = FeeStructure.query.filter_by(school_id=g.school_id, section=key[0], class_name=key[1]).first()
        if fs: fs.amount = amount
        else: db.session.add(FeeStructure(school_id=g.school_id, section=key[0], class_name=key[1], amount=amount))
    audit("Updated fee structure")
    db.session.commit()
    return {"message": "Fee amounts saved."}
