from io import BytesIO

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError
from django.test import override_settings
from kombu.exceptions import OperationalError
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.candidates.models import CandidateProfile
from apps.resumes.models import Resume, ResumeParsedData
from apps.resumes.parsing import parse_resume, parse_structured_text
from apps.resumes.tasks import parse_resume_task

User = get_user_model()


def text_pdf(lines):
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    font_ref = writer._add_object(font)
    page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref})})
    escaped = [line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") for line in lines]
    content = "BT /F1 11 Tf 72 740 Td 14 TL " + " Tj T* ".join(f"({line})" for line in escaped) + " Tj ET"
    stream = DecodedStreamObject(); stream.set_data(content.encode("latin-1"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    output = BytesIO(); writer.write(output)
    return output.getvalue()


@pytest.fixture(autouse=True)
def media(tmp_path):
    with override_settings(MEDIA_ROOT=tmp_path):
        yield


@pytest.fixture
def owner(db):
    user = User.objects.create_user(username="parse@example.com", email="parse@example.com", password="Pass-2026!")
    CandidateProfile.objects.create(user=user, headline="Keep me", current_company="Manual Co")
    return user


@pytest.fixture
def client(owner):
    result = APIClient(); result.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(owner).access_token}")
    return result


def make_resume(owner, content=None):
    content = content or text_pdf(["Skills", "Python, Django", "Experience", "Engineer at Acme | Jan 2020 - Present"])
    return Resume.objects.create(candidate=owner.candidate_profile, title="CV", file=SimpleUploadedFile("cv.pdf", content, content_type="application/pdf"), file_name="cv.pdf", file_type="application/pdf", file_size=len(content))


def test_deterministic_sections_skills_and_overlapping_experience():
    parsed = parse_structured_text("Skills\n Python, python ; Django \nExperience\nEngineer at Acme | Jan 2020 - Dec 2022\nLead at Beta | Jan 2022 - Present\nEducation\nBSc Computer Science\nProjects\nPortfolio\nCertifications\nAWS")
    assert parsed.skills == ["Python", "Django"]
    assert parsed.job_titles == ["Engineer", "Lead"]
    assert parsed.companies == ["Acme", "Beta"]
    assert parsed.estimated_experience_months is not None
    assert parsed.education == [{"summary": "BSc Computer Science"}]


@pytest.mark.django_db
def test_parse_service_is_idempotent_and_sets_last_results(owner):
    resume = make_resume(owner)
    first = parse_resume(resume.id)
    second = parse_resume(resume.id)
    parsed = resume.parsed_data
    assert first["status"] == "completed"
    assert second["cached"] is True
    assert parsed.skills == ["Python", "Django"]
    assert parsed.file_hash and parsed.extracted_at


@pytest.mark.django_db
def test_malformed_and_image_only_pdf_fail_safely(owner):
    malformed = make_resume(owner, b"%PDF-not-valid")
    result = parse_resume(malformed.id)
    assert result["status"] == "failed"
    assert malformed.parsed_data.parsing_error == "The uploaded PDF could not be parsed."
    blank = BytesIO(); writer = PdfWriter(); writer.add_blank_page(width=100, height=100); writer.write(blank)
    other = make_resume(owner, blank.getvalue())
    assert parse_resume(other.id)["status"] == "failed"
    assert "OCR" in other.parsed_data.parsing_error


@pytest.mark.django_db
def test_parse_endpoints_are_owned_and_queue_explicitly(client, owner, monkeypatch):
    own = make_resume(owner)
    other_user = User.objects.create_user(username="other-p@example.com", email="other-p@example.com", password="Pass-2026!")
    CandidateProfile.objects.create(user=other_user)
    foreign = make_resume(other_user)
    queued = []
    monkeypatch.setattr("apps.resumes.tasks.parse_resume_task.delay", lambda resume_id: queued.append(resume_id))
    response = client.post(f"/api/resumes/{own.id}/parse/")
    assert response.status_code == 202 and queued == [own.id]
    assert response.data["status"] == "pending"
    assert client.post(f"/api/resumes/{own.id}/parse/").status_code == 202
    assert queued == [own.id]
    assert parse_resume_task.apply(args=(own.id,), throw=True).get()["status"] == "completed"
    status_response = client.get(f"/api/resumes/{own.id}/parsed/")
    assert status_response.data["status"] == "completed"
    assert status_response.data["has_extracted_text"] is True
    assert client.post(f"/api/resumes/{own.id}/parse/").status_code == 200
    assert queued == [own.id]
    assert client.post(f"/api/resumes/{foreign.id}/parse/").status_code == 404
    assert client.get(f"/api/resumes/{foreign.id}/parsed/").status_code == 404
    assert APIClient().post(f"/api/resumes/{own.id}/parse/").status_code == 401


@pytest.mark.django_db
def test_broker_failure_is_retryable_and_does_not_duplicate_state(client, owner, monkeypatch, caplog):
    resume = make_resume(owner)
    url = f"/api/resumes/{resume.id}/parse/"

    def unavailable(_):
        raise OperationalError("private broker configuration")

    monkeypatch.setattr(parse_resume_task, "delay", unavailable)
    response = client.post(url)
    assert response.status_code == 503
    assert response.data["parsing_error"] == "Resume parsing could not be queued. Please try again."
    saved = ResumeParsedData.objects.get(resume=resume)
    assert saved.status == ResumeParsedData.Status.FAILED
    assert "OperationalError" in caplog.text
    assert "private broker configuration" not in caplog.text
    assert "private broker configuration" not in str(response.data)

    queued = []
    monkeypatch.setattr(parse_resume_task, "delay", queued.append)
    assert client.post(url).status_code == 202
    assert queued == [resume.id]
    assert ResumeParsedData.objects.get(resume=resume).pk == saved.pk
    assert parse_resume_task.apply(args=(resume.id,), throw=True).get()["status"] == "completed"


@pytest.mark.django_db
def test_storage_loss_after_queue_is_persisted_as_retryable(client, owner, monkeypatch):
    resume = make_resume(owner)
    monkeypatch.setattr(parse_resume_task, "delay", lambda _: None)
    url = f"/api/resumes/{resume.id}/parse/"
    assert client.post(url).status_code == 202
    resume.file.storage.delete(resume.file.name)
    assert parse_resume(resume.id)["status"] == "failed"
    response = client.get(f"/api/resumes/{resume.id}/parsed/")
    assert response.data["parsing_error"] == "The resume file is temporarily unavailable. Please try again."
    assert client.post(url).status_code == 503


@pytest.mark.django_db
def test_unexpected_worker_error_is_persisted_and_logged_safely(owner, monkeypatch, caplog):
    resume = make_resume(owner)

    def broken(_):
        raise RuntimeError("private resume content")

    monkeypatch.setattr("apps.resumes.parsing.parse_structured_text", broken)
    assert parse_resume(resume.id)["status"] == "failed"
    assert resume.parsed_data.parsing_error == "The resume could not be parsed."
    assert "RuntimeError" in caplog.text
    assert "private resume content" not in caplog.text


@pytest.mark.django_db
def test_worker_persistence_error_is_distinct_from_pdf_failure(owner, monkeypatch):
    resume = make_resume(owner)
    save = ResumeParsedData.save

    def fail_completed_write(state, *args, **kwargs):
        if state.status == state.Status.COMPLETED:
            raise DatabaseError("write rejected")
        return save(state, *args, **kwargs)

    monkeypatch.setattr(ResumeParsedData, "save", fail_completed_write)
    assert parse_resume(resume.id)["status"] == "failed"
    assert resume.parsed_data.parsing_error == "Resume parsing results could not be saved. Please try again."


@pytest.mark.django_db
def test_queue_error_after_worker_completes_preserves_result(client, owner, monkeypatch):
    resume = make_resume(owner)

    def accepted_but_disconnected(resume_id):
        assert parse_resume(resume_id)["status"] == "completed"
        raise OperationalError("connection dropped after acceptance")

    monkeypatch.setattr(parse_resume_task, "delay", accepted_but_disconnected)
    assert client.post(f"/api/resumes/{resume.id}/parse/").status_code == 202
    assert client.get(f"/api/resumes/{resume.id}/parsed/").data["status"] == "completed"


@pytest.mark.django_db
def test_profile_application_is_explicit_and_preserves_unselected_fields(client, owner):
    resume = make_resume(owner); parse_resume(resume.id)
    response = client.post(f"/api/resumes/{resume.id}/parsed/apply/", {"apply_skills": True, "apply_experience": False, "apply_current_job": False}, format="json")
    owner.candidate_profile.refresh_from_db()
    assert response.status_code == 200
    assert owner.candidate_profile.skills == ["Python", "Django"]
    assert owner.candidate_profile.current_company == "Manual Co"
    assert owner.candidate_profile.headline == "Keep me"


@pytest.mark.django_db
def test_replacing_file_invalidates_parsed_data(client, owner):
    resume = make_resume(owner); parse_resume(resume.id)
    replacement = text_pdf(["Skills", "Go"])
    response = client.patch(f"/api/resumes/{resume.id}/", {"file": SimpleUploadedFile("new.pdf", replacement, content_type="application/pdf")}, format="multipart")
    assert response.status_code == 200
    assert not ResumeParsedData.objects.filter(resume=resume).exists()
    assert response.data["parsing_status"] is None
