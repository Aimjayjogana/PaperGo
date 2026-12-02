"""Shared helpers: validation, sanitising, auth decorators, audit log, grades."""
import io
import re
import html
from functools import wraps
from flask import jsonify, request, g
from flask_jwt_extended import verify_jwt_in_request, get_jwt
from PIL import Image
from extensions import db
from models import School, AuditLog, SuperAdmin
from utils_time import utcnow, local_today  # noqa: F401  (re-exported)

TAG_RE = re.compile(r"<[^>]*>")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def err(message, status=400, **extra):
    return jsonify({"error": message, **extra}), status


def body():
    return request.get_json(silent=True) or {}


def clean_text(value, max_len=200):
    """Strip HTML tags, control characters and extra spaces."""
    if value is None:
        return ""
    s = html.unescape(str(value))
    s = TAG_RE.sub("", s)
    s = re.sub(r"[\x00-\x1f\x7f]", " ", s)
    return re.sub(r"\s+", " ", s).strip()[:max_len]


def clean_email(v):
    return clean_text(v, 150).lower()


def valid_email(v):
    return bool(EMAIL_RE.match(v or ""))


def clean_phone(v):
    return re.sub(r"[^\d+]", "", str(v or ""))[:20]


def valid_phone(v):
    return 7 <= len(re.sub(r"\D", "", v or "")) <= 15


def whatsapp_number(phone):
    d = re.sub(r"\D", "", phone or "")
    if d.startswith("234"):
        return d
    if d.startswith("0"):
        return "234" + d[1:]
    if len(d) == 10:
        return "234" + d
    return d


def read_image(file_storage):
    """Return (bytes, mime). Checks size and REAL file bytes (JPG/PNG only)."""
    data = file_storage.read()
    if not data:
        raise ValueError("One of the pictures is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("Each picture must be 5MB or smaller.")
    if data.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    else:
        raise ValueError("Only JPG or PNG pictures are allowed.")
    try:
        Image.open(io.BytesIO(data)).verify()
    except Exception:
        raise ValueError("This picture file looks damaged. Please try another one.")
    return data, mime


def parse_date(s, default=None):
    from datetime import datetime
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return default


def audit(action, school_id=None, user_id=None, user_name=None):
    """Add an audit row (caller commits). Defaults to the current request's user."""
    if school_id is None and hasattr(g, "school_id"):
        school_id = g.school_id
        user_id = getattr(g, "user_id", None)
        user_name = getattr(g, "user_name", None)
    db.session.add(AuditLog(school_id=school_id, user_id=user_id, user_name=user_name, action=action[:255]))


# ---------------- auth decorators ----------------
def tenant(admin_only=False, allow_expired=False):
    """Protects school routes. school_id ALWAYS comes from the JWT, never from the request."""
    def deco(fn):
        @wraps(fn)
        def wrapper(*a, **kw):
            verify_jwt_in_request()
            claims = get_jwt()
            role = claims.get("role")
            if role not in ("admin", "teacher") or not claims.get("school_id"):
                return err("You are not allowed to do this.", 403)
            school = db.session.get(School, claims["school_id"])
            if not school:
                return err("Please log in again.", 401)
            if school.status == "suspended":
                return err("This school account is suspended. Please contact PaperGo support.", 403, code="suspended")
            readonly = bool(claims.get("readonly"))
            if readonly and request.method not in SAFE_METHODS:
                return err("View-only mode: changes are blocked.", 403, code="readonly")
            if admin_only and role != "admin":
                return err("Only the school admin can do this.", 403)
            if not allow_expired and not readonly and school.access_state() == "expired":
                return err("Your subscription has expired. Please renew to continue.", 402, code="expired")
            g.school = school
            g.school_id = claims["school_id"]
            g.role = role
            g.user_id = claims.get("user_id")
            g.user_name = claims.get("name")
            g.readonly = readonly
            return fn(*a, **kw)
        return wrapper
    return deco


def superadmin_required(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        verify_jwt_in_request()
        claims = get_jwt()
        if claims.get("role") != "super_admin":
            return err("Not allowed.", 403)
        admin = db.session.get(SuperAdmin, claims.get("admin_id"))
        if not admin:
            return err("Please log in again.", 401)
        g.admin = admin
        return fn(*a, **kw)
    return wrapper


def school_rate_key():
    """Rate-limit key: the school id from the JWT (falls back to IP)."""
    from flask_limiter.util import get_remote_address
    try:
        verify_jwt_in_request(optional=True)
        sid = get_jwt().get("school_id")
        if sid:
            return f"school:{sid}"
    except Exception:
        pass
    return get_remote_address()


# ---------------- grading ----------------
def grade_for(score):
    if score >= 70: return "A"
    if score >= 60: return "B"
    if score >= 50: return "C"
    if score >= 40: return "D"
    return "F"


GRADE_REMARK = {"A": "Excellent", "B": "Very Good", "C": "Good", "D": "Pass", "F": "Fail"}


def auto_remark(avg):
    if avg >= 70: return "Excellent performance. Keep it up."
    if avg >= 60: return "Very good result. Aim even higher."
    if avg >= 50: return "Good effort. More work is needed."
    if avg >= 40: return "Fair result. Needs to work harder."
    return "Poor result. Needs serious improvement."


def ordinal(n):
    if 10 <= n % 100 <= 20:
        suf = "th"
    else:
        suf = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"
