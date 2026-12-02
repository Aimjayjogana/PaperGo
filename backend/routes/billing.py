"""Paystack billing. Amount, currency and reference are ALWAYS verified before activating a plan."""
import hmac
import hashlib
import json
import uuid
from datetime import timedelta
import requests
from flask import Blueprint, request, g, current_app
from extensions import db, limiter
from models import Payment, School
from config import PLANS, SUBSCRIPTION_DAYS
from utils import tenant, err, body, audit, utcnow

bp = Blueprint("billing", __name__)
PAYSTACK = "https://api.paystack.co"


def activate_subscription(school, plan, days=SUBSCRIPTION_DAYS):
    base = max(utcnow(), school.subscription_ends_at or utcnow())
    school.subscription_ends_at = base + timedelta(days=days)
    school.plan = plan


def settle_payment(p, data):
    """Idempotent. Returns (ok, message). `data` is Paystack's transaction object."""
    if p.status == "success":
        return True, "Already activated."
    if (data or {}).get("status") != "success":
        return False, "Payment was not completed."
    if data.get("reference") != p.reference:
        return False, "Reference mismatch."
    if data.get("currency") != "NGN":
        return False, "Wrong currency."
    if int(data.get("amount", -1)) != p.amount * 100:  # Paystack amounts are in kobo
        p.status = "failed"
        return False, "Amount does not match the plan price."
    p.status, p.paid_at = "success", utcnow()
    school = db.session.get(School, p.school_id)
    activate_subscription(school, p.plan)
    audit(f"Subscription activated: {PLANS[p.plan]['name']} (NGN {p.amount:,})", p.school_id, None, "Paystack")
    return True, "Payment confirmed."


def _plan_dict(k, v):
    return {"id": k, "name": v["name"], "amount": v["amount"]}


@bp.get("/plans")
@tenant(allow_expired=True)
def plans():
    return {"plans": [_plan_dict(k, v) for k, v in PLANS.items()]}


@bp.get("/status")
@tenant(allow_expired=True)
def status():
    s = g.school
    pays = Payment.query.filter_by(school_id=g.school_id).order_by(Payment.id.desc()).limit(20).all()
    return {"plan": s.plan, "access_state": s.access_state(), "days_left": s.days_left(),
            "trial_ends_at": s.trial_ends_at.isoformat() if s.trial_ends_at else None,
            "subscription_ends_at": s.subscription_ends_at.isoformat() if s.subscription_ends_at else None,
            "plans": [_plan_dict(k, v) for k, v in PLANS.items()],
            "payments": [{"reference": p.reference, "plan": p.plan, "amount": p.amount, "status": p.status, "method": p.method,
                          "created_at": p.created_at.isoformat() + "Z", "paid_at": p.paid_at.isoformat() + "Z" if p.paid_at else None} for p in pays]}


@bp.post("/initialize")
@tenant(admin_only=True, allow_expired=True)
@limiter.limit("20 per hour")
def initialize():
    plan = body().get("plan")
    if plan not in PLANS: return err("Please choose a plan.")
    key = current_app.config["PAYSTACK_SECRET_KEY"]
    if not key: return err("Payments are not set up yet. Please contact PaperGo support.", 503)
    amount = PLANS[plan]["amount"]
    ref = f"PGO-{g.school_id}-{uuid.uuid4().hex[:14]}"
    p = Payment(school_id=g.school_id, plan=plan, amount=amount, reference=ref, status="pending", method="paystack")
    db.session.add(p)
    db.session.commit()
    try:
        r = requests.post(f"{PAYSTACK}/transaction/initialize", headers={"Authorization": f"Bearer {key}"}, timeout=20, json={
            "email": g.school.email, "amount": amount * 100, "currency": "NGN", "reference": ref,
            "callback_url": f"{current_app.config['FRONTEND_URL']}/billing/callback",
            "metadata": {"school_id": g.school_id, "plan": plan}})
        j = r.json()
        if not (r.ok and j.get("status")): raise ValueError
        url = j["data"]["authorization_url"]
    except Exception:
        p.status = "failed"
        db.session.commit()
        return err("We could not start the payment. Please try again.", 502)
    return {"authorization_url": url, "reference": ref}


@bp.get("/verify/<reference>")
@tenant(admin_only=True, allow_expired=True)
def verify(reference):
    p = Payment.query.filter_by(reference=reference[:80], school_id=g.school_id).with_for_update().first()
    if not p: return err("Payment not found.", 404)
    if p.status == "success":
        return {"status": "success", "message": "Your plan is active.", "plan": p.plan}
    key = current_app.config["PAYSTACK_SECRET_KEY"]
    try:
        r = requests.get(f"{PAYSTACK}/transaction/verify/{p.reference}", headers={"Authorization": f"Bearer {key}"}, timeout=20)
        data = r.json().get("data") if r.ok else None
    except Exception:
        return err("We could not check the payment. Please try again in a moment.", 502)
    ok, msg = settle_payment(p, data)
    db.session.commit()
    if not ok: return {"status": "failed", "message": msg}, 200
    return {"status": "success", "message": "Payment successful. Your plan is active!", "plan": p.plan}


@bp.post("/webhook")
@limiter.exempt
def webhook():
    key = current_app.config["PAYSTACK_SECRET_KEY"].encode()
    sig = request.headers.get("x-paystack-signature", "")
    raw = request.get_data()
    expected = hmac.new(key, raw, hashlib.sha512).hexdigest() if key else ""
    if not key or not hmac.compare_digest(expected, sig):
        return err("Invalid signature.", 401)
    try:
        event = json.loads(raw)
    except ValueError:
        return err("Bad request.", 400)
    if event.get("event") == "charge.success":
        data = event.get("data") or {}
        p = Payment.query.filter_by(reference=str(data.get("reference", ""))[:80]).with_for_update().first()
        if p:
            settle_payment(p, data)
            db.session.commit()
    return {"ok": True}
