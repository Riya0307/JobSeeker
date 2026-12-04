import logging

from celery import shared_task
from django.db import DatabaseError

from .parsing import parse_resume

logger = logging.getLogger(__name__)


@shared_task(name="resumes.parse_resume")
def parse_resume_task(resume_id: int) -> dict:
    try:
        return parse_resume(resume_id)
    except DatabaseError as exc:
        logger.error("Resume %s parsing state could not be recorded (%s)", resume_id, type(exc).__name__)
        raise RuntimeError("Resume parsing state could not be recorded.") from None
