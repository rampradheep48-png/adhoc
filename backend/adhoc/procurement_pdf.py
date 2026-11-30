"""
ReportLab PDF Generators for the End-to-End Procurement Management System:
- Purchase Requisition (PR) PDF
- Request For Quotation (RFQ) PDF
- Comparative Statement (CS) PDF
- Purchase Order (PO) PDF
Uses Arial Unicode TTF when available on Windows for native Indian Rupee (₹) rendering.
No emojis anywhere. Clean enterprise light-mode printable documents.
"""

import os
from io import BytesIO
from decimal import Decimal
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont


FONT_REGULAR = "Helvetica"
FONT_BOLD = "Helvetica-Bold"
RUPEE_SYMBOL = "Rs. "

for reg_path, bold_path in [
    (r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf"),
    (r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\segoeuib.ttf"),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
]:
    if os.path.exists(reg_path):
        try:
            pdfmetrics.registerFont(TTFont("ProcSans", reg_path))
            if os.path.exists(bold_path):
                pdfmetrics.registerFont(TTFont("ProcSans-Bold", bold_path))
            else:
                pdfmetrics.registerFont(TTFont("ProcSans-Bold", reg_path))
            FONT_REGULAR = "ProcSans"
            FONT_BOLD = "ProcSans-Bold"
            RUPEE_SYMBOL = "₹"
            break
        except Exception:
            pass


def format_inr_pdf(val) -> str:
    try:
        d = Decimal(str(val or 0)).quantize(Decimal("0.01"))
    except Exception:
        d = Decimal("0.00")
    sign = "-" if d < 0 else ""
    d = abs(d)
    whole_str, dec_str = f"{d:.2f}".split(".")
    if len(whole_str) > 3:
        last3 = whole_str[-3:]
        rest = whole_str[:-3]
        parts = []
        while len(rest) > 2:
            parts.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.insert(0, rest)
        formatted_whole = ",".join(parts) + "," + last3
    else:
        formatted_whole = whole_str
    return f"{sign}{RUPEE_SYMBOL}{formatted_whole}.{dec_str}"


def _build_styles():
    base = getSampleStyleSheet()
    return {
        "brand": ParagraphStyle("Brand", parent=base["Normal"], fontName=FONT_BOLD, fontSize=14, textColor=colors.HexColor("#1e3a8a"), leading=18),
        "subbrand": ParagraphStyle("SubBrand", parent=base["Normal"], fontName=FONT_REGULAR, fontSize=8.5, textColor=colors.HexColor("#475569"), leading=12),
        "doc_title": ParagraphStyle("DocTitle", parent=base["Normal"], fontName=FONT_BOLD, fontSize=13, textColor=colors.HexColor("#0f172a"), alignment=2, leading=16),
        "doc_sub": ParagraphStyle("DocSub", parent=base["Normal"], fontName=FONT_REGULAR, fontSize=8.5, textColor=colors.HexColor("#475569"), alignment=2, leading=12),
        "section": ParagraphStyle("Section", parent=base["Normal"], fontName=FONT_BOLD, fontSize=10, textColor=colors.HexColor("#1e3a8a"), spaceBefore=8, spaceAfter=4),
        "cell": ParagraphStyle("Cell", parent=base["Normal"], fontName=FONT_REGULAR, fontSize=8.5, textColor=colors.HexColor("#1e293b"), leading=11),
        "cell_bold": ParagraphStyle("CellBold", parent=base["Normal"], fontName=FONT_BOLD, fontSize=8.5, textColor=colors.HexColor("#0f172a"), leading=11),
        "cell_right": ParagraphStyle("CellRight", parent=base["Normal"], fontName=FONT_REGULAR, fontSize=8.5, textColor=colors.HexColor("#1e293b"), alignment=2, leading=11),
        "cell_hdr": ParagraphStyle("CellHdr", parent=base["Normal"], fontName=FONT_BOLD, fontSize=8, textColor=colors.white, leading=10),
        "small": ParagraphStyle("Small", parent=base["Normal"], fontName=FONT_REGULAR, fontSize=7.5, textColor=colors.HexColor("#64748b"), leading=10),
    }


def _header_block(styles, doc_label: str, doc_number: str, doc_date: str):
    left = [
        Paragraph("ADHOC ENTERPRISE CORP", styles["brand"]),
        Paragraph("Enterprise Procurement & Supply Chain Division | Bengaluru, India", styles["subbrand"]),
    ]
    right = [
        Paragraph(doc_label, styles["doc_title"]),
        Paragraph(f"Ref #: {doc_number} | Date: {doc_date}", styles["doc_sub"]),
    ]
    tbl = Table([[left, right]], colWidths=["55%", "45%"])
    tbl.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LINEBELOW", (0, 0), (-1, 0), 1.5, colors.HexColor("#1e3a8a")),
    ]))
    return tbl


