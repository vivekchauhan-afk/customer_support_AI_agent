import os
import re
from typing import Dict, List

POLICY_FILE_PATH = os.path.join(os.path.dirname(__file__), "policy.md")

class PolicyRAG:
    def __init__(self, file_path: str = POLICY_FILE_PATH):
        self.file_path = file_path
        self.sections: Dict[str, str] = {}
        self.load_policy()

    def load_policy(self):
        if not os.path.exists(self.file_path):
            self.sections = {"general": "Standard return window is 14 days. Maximum automated refund is ₹5,000."}
            return

        with open(self.file_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Split markdown into sections based on ## headers
        raw_sections = re.split(r'\n##\s+', content)
        for sec in raw_sections:
            lines = sec.strip().split("\n")
            title = lines[0].lower().strip()
            body = "\n".join(lines[1:]).strip()
            self.sections[title] = body

    def search(self, query: str) -> str:
        """
        Retrieves relevant return policy section based on category or query terms.
        """
        query_lower = query.lower()
        matched = []

        # Check category keywords
        keywords = {
            "electronic": "electronics",
            "phone": "electronics",
            "monitor": "electronics",
            "earbud": "electronics",
            "cloth": "clothing & apparel",
            "jacket": "clothing & apparel",
            "shirt": "clothing & apparel",
            "perishable": "perishables & groceries",
            "food": "perishables & groceries",
            "book": "books & stationery",
            "escalat": "mandatory human review & escalation rules",
            "5000": "general principles",
            "rule": "general principles"
        }

        target_section = None
        for k, v in keywords.items():
            if k in query_lower:
                target_section = v
                break

        if target_section:
            for title, body in self.sections.items():
                if target_section in title:
                    matched.append(f"### {title.title()}\n{body}")

        # If not matched or for general query, return general principles and category summary
        if not matched:
            for title, body in self.sections.items():
                if "general" in title or "review" in title:
                    matched.append(f"### {title.title()}\n{body}")

        return "\n\n".join(matched) if matched else "Standard return window is 14 days. Max automatic refund is ₹5,000."

policy_rag = PolicyRAG()
