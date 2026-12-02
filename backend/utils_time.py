from datetime import datetime, timezone, timedelta

WAT = timedelta(hours=1)  # Nigeria is UTC+1, no daylight saving


def utcnow():
    """Naive UTC now (all DateTime columns store naive UTC)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def local_today():
    """Today's date in Nigeria."""
    return (utcnow() + WAT).date()