def _meta_grid(styles, rows):
    data = [[Paragraph(str(k), styles["cell_bold"]), Paragraph(str(v or "-"), styles["cell"])] for pair in rows for k, v in pair]
    paired = []
    for row_pairs in rows:
        flat = []
        for k, v in row_pairs:
            flat.append(Paragraph(str(k), styles["cell_bold"]))
            flat.append(Paragraph(str(v or "-"), styles["cell"]))
        while len(flat) < 4:
            flat.extend(["", ""])
        paired.append(flat)
    tbl = Table(paired, colWidths=["20%", "30%", "20%", "30%"])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]))
    return tbl


def generate_pr_pdf(req) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    styles = _build_styles()
    elements = []

    req_date = str(req.requisition_date or req.created_at.date())
    elements.append(_header_block(styles, "PURCHASE REQUISITION", req.requisition_id, req_date))
    elements.append(Spacer(1, 8))

    elements.append(_meta_grid(styles, [
        [("Requisition Title", req.title), ("Workflow Status", req.status)],
        [("Requester", req.requester_name), ("Department", req.department)],
        [("Cost Centre", req.cost_centre), ("Priority", req.urgency)],
        [("Req. Delivery Date", str(req.required_delivery_date)), ("Estimated Total", format_inr_pdf(req.estimated_total_cost))],
        [("HOD Approval", req.hod_approval_status), ("Assigned Officer", (req.assigned_officer.get_full_name() or req.assigned_officer.username) if req.assigned_officer else "Unassigned")],
    ]))

    elements.append(Paragraph("Business Justification & Technical Specifications", styles["section"]))
    just_tbl = Table([
        [Paragraph("Business Justification", styles["cell_bold"]), Paragraph(req.business_justification or req.reason_for_purchase or "-", styles["cell"])],
        [Paragraph("Technical Specifications", styles["cell_bold"]), Paragraph(req.specification_notes or "-", styles["cell"])],
    ], colWidths=["28%", "72%"])
    just_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f8fafc")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(just_tbl)

    elements.append(Paragraph("Requested Line Items", styles["section"]))
    item_rows = [[
        Paragraph("#", styles["cell_hdr"]),
        Paragraph("Item Description", styles["cell_hdr"]),
        Paragraph("Category", styles["cell_hdr"]),
        Paragraph("Qty / Unit", styles["cell_hdr"]),
        Paragraph("Est. Unit Price", styles["cell_hdr"]),
        Paragraph("Est. Total", styles["cell_hdr"]),
    ]]
    for idx, it in enumerate(req.items.all(), start=1):
        item_rows.append([
            Paragraph(str(idx), styles["cell"]),
            Paragraph(f"<b>{it.item_name}</b><br/><font size='7.5' color='#475569'>{it.specifications or ''}</font>", styles["cell"]),
            Paragraph(it.category, styles["cell"]),
            Paragraph(f"{it.quantity} {it.unit_measure}", styles["cell"]),
            Paragraph(format_inr_pdf(it.estimated_unit_price), styles["cell_right"]),
            Paragraph(format_inr_pdf(it.estimated_total), styles["cell_right"]),
        ])
    item_rows.append([
        "", "", "", "",
        Paragraph("Total Estimated Cost", styles["cell_bold"]),
        Paragraph(format_inr_pdf(req.estimated_total_cost), styles["cell_bold"]),
    ])
    it_tbl = Table(item_rows, colWidths=["6%", "38%", "15%", "13%", "14%", "14%"])
    it_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#eff6ff")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(it_tbl)
    elements.append(Spacer(1, 14))
    elements.append(Paragraph("System-generated Enterprise Purchase Requisition Document | Adhoc Procurement Management System", styles["small"]))

    doc.build(elements)
    return buf.getvalue()


