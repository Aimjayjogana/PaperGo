"""Saving scores, building report sheets and ranking (competition ranking: 1, 1, 3, 4)."""
import difflib
from models import Student, StudentEnrollment, Result, ReportSheet
from extensions import db
from utils import clean_text, auto_remark, utcnow


def norm(name):
    return " ".join((name or "").lower().split())


def roster(school_id, section, class_name):
    return (Student.query.join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .filter(Student.school_id == school_id, StudentEnrollment.school_id == school_id,
                    StudentEnrollment.section == section, StudentEnrollment.class_name == class_name)
            .order_by(Student.name).all())


def match_student(name, students):
    """Best roster match for an OCR'd name, or None."""
    n = norm(name)
    exact = [s for s in students if norm(s.name) == n]
    if exact:
        return exact[0]
    close = difflib.get_close_matches(n, [norm(s.name) for s in students], n=1, cutoff=0.75)
    if close:
        return next(s for s in students if norm(s.name) == close[0])
    return None


def _num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return 0.0
    return max(0.0, round(x, 1))


def build_report_sheets(school_id, section, class_name, term, session):
    """Recalculate totals, averages and positions for one class/term/session. Returns sheet count."""
    results = Result.query.filter_by(school_id=school_id, section=section, class_name=class_name,
                                     term=term, session=session).all()
    per = {}
    for r in results:
        per.setdefault(r.student_id, []).append(r.total or 0)
    existing = {s.student_id: s for s in ReportSheet.query.filter_by(
        school_id=school_id, section=section, class_name=class_name, term=term, session=session).all()}
    for sid, sheet in existing.items():
        if sid not in per:
            db.session.delete(sheet)
    totals = {sid: round(sum(v), 1) for sid, v in per.items()}
    out_of = len(totals)
    for sid, scores in per.items():
        total = totals[sid]
        avg = round(total / len(scores), 1)
        sheet = existing.get(sid) or ReportSheet(school_id=school_id, student_id=sid, section=section,
                                                 class_name=class_name, term=term, session=session)
        sheet.total_score, sheet.num_subjects, sheet.average = total, len(scores), avg
        sheet.out_of = out_of
        sheet.position = 1 + sum(1 for t in totals.values() if t > total)  # competition ranking
        if not sheet.teacher_remark:
            sheet.teacher_remark = auto_remark(avg)
        db.session.add(sheet)
    return out_of


def save_results(school_id, section, class_name, term, session, rows):
    """rows: [{student_id?, name, subjects:[{subject,test,exam,total?}]}]. Returns (sheet_count, created, error)."""
    students = roster(school_id, section, class_name)
    by_id = {s.id: s for s in students}
    created = 0
    if not rows:
        return 0, 0, "There are no students to save."
    seen = set()
    for i, row in enumerate(rows, 1):
        name = clean_text(row.get("name"), 120)
        student = by_id.get(row.get("student_id")) if row.get("student_id") else None
        if row.get("student_id") and not student:
            return 0, 0, f"Row {i}: that student is not in this class."
        if not student:
            if not name:
                return 0, 0, f"Row {i}: please enter the student's name."
            student = next((s for s in students if norm(s.name) == norm(name)), None)
        if not student:  # brand-new student -> create and enrol
            student = Student(school_id=school_id, name=name)
            db.session.add(student)
            db.session.flush()
            db.session.add(StudentEnrollment(school_id=school_id, student_id=student.id, section=section, class_name=class_name))
            students.append(student)
            created += 1
        if student.id in seen:
            return 0, 0, f"{student.name} appears twice. Please remove one row."
        seen.add(student.id)
        subjects = {}
        for sub in row.get("subjects") or []:
            subject = clean_text(sub.get("subject"), 80)
            if not subject:
                continue
            test, exam, total = _num(sub.get("test")), _num(sub.get("exam")), _num(sub.get("total"))
            if test + exam == 0 and total > 0:
                exam = total
            if test + exam > 100:
                return 0, 0, f"{student.name} - {subject}: total score cannot be more than 100."
            subjects[subject] = (test, exam)
        if not subjects:
            continue
        Result.query.filter_by(school_id=school_id, student_id=student.id, section=section, term=term, session=session).delete()
        for subject, (test, exam) in subjects.items():
            db.session.add(Result(school_id=school_id, student_id=student.id, section=section, class_name=class_name,
                                  term=term, session=session, subject=subject, test=test, exam=exam, total=round(test + exam, 1)))
    db.session.flush()
    count = build_report_sheets(school_id, section, class_name, term, session)
    return count, created, None
