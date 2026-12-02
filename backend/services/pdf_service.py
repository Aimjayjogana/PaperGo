"""PDF generation with ReportLab. Report sheets are rendered on demand from stored totals."""
import io
from urllib.parse import urlparse
import requests
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.enums import TA_CENTER
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer, Image, PageBreak
from reportlab.graphics.shapes import Drawing, Circle, String
from utils import grade_for, GRADE_REMARK, ordinal

GREEN = colors.HexColor("#0F5C3F")
GOLD = colors.HexColor("#F2B705")
LIGHT = colors.HexColor("#EAF3EE")
INK = colors.HexColor("#1A1A1A")
_logo_cache = {}


def _style(name, **kw):
    return ParagraphStyle(name, fontName=kw.pop("fontName", "Helvetica"), textColor=kw.pop("textColor", INK), **kw)


def _fetch_logo(url):
    """Download the logo from Cloudinary only (blocks other hosts)."""
    if not url:
        return None
    if url in _logo_cache:
        return _logo_cache[url]
    data = None
    try:
        host = urlparse(url).hostname or ""
        if host.endswith("cloudinary.com"):
            small = url.replace("/upload/", "/upload/w_240,h_240,c_limit/", 1)
            r = requests.get(small, timeout=5)
            if r.ok and len(r.content) < 3_000_000:
                data = r.content
    except Exception:
        data = None
    if len(_logo_cache) > 50:
        _logo_cache.clear()
    _logo_cache[url] = data
    return data


def _initials(name):
    words = [w for w in (name or "").split() if w]
    return "".join(w[0] for w in words[:2]).upper() or "S"


def _logo_flowable(school, size=22 * mm):
    data = _fetch_logo(school.logo_url)
    if data:
        try:
            return Image(io.BytesIO(data), width=size, height=size, kind="proportional")
        except Exception:
            pass
    d = Drawing(size, size)
    d.add(Circle(size / 2, size / 2, size / 2 - 1, fillColor=GREEN, strokeColor=GOLD, strokeWidth=2))
    d.add(String(size / 2, size / 2 - 6, _initials(school.name), fontName="Helvetica-Bold", fontSize=16,
                 fillColor=colors.white, textAnchor="middle"))
    return d


def _header(school, title, width):
    name = _style("n", fontName="Helvetica-Bold", fontSize=15, alignment=TA_CENTER, textColor=GREEN, leading=18)
    small = _style("s", fontSize=8.5, alignment=TA_CENTER, leading=11)
    t = Table([[_logo_flowable(school), [Paragraph(school.name.upper(), name), Paragraph(school.address or "", small),
                                         Paragraph(f"Tel: {school.phone}", small)], ""]],
              colWidths=[26 * mm, width - 52 * mm, 26 * mm])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), 1.5, GOLD),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    ttl = _style("t", fontName="Helvetica-Bold", fontSize=12, alignment=TA_CENTER, textColor=GREEN, spaceBefore=8, spaceAfter=8)
    return [t, Paragraph(title, ttl)]


def _naira(n):
    return f"NGN {n:,.0f}"


def receipt_pdf(school, fee, expected, paid_total):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A5, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=10 * mm, bottomMargin=10 * mm,
                            title=f"Receipt {fee.receipt_no}")
    width = A5[0] - 24 * mm
    lab = _style("l", fontName="Helvetica-Bold", fontSize=9)
    val = _style("v", fontSize=9.5)
    balance = _naira(max(0, expected - paid_total)) if expected else "Fee not set"
    rows = [
        ("Receipt No", fee.receipt_no), ("Date", fee.paid_on.strftime("%d %B %Y") if fee.paid_on else ""),
        ("Student", fee.student.name), ("Admission No", fee.student.admission_no or "-"),
        ("Section", f"{fee.section} - {fee.class_name}"), ("Term / Session", f"{fee.term}, {fee.session}"),
        ("Payment Method", fee.method), ("Amount Paid", _naira(fee.amount)), ("Balance", balance),
    ]
    data = [[Paragraph(a, lab), Paragraph(str(b), val)] for a, b in rows]
    t = Table(data, colWidths=[38 * mm, width - 38 * mm])
    t.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#DDE3E0")),
                           ("BACKGROUND", (0, 7), (-1, 7), LIGHT), ("TOPPADDING", (0, 0), (-1, -1), 5),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
    sig = Table([["", "Secretary's Signature"]], colWidths=[width - 60 * mm, 60 * mm])
    sig.setStyle(TableStyle([("LINEABOVE", (1, 0), (1, 0), 0.8, INK), ("ALIGN", (1, 0), (1, 0), "CENTER"),
                             ("FONTSIZE", (0, 0), (-1, -1), 8)]))
    foot = _style("f", fontSize=8, alignment=TA_CENTER, textColor=colors.grey)
    doc.build(_header(school, "PAYMENT RECEIPT", width) + [t, Spacer(1, 22 * mm), sig, Spacer(1, 6),
              Paragraph("Thank you. Powered by PaperGo.", foot)])
    return buf.getvalue()