def generate_rfq_pdf(rfq) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    styles = _build_styles()
    req = rfq.requisition
    elements = []

    elements.append(_header_block(styles, "REQUEST FOR QUOTATION (RFQ)", rfq.rfq_number, str(rfq.created_at.date())))
    elements.append(Spacer(1, 8))

    elements.append(_meta_grid(styles, [
        [("RFQ Title", rfq.title), ("Linked PR Number", req.requisition_id)],
        [("Department", req.department), ("Submission Deadline", str(rfq.submission_deadline))],
        [("Req. Delivery Date", str(rfq.required_delivery_date or req.required_delivery_date)), ("Payment Terms", rfq.payment_terms_requested)],
        [("Delivery Location", rfq.delivery_location), ("Delivery Terms", rfq.delivery_terms)],
        [("Warranty Req.", rfq.warranty_requirements), ("RFQ Status", rfq.rfq_status)],
    ]))

    elements.append(Paragraph("Scope of Supply, Technical Specifications & Instructions", styles["section"]))
    spec_tbl = Table([
        [Paragraph("Specifications", styles["cell_bold"]), Paragraph(rfq.specifications or req.specification_notes or "-", styles["cell"])],
        [Paragraph("Technical Req.", styles["cell_bold"]), Paragraph(rfq.technical_requirements or "-", styles["cell"])],
        [Paragraph("Delivery Req.", styles["cell_bold"]), Paragraph(rfq.delivery_requirements or "-", styles["cell"])],
        [Paragraph("Additional Notes", styles["cell_bold"]), Paragraph(rfq.additional_instructions or "-", styles["cell"])],
    ], colWidths=["24%", "76%"])
    spec_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f8fafc")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(spec_tbl)

    elements.append(Paragraph("Items Requested", styles["section"]))
    rows = [[
        Paragraph("#", styles["cell_hdr"]),
        Paragraph("Item Name & Specs", styles["cell_hdr"]),
        Paragraph("Category", styles["cell_hdr"]),
        Paragraph("Quantity", styles["cell_hdr"]),
        Paragraph("Unit", styles["cell_hdr"]),
    ]]
    for idx, it in enumerate(req.items.all(), start=1):
        rows.append([
            Paragraph(str(idx), styles["cell"]),
            Paragraph(f"<b>{it.item_name}</b><br/><font size='7.5' color='#475569'>{it.specifications or ''}</font>", styles["cell"]),
            Paragraph(it.category, styles["cell"]),
            Paragraph(str(it.quantity), styles["cell"]),
            Paragraph(it.unit_measure, styles["cell"]),
        ])
    it_tbl = Table(rows, colWidths=["6%", "52%", "16%", "12%", "14%"])
    it_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(it_tbl)

    elements.append(Paragraph("Invited Vendors", styles["section"]))
    vrows = [[
        Paragraph("Vendor Code", styles["cell_hdr"]),
        Paragraph("Vendor Name", styles["cell_hdr"]),
        Paragraph("Email", styles["cell_hdr"]),
        Paragraph("Status", styles["cell_hdr"]),
    ]]
    for iv in rfq.invited_vendors.select_related("vendor").all():
        vrows.append([
            Paragraph(iv.vendor.vendor_code, styles["cell"]),
            Paragraph(iv.vendor.name, styles["cell_bold"]),
            Paragraph(iv.vendor.email, styles["cell"]),
            Paragraph(iv.invitation_status, styles["cell"]),
        ])
    v_tbl = Table(vrows, colWidths=["18%", "34%", "28%", "20%"])
    v_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(v_tbl)

    doc.build(elements)
    return buf.getvalue()


