"""Database models. EVERY tenant table carries school_id and is always filtered by it."""
from datetime import timedelta
from extensions import db
from utils_time import utcnow, local_today


class School(db.Model):
    __tablename__ = "schools"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    owner_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(30), nullable=False)
    address = db.Column(db.String(255), nullable=False)
    logo_url = db.Column(db.String(500))
    password_hash = db.Column(db.String(255), nullable=False)
    plan = db.Column(db.String(20), default="trial")  # trial | small | big
    status = db.Column(db.String(20), default="active")  # active | suspended
    trial_ends_at = db.Column(db.DateTime)
    subscription_ends_at = db.Column(db.DateTime)
    current_term = db.Column(db.String(30), default="First Term")
    current_session = db.Column(db.String(20), default="2026/2027")
    result_mode = db.Column(db.String(20), default="average")  # average | position
    created_at = db.Column(db.DateTime, default=utcnow)

    def access_state(self):
        now = utcnow()
        if self.status == "suspended":
            return "suspended"
        if self.subscription_ends_at and self.subscription_ends_at > now:
            return "active"
        if self.trial_ends_at and self.trial_ends_at > now:
            return "trial"
        return "expired"

    def days_left(self):
        end = self.subscription_ends_at if self.access_state() == "active" else self.trial_ends_at
        if not end:
            return 0
        return max(0, (end - utcnow()).days + (1 if (end - utcnow()).seconds else 0))


class SchoolSection(db.Model):
    __tablename__ = "school_sections"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    name = db.Column(db.String(60), nullable=False)
    __table_args__ = (db.UniqueConstraint("school_id", "name"),)


class SchoolClass(db.Model):
    __tablename__ = "school_classes"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    name = db.Column(db.String(60), nullable=False)
    __table_args__ = (db.UniqueConstraint("school_id", "section", "name"),)


class Teacher(db.Model):
    __tablename__ = "teachers"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow)


class Student(db.Model):
    __tablename__ = "students"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    gender = db.Column(db.String(10))
    parent_phone = db.Column(db.String(30))
    admission_no = db.Column(db.String(30))
    photo_url = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, default=utcnow)
    enrollments = db.relationship("StudentEnrollment", backref="student", cascade="all, delete-orphan", lazy="selectin")

    def to_dict(self):
        return {
            "id": self.id, "name": self.name, "gender": self.gender or "", "parent_phone": self.parent_phone or "",
            "admission_no": self.admission_no or "", "photo_url": self.photo_url,
            "enrollments": [{"section": e.section, "class_name": e.class_name} for e in self.enrollments],
        }


class StudentEnrollment(db.Model):
    __tablename__ = "student_enrollments"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    __table_args__ = (db.UniqueConstraint("student_id", "section"),)


class FeeStructure(db.Model):
    __tablename__ = "fee_structures"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    amount = db.Column(db.Integer, nullable=False, default=0)  # expected fee per term, Naira
    __table_args__ = (db.UniqueConstraint("school_id", "section", "class_name"),)


class Fee(db.Model):
    __tablename__ = "fees"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    amount = db.Column(db.Integer, nullable=False)
    term = db.Column(db.String(30), nullable=False)
    session = db.Column(db.String(20), nullable=False)
    method = db.Column(db.String(20), nullable=False)  # Cash | Transfer
    receipt_no = db.Column(db.String(30), nullable=False)
    paid_on = db.Column(db.Date, default=local_today, index=True)
    created_by = db.Column(db.String(120))
    created_at = db.Column(db.DateTime, default=utcnow)
    student = db.relationship("Student", lazy="joined")
    __table_args__ = (db.UniqueConstraint("school_id", "receipt_no"),)


class Attendance(db.Model):
    __tablename__ = "attendance"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    date = db.Column(db.Date, nullable=False, index=True)
    status = db.Column(db.String(10), nullable=False)  # present | absent
    __table_args__ = (db.UniqueConstraint("student_id", "section", "date"),)


class Result(db.Model):
    __tablename__ = "results"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    term = db.Column(db.String(30), nullable=False)
    session = db.Column(db.String(20), nullable=False)
    subject = db.Column(db.String(80), nullable=False)
    test = db.Column(db.Float, default=0)
    exam = db.Column(db.Float, default=0)
    total = db.Column(db.Float, default=0)
    __table_args__ = (db.UniqueConstraint("student_id", "section", "term", "session", "subject"),)


class ReportSheet(db.Model):
    __tablename__ = "report_sheets"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    section = db.Column(db.String(60), nullable=False)
    class_name = db.Column(db.String(60), nullable=False)
    term = db.Column(db.String(30), nullable=False)
    session = db.Column(db.String(20), nullable=False)
    total_score = db.Column(db.Float, default=0)
    num_subjects = db.Column(db.Integer, default=0)
    average = db.Column(db.Float, default=0)
    position = db.Column(db.Integer, default=0)
    out_of = db.Column(db.Integer, default=0)  # number of students ranked in this class
    teacher_remark = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=utcnow)
    student = db.relationship("Student", lazy="joined")
    __table_args__ = (db.UniqueConstraint("student_id", "section", "term", "session"),)


class AuditLog(db.Model):
    __tablename__ = "audit_logs"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, index=True)  # null = platform (super admin) action
    user_id = db.Column(db.Integer)
    user_name = db.Column(db.String(120))
    action = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, index=True)


class AiUsage(db.Model):
    __tablename__ = "ai_usage"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, nullable=False, index=True)
    kind = db.Column(db.String(20))  # students | results
    images = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=utcnow, index=True)


class Payment(db.Model):
    __tablename__ = "payments"
    id = db.Column(db.Integer, primary_key=True)
    school_id = db.Column(db.Integer, db.ForeignKey("schools.id"), nullable=False, index=True)
    plan = db.Column(db.String(20), nullable=False)
    amount = db.Column(db.Integer, nullable=False)  # Naira
    reference = db.Column(db.String(80), unique=True, nullable=False)
    status = db.Column(db.String(20), default="pending")  # pending | success | failed
    method = db.Column(db.String(20), default="paystack")  # paystack | manual
    created_at = db.Column(db.DateTime, default=utcnow)
    paid_at = db.Column(db.DateTime)
    school = db.relationship("School", lazy="joined")


class SuperAdmin(db.Model):
    __tablename__ = "super_admins"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
