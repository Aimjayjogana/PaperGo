"""Gemini Vision OCR. Photos are sent straight to Gemini and are NOT stored anywhere."""
import base64
import json
import re
import requests
from flask import current_app


class AIError(Exception):
    pass


STUDENT_PROMPT = ("Extract all students from these images. Return JSON array with fields: name, gender, parent_phone. "
                  "Use \"Male\" or \"Female\" for gender, or an empty string if unknown. Return ONLY the JSON array.")
RESULT_PROMPT = ("Extract all students and their subject scores from these images. Return JSON array: "
                 "[{name, subjects: [{subject, test, exam, total}]}]. Scores must be numbers. "
                 "If a sheet shows only one total score per subject, put it in total and set test and exam to 0. "
                 "Return ONLY the JSON array.")


def _call(prompt, images):
    key = current_app.config["GEMINI_API_KEY"]
    if not key:
        raise AIError("AI scanning is not set up yet. Please contact PaperGo support.")
    parts = [{"text": prompt}]
    for data, mime in images:
        parts.append({"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}})
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{current_app.config['GEMINI_MODEL']}:generateContent"
    try:
        r = requests.post(
            url, headers={"x-goog-api-key": key, "Content-Type": "application/json"},
            json={"contents": [{"parts": parts}], "generationConfig": {"responseMimeType": "application/json", "temperature": 0}},
            timeout=90,
        )
        r.raise_for_status()
        text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        raise AIError("We could not read the photos. Please try clearer pictures.")
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    try:
        data = json.loads(text)
    except ValueError:
        raise AIError("We could not understand the photos. Please try clearer pictures.")
    if isinstance(data, dict):  # model sometimes wraps the array
        data = next((v for v in data.values() if isinstance(v, list)), [])
    if not isinstance(data, list):
        raise AIError("We could not find any records in the photos.")
    return data


def extract_students(images):
    return _call(STUDENT_PROMPT, images)


def extract_results(images):
    return _call(RESULT_PROMPT, images)