def generate_cs_pdf(cs) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm, bottomMargin=12 * mm)
    styles = _build_styles()
    req = cs.requisition
    rfq = cs.rfq
    elements = []

    elements.append(_header_block(styles, "COMPARATIVE STATEMENT (CS)", cs.cs_number, str(cs.prepared_at.date())))
    elements.append(Spacer(1, 6))

    elements.append(_meta_grid(styles, [
        [("PR Number", f"{req.requisition_id} - {req.title}"), ("RFQ Number", rfq.rfq_number)],
        [("Department / Cost Centre", f"{req.department} / {req.cost_centre}"), ("Estimated PR Budget", format_inr_pdf(req.estimated_total_cost))],
        [("Lowest Landed (L1)", f"{cs.lowest_landed_vendor.name if cs.lowest_landed_vendor else '-'} ({format_inr_pdf(cs.lowest_landed_cost)})"),
         ("Recommended Vendor", f"{cs.recommended_vendor.name if cs.recommended_vendor else '-'} ({format_inr_pdf(cs.recommended_landed_cost)})")],
        [("Procurement Head", f"{cs.procurement_head_status} ({cs.procurement_head_remarks or '-'})"),
         ("Final HOD Decision", f"{cs.final_hod_status} ({cs.final_hod_remarks or '-'})")],
    ]))

    elements.append(Paragraph("Vendor Comparative Matrix (All Amounts in Indian Rupees)", styles["section"]))
    headers = [
        Paragraph("Vendor Name", styles["cell_hdr"]),
        Paragraph("Basic Price", styles["cell_hdr"]),
        Paragraph("Discount", styles["cell_hdr"]),
        Paragraph("GST", styles["cell_hdr"]),
        Paragraph("Freight", styles["cell_hdr"]),
        Paragraph("Addl. Charges", styles["cell_hdr"]),
        Paragraph("Total Landed Cost", styles["cell_hdr"]),
        Paragraph("Delivery / Warranty", styles["cell_hdr"]),
        Paragraph("Payment Terms", styles["cell_hdr"]),
        Paragraph("Tech Status", styles["cell_hdr"]),
        Paragraph("Comm Status", styles["cell_hdr"]),
    ]
    rows = [headers]
    quotes = rfq.quotations.select_related("vendor").all().order_by("total_landed_cost")
    for q in quotes:
        addl = (q.installation_charges or Decimal("0")) + (q.other_charges or Decimal("0")) + (q.other_taxes or Decimal("0"))
        landed = q.total_landed_cost or q.total_quote_price
        tag = ""
        if cs.recommended_vendor_id == q.vendor_id:
            tag += " [RECOMMENDED]"
        if cs.lowest_landed_vendor_id == q.vendor_id:
            tag += " [L1]"
        rows.append([
            Paragraph(f"<b>{q.vendor.name}</b><br/><font size='7'>{q.quote_number}{tag}</font>", styles["cell"]),
            Paragraph(format_inr_pdf(q.gross_amount or q.unit_price), styles["cell_right"]),
            Paragraph(format_inr_pdf(q.discount_amount), styles["cell_right"]),
            Paragraph(format_inr_pdf(q.gst_amount), styles["cell_right"]),
            Paragraph(format_inr_pdf(q.delivery_charges), styles["cell_right"]),
            Paragraph(format_inr_pdf(addl), styles["cell_right"]),
            Paragraph(format_inr_pdf(landed), styles["cell_bold"]),
            Paragraph(f"{q.delivery_lead_time_days}d / {q.warranty_months}m", styles["cell"]),
            Paragraph(q.payment_terms, styles["cell"]),
            Paragraph(q.technical_status, styles["cell"]),
            Paragraph(q.commercial_status, styles["cell"]),
        ])
    cs_tbl = Table(rows, colWidths=["14%", "9%", "8%", "8%", "8%", "8%", "11%", "9%", "9%", "8%", "8%"])
    cs_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(cs_tbl)

    elements.append(Paragraph("Selection Justification & Approval Notes", styles["section"]))
    notes_tbl = Table([
        [Paragraph("Officer Justification", styles["cell_bold"]), Paragraph(cs.selection_justification or "-", styles["cell"])],
        [Paragraph("Prepared By", styles["cell_bold"]), Paragraph((cs.prepared_by.get_full_name() or cs.prepared_by.username) if cs.prepared_by else "-", styles["cell"])],
    ], colWidths=["22%", "78%"])
    notes_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f8fafc")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(notes_tbl)

    doc.build(elements)
    return buf.getvalue()


