import re
from typing import Any, Dict, List, Union

# Compiled regex patterns for PII & Secret Detection
# 1. Credit/Debit Card numbers (13-19 digits with optional spaces or dashes)
CARD_PATTERN = re.compile(r"\b(?:\d[ -]*?){13,19}\b")

# 2. Email addresses
EMAIL_PATTERN = re.compile(r"\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b")

# 3. Indian PAN Card (5 letters, 4 digits, 1 letter)
PAN_PATTERN = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")

# 4. Aadhaar / 12-digit Gov ID (groups of 4 digits)
AADHAAR_PATTERN = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")

# 5. Phone numbers (e.g., +91-9876543210, +91 98765 43210, or 10-digit Indian mobile starting 6-9, or US format)
PHONE_PATTERN = re.compile(
    r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\b[6-9]\d{9}\b|\b[6-9]\d{4}[\s-]\d{5}\b)"
)

# 6. UPI IDs (handle@bank where handle is alphanumeric/dots and bank has no standard TLD dot)
UPI_PATTERN = re.compile(r"\b([a-zA-Z0-9._-]+)@(okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi)\b", re.IGNORECASE)

# 7. JWT Tokens and Bearer Secrets
JWT_PATTERN = re.compile(r"\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b")
BEARER_PATTERN = re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE)
API_KEY_PATTERN = re.compile(r"\b(?:gsk_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})\b")

SENSITIVE_KEYS = {
    "password", "password_hash", "secret", "secret_key", "token",
    "access_token", "refresh_token", "authorization", "api_key",
    "card_number", "cvv", "pin", "ssn", "aadhaar", "pan", "phone",
    "mobile", "credit_card"
}


def mask_email(email: str) -> str:
    """
    Masks an email address preserving only the first character and domain.
    Example: 'alice.sharma@example.com' -> 'a***@example.com'
    """
    if not email or "@" not in email:
        return email
    local, domain = email.split("@", 1)
    if len(local) <= 1:
        masked_local = "*"
    else:
        masked_local = f"{local[0]}***"
    return f"{masked_local}@{domain}"


def mask_name(name: str) -> str:
    """
    Masks a person's full name for privacy in operational lists.
    Example: 'Alice Sharma' -> 'Alice S.'
    """
    if not name:
        return "Customer"
    parts = name.strip().split()
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0]}."


def _replace_card(match: re.Match) -> str:
    raw = match.group(0)
    digits = re.sub(r"\D", "", raw)
    if 13 <= len(digits) <= 19:
        return f"[REDACTED_CARD_****{digits[-4:]}]"
    return raw


def _replace_email(match: re.Match) -> str:
    return mask_email(match.group(0))


def redact_pii(text: str, mask_emails: bool = True) -> str:
    """
    Scrubs sensitive PII and credentials from arbitrary text strings.
    Safely preserves Order IDs (ORD-1001), Ticket IDs (TCK-101), and currency amounts.
    """
    if not text or not isinstance(text, str):
        return text

    scrubbed = text
    # Secrets first
    scrubbed = JWT_PATTERN.sub("[REDACTED_JWT]", scrubbed)
    scrubbed = BEARER_PATTERN.sub(r"\1[REDACTED_TOKEN]", scrubbed)
    scrubbed = API_KEY_PATTERN.sub("[REDACTED_API_KEY]", scrubbed)

    # Financial & Government IDs
    scrubbed = CARD_PATTERN.sub(_replace_card, scrubbed)
    scrubbed = AADHAAR_PATTERN.sub("[REDACTED_GOV_ID]", scrubbed)
    scrubbed = PAN_PATTERN.sub("[REDACTED_PAN]", scrubbed)
    scrubbed = UPI_PATTERN.sub("[REDACTED_UPI]", scrubbed)

    # Contact PII
    scrubbed = PHONE_PATTERN.sub("[REDACTED_PHONE]", scrubbed)
    if mask_emails:
        scrubbed = EMAIL_PATTERN.sub(_replace_email, scrubbed)

    return scrubbed


def redact_dict(data: Union[Dict[str, Any], List[Any], Any]) -> Any:
    """
    Recursively scrubs sensitive keys and PII values inside dictionaries/lists for safe logging.
    """
    if isinstance(data, dict):
        sanitized: Dict[str, Any] = {}
        for k, v in data.items():
            key_lower = str(k).lower()
            if key_lower in SENSITIVE_KEYS:
                sanitized[k] = "[REDACTED]"
            elif key_lower == "email" and isinstance(v, str):
                sanitized[k] = mask_email(v)
            else:
                sanitized[k] = redact_dict(v)
        return sanitized
    elif isinstance(data, list):
        return [redact_dict(item) for item in data]
    elif isinstance(data, str):
        return redact_pii(data)
    return data
