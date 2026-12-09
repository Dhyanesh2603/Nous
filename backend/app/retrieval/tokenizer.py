"""Code-aware tokenizer for Nous's persistent inverted index.

Splits code identifiers across camelCase, PascalCase, snake_case,
SCREAMING_SNAKE_CASE, kebab-case, dots, and path separators while
preserving both the lowercased compound identifier and its sub-tokens.
"""

from __future__ import annotations

import re

MAX_POSITION = 65535

# Matches alphanumeric identifier runs possibly joined by underscores or hyphens
# (e.g., snake_case, SCREAMING_SNAKE, kebab-case, camelCase, PascalCase).
# Dots, slashes, whitespace, and other punctuation split into separate runs.
_RAW_IDENT_RE = re.compile(r"[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*")

# Splits a single alphanumeric segment on camelCase / PascalCase / acronym / digit boundaries:
#   parseAST       -> ["parse", "AST"]
#   XMLHttpRequest -> ["XML", "Http", "Request"]
#   camelCase2Test -> ["camel", "Case", "2", "Test"]
_SUBTOKEN_RE = re.compile(r"[A-Z]+(?=[A-Z][a-z]|\d|\b)|[A-Z]?[a-z]+|\d+|[A-Z]+")


class CodeTokenizer:
    """Tokenizer tailored for source code identifiers and natural-language comments."""

    def _split_identifier(self, raw: str) -> list[str]:
        """Split a raw identifier into lowercased sub-tokens."""
        parts: list[str] = []
        for segment in re.split(r"[_-]+", raw):
            if not segment:
                continue
            sub_matches = _SUBTOKEN_RE.findall(segment)
            for sub in sub_matches:
                lowered = sub.lower()
                if lowered:
                    parts.append(lowered)
        return parts

    def tokenize(self, text: str) -> list[str]:
        """Tokenize code/text into normalized lowercase terms.

        For multi-part identifiers (e.g. ``parseFile``, ``auth_service``,
        ``custom-header``), emits the lowercased alphanumeric compound term
        followed by each individual sub-token so both exact symbol lookups
        and partial sub-word queries match.
        """
        if not text:
            return []

        tokens: list[str] = []
        for match in _RAW_IDENT_RE.finditer(text):
            raw = match.group(0)
            parts = self._split_identifier(raw)
            if not parts:
                continue
            if len(parts) > 1:
                compound = "".join(parts)
                tokens.append(compound)
            tokens.extend(parts)
        return tokens

    def tokenize_with_positions(self, text: str) -> dict[str, list[int]]:
        """Tokenize text and return 0-indexed positions per term.

        Positions are capped at 65535 so they can be packed as ``uint16``.
        """
        tokens = self.tokenize(text)
        positions: dict[str, list[int]] = {}
        for idx, term in enumerate(tokens):
            pos = idx if idx <= MAX_POSITION else MAX_POSITION
            bucket = positions.get(term)
            if bucket is None:
                positions[term] = [pos]
            else:
                bucket.append(pos)
        return positions