def generate_procurement_po_pdf(po) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    styles = _build_styles()
    req = po.requisition
    elements = []

    elements.append(_header_block(styles, "PURCHASE ORDER (PO)", po.po_number, str(po.issue_date)))
    elements.append(Spacer(1, 8))

    hod_approver = (req.final_hod_user.get_full_name() or req.final_hod_user.username) if req.final_hod_user else "Approved by HOD"
    elements.append(_meta_grid(styles, [
        [("Vendor", f"{po.vendor.name} ({po.vendor.vendor_code})"), ("PO Status", po.status)],
        [("Vendor GSTIN / Email", f"{po.vendor.tax_id or '-'} | {po.vendor.email}"), ("Linked PR Number", req.requisition_id)],
        [("Delivery Due Date", str(po.delivery_due_date)), ("Payment Terms", po.payment_terms)],
        [("Warranty Terms", po.warranty_terms), ("Final HOD Approval", f"{req.final_hod_approval_status} ({hod_approver})")],
        [("Shipping Address", po.shipping_address), ("Billing Address", po.billing_address)],
    ]))

    elements.append(Paragraph("Ordered Items & Commercial Breakdown", styles["section"]))
    rows = [[
        Paragraph("#", styles["cell_hdr"]),
        Paragraph("Item Description & Specifications", styles["cell_hdr"]),
        Paragraph("Qty", styles["cell_hdr"]),
        Paragraph("Unit Price", styles["cell_hdr"]),
        Paragraph("Discount", styles["cell_hdr"]),
        Paragraph("GST", styles["cell_hdr"]),
        Paragraph("Line Total", styles["cell_hdr"]),
    ]]
    po_items = list(po.po_items.all())
    if po_items:
        for idx, it in enumerate(po_items, start=1):
            rows.append([
                Paragraph(str(idx), styles["cell"]),
                Paragraph(f"<b>{it.item_name}</b><br/><font size='7.5'>{it.specifications or ''}</font>", styles["cell"]),
                Paragraph(f"{it.quantity} {it.unit_measure}", styles["cell"]),
                Paragraph(format_inr_pdf(it.unit_price), styles["cell_right"]),
                Paragraph(format_inr_pdf(it.discount_amount), styles["cell_right"]),
                Paragraph(format_inr_pdf(it.gst_amount), styles["cell_right"]),
                Paragraph(format_inr_pdf(it.line_total), styles["cell_right"]),
            ])
    else:
        for idx, it in enumerate(req.items.all(), start=1):
            rows.append([
                Paragraph(str(idx), styles["cell"]),
                Paragraph(f"<b>{it.item_name}</b>", styles["cell"]),
                Paragraph(f"{it.quantity} {it.unit_measure}", styles["cell"]),
                Paragraph(format_inr_pdf(it.estimated_unit_price), styles["cell_right"]),
                Paragraph(format_inr_pdf(0), styles["cell_right"]),
                Paragraph("-", styles["cell_right"]),
                Paragraph(format_inr_pdf(it.estimated_total), styles["cell_right"]),
            ])

    rows.append(["", "", "", "", "", Paragraph("Subtotal", styles["cell_bold"]), Paragraph(format_inr_pdf(po.subtotal_amount), styles["cell_right"])])
    rows.append(["", "", "", "", "", Paragraph("Discount", styles["cell_bold"]), Paragraph(f"- {format_inr_pdf(po.discount_amount)}", styles["cell_right"])])
    rows.append(["", "", "", "", "", Paragraph(f"GST ({po.tax_rate}%)", styles["cell_bold"]), Paragraph(format_inr_pdf(po.tax_amount), styles["cell_right"])])
    rows.append(["", "", "", "", "", Paragraph("Freight / Addl.", styles["cell_bold"]), Paragraph(format_inr_pdf(po.additional_charges), styles["cell_right"])])
    rows.append(["", "", "", "", "", Paragraph("Grand Total", styles["cell_bold"]), Paragraph(format_inr_pdf(po.total_amount), styles["cell_bold"])])

    it_tbl = Table(rows, colWidths=["6%", "34%", "10%", "13%", "11%", "12%", "14%"])
    it_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#eff6ff")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(it_tbl)

    elements.append(Paragraph("Terms & Conditions & Authorisation", styles["section"]))
    tc_tbl = Table([
        [Paragraph("Terms & Conditions", styles["cell_bold"]), Paragraph((po.terms_and_conditions or "").replace("\n", "<br/>"), styles["cell"])],
        [Paragraph("Authorised Signatory", styles["cell_bold"]), Paragraph(f"{po.authorized_by} | Delivery Schedule: {po.delivery_schedule}", styles["cell"])],
    ], colWidths=["24%", "76%"])
    tc_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f8fafc")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(tc_tbl)

    doc.build(elements)
    return buf.getvalue()
