from flask import Blueprint, request, g, Response
from extensions import db
from models import Result, ReportSheet, Student
from services.pdf_service import report_pdf
from services.results_service import roster
from routes.imports import finish_results
from utils import tenant, err, body, clean_text

bp = Blueprint("results", __name__)


def _filters():
    a = request.args
    return {"section": a.get("section"), "class_name": a.get("class_name"),
            "term": a.get("term") or g.school.current_term, "session": a.get("session") or g.school.current_session}


def _sheet_query(f):
    q = ReportSheet.query.filter_by(school_id=g.school_id, term=f["term"], session=f["session"])
    if f["section"]: q = q.filter_by(section=f["section"])
    if f["class_name"]: q = q.filter_by(class_name=f["class_name"])
    return q


def _pdf_for(sheets):
    data = []
    for sh in sheets:
        res = Result.query.filter_by(school_id=g.school_id, student_id=sh.student_id, section=sh.section,
                                     term=sh.term, session=sh.session).all()
        data.append({"sheet": sh, "student": sh.student, "results": res})
    return report_pdf(g.school, data, g.school.result_mode)  # mode read NOW -> switching modes updates every sheet


@bp.get("")
@tenant()
def grid():
    """Roster + existing scores for manual entry."""
    f = _filters()
    if not f["section"] or not f["class_name"]: return err("Please choose a section and class.")
    students = roster(g.school_id, f["section"], f["class_name"])
    res = Result.query.filter_by(school_id=g.school_id, section=f["section"], class_name=f["class_name"], term=f["term"], session=f["session"]).all()
    by = {}
    for r in res:
        by.setdefault(r.student_id, []).append({"subject": r.subject, "test": r.test, "exam": r.exam, "total": r.total})
    return {"rows": [{"student_id": s.id, "name": s.name, "subjects": by.get(s.id, [])} for s in students], **f}


@bp.post("/manual")
@tenant()
def manual():
    return finish_results(body(), "Entered results")


@bp.get("/report-sheets")
@tenant()
def sheets():
    f = _filters()
    rows = _sheet_query(f).all()
    rows.sort(key=lambda s: (s.section, s.class_name, s.position, s.student.name))
    return {"mode": g.school.result_mode, "sheets": [{
        "id": s.id, "student_id": s.student_id, "name": s.student.name, "section": s.section, "class_name": s.class_name,
        "term": s.term, "session": s.session, "total_score": s.total_score, "average": s.average, "position": s.position,
        "out_of": s.out_of, "num_subjects": s.num_subjects, "teacher_remark": s.teacher_remark} for s in rows]}


@bp.put("/report-sheets/<int:sid>/remark")
@tenant()
def remark(sid):
    s = ReportSheet.query.filter_by(id=sid, school_id=g.school_id).first()
    if not s: return err("Report sheet not found.", 404)
    s.teacher_remark = clean_text(body().get("teacher_remark"), 250)
    db.session.commit()
    return {"message": "Remark saved."}


def _pdf_response(sheets_list, name):
    if not sheets_list: return err("No report sheets found.", 404)
    return Response(_pdf_for(sheets_list), mimetype="application/pdf", headers={"Content-Disposition": f'inline; filename="{name}.pdf"'})


@bp.get("/report-sheets/pdf")
@tenant()
def all_pdf():
    f = _filters()
    sheets_list = _sheet_query(f).all()
    sheets_list.sort(key=lambda s: (s.section, s.class_name, s.student.name))
    return _pdf_response(sheets_list, "report-sheets")


@bp.get("/report/<int:student_id>")
@tenant()
def student_pdf(student_id):
    f = _filters()
    if not Student.query.filter_by(id=student_id, school_id=g.school_id).first(): return err("Student not found.", 404)
    sheets_list = _sheet_query(f).filter_by(student_id=student_id).all()  # 2 sections -> 2 separate sheets
    return _pdf_response(sheets_list, f"report-{student_id}")