def _sheet_story(school, d, mode, width):
    """d = dict with sheet + results; builds one report sheet page."""
    sheet, student, results = d["sheet"], d["student"], d["results"]
    lab = _style("l", fontName="Helvetica-Bold", fontSize=9)
    val = _style("v", fontSize=9)
    info = Table([
        [Paragraph("Name", lab), Paragraph(student.name, val), Paragraph("Admission No", lab), Paragraph(student.admission_no or "-", val)],
        [Paragraph("Section", lab), Paragraph(sheet.section, val), Paragraph("Class", lab), Paragraph(sheet.class_name, val)],
        [Paragraph("Term", lab), Paragraph(sheet.term, val), Paragraph("Session", lab), Paragraph(sheet.session, val)],
    ], colWidths=[24 * mm, width / 2 - 24 * mm, 28 * mm, width / 2 - 28 * mm])
    info.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, GREEN), ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                              ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    head = ["Subject", "Test", "Exam", "Total /100", "Grade", "Remark"]
    rows = [head]
    for r in sorted(results, key=lambda x: x.subject):
        g = grade_for(r.total)
        rows.append([r.subject, f"{r.test:g}", f"{r.exam:g}", f"{r.total:g}", g, GRADE_REMARK[g]])
    t = Table(rows, colWidths=[width * 0.34, width * 0.11, width * 0.11, width * 0.15, width * 0.11, width * 0.18], repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), GREEN), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                           ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 9),
                           ("ALIGN", (1, 0), (-2, -1), "CENTER"), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C9D3CE")),
                           ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F7F8FA")]),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    big = _style("big", fontName="Helvetica-Bold", fontSize=20, textColor=GREEN, alignment=TA_CENTER, leading=24)
    sec = _style("sec", fontSize=10, alignment=TA_CENTER, leading=13)
    possible = sheet.num_subjects * 100
    if mode == "position":
        main = Paragraph(f"{ordinal(sheet.position)} Position out of {sheet.out_of} Students", big)
        second = Paragraph(f"Average: {sheet.average:.1f}", sec)
    else:
        main = Paragraph(f"Average: {sheet.average:.1f}", big)
        second = Paragraph(f"Position: {ordinal(sheet.position)} out of {sheet.out_of}", sec)
    summary = Table([[Paragraph(f"Total Score: <b>{sheet.total_score:g}</b> / {possible}", sec)], [main], [second]], colWidths=[width])
    summary.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 1.2, GOLD), ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                                 ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
    remark = Paragraph(f"<b>Class Teacher's Remark:</b> {sheet.teacher_remark or ''}", val)
    sigs = Table([["Class Teacher's Signature", "Principal's Signature"]], colWidths=[width / 2, width / 2])
    sigs.setStyle(TableStyle([("LINEABOVE", (0, 0), (0, 0), 0.8, INK), ("LINEABOVE", (1, 0), (1, 0), 0.8, INK),
                              ("ALIGN", (0, 0), (-1, -1), "CENTER"), ("FONTSIZE", (0, 0), (-1, -1), 8.5)]))
    foot = _style("f", fontSize=7.5, alignment=TA_CENTER, textColor=colors.grey)
    grading = Paragraph("Grading: A 70-100 | B 60-69 | C 50-59 | D 40-49 | F below 40", foot)
    return _header(school, "STUDENT REPORT SHEET", width) + [info, Spacer(1, 8), t, Spacer(1, 10), summary, Spacer(1, 8),
            remark, Spacer(1, 26 * mm), sigs, Spacer(1, 6), grading]


def report_pdf(school, sheets_data, mode):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=12 * mm, bottomMargin=12 * mm,
                            title="Report Sheets")
    width = A4[0] - 30 * mm
    story = []
    for i, d in enumerate(sheets_data):
        if i:
            story.append(PageBreak())
        story += _sheet_story(school, d, mode, width)
    doc.build(story)
    return buf.getvalue()
