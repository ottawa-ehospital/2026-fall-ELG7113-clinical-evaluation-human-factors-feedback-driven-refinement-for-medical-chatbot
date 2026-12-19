"""Translate the chat message into a count and a verifiable document scope."""

from dataclasses import dataclass, field
import re
from typing import Literal
from unicodedata import normalize

from ingest import Chunk

DEFAULT_QUESTION_COUNT = 3
QuizQuestionType = Literal["short_answer", "multiple_choice", "scenario_case_study"]
QUESTION_TYPE_LABELS = {
    "short_answer": "Short answer",
    "multiple_choice": "Multiple choice",
    "scenario_case_study": "Scenario case study",
}
LOCAL_QUESTION_TYPES = ("short_answer", "scenario_case_study")
QUESTION_TYPE_PATTERNS = {
    "short_answer": r"short[\s-]+answers?(?:\s+questions?)?",
    "multiple_choice": r"(?:multiple[\s-]+choices?(?:\s+questions?)?|mcqs?)",
    "scenario_case_study": (
        r"(?:(?:scenario(?:[\s-]+|\s*/\s*)case[\s-]+stud(?:y|ies)|"
        r"case[\s-]+stud(?:y|ies)(?:\s+scenarios?)?|scenario\s+analys(?:is|es))"
        r"(?:\s+questions?)?|scenario(?:-based)?\s+questions?)"
    ),
}
TYPE_PATTERN = "|".join(QUESTION_TYPE_PATTERNS.values())
TYPED_COUNT = re.compile(
    rf"(?<![\w-])(?:(?P<count>\d+)\s*(?P<kind>{TYPE_PATTERN})|(?P<label>{TYPE_PATTERN})\s*[:=]\s*(?P<value>\d+))\b",
    re.I,
)
TYPE_MENTION = re.compile(rf"\b(?:{TYPE_PATTERN})\b", re.I)
REQUEST_FIELD = re.compile(r"\b(topic|source|location|scope|questions?|question mix)\s*:\s*", re.I)
PDF_PAGES = re.compile(r"\b(?:pdf\s+)?(?:pages?|pp?\.)\s*(\d+)(?:\s*(?:[-–—]|\b(?:to|through)\b)\s*(\d+))?\b", re.I)
CHAPTER = re.compile(r"\bchapter\s+(\d+)\b", re.I)
CHAPTER_HEADING = re.compile(r"^(?:chapter\s+)?(\d+)(?:\s*[:.–—-]|\s*$)", re.I)
SOURCE_CLAUSE = re.compile(
    r"\b(?:from|within|in(?=\s+(?:the\s+)?section\b))\s+(.+?)"
    r"(?=\s+(?:on|about|covering|with|focus(?:ed|ing)?\s+on)\b|[;|\n]|$)", re.I,
)

NUMBER_WORDS = dict(zip("零〇一二两三四五六七八九", (0, 0, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9)))
NUMBER_UNITS = {"十": 10, "百": 100, "千": 1000, "万": 10000, "亿": 100000000}
COUNT = re.compile(
    r"(\d+|[零〇一二两三四五六七八九十百千万亿]+)\s*(?:道|个)?\s*"
    r"(?:简答题|题目|题|(?:(?:short[ -]answer|practice)\s+)?questions?\b)", re.I,
)
WHOLE_DOCUMENT = re.compile(
    r"(?:按|用|根据)?整份(?:资料|文档|pdf|教材)?|(?:按|根据)?全文|自动出题|"
    r"whole (?:pdf|document)|entire (?:pdf|document)",
    re.I,
)
EXCLUSIONS = re.compile(r"不要考|不要.*出题|不考|排除|除了|\b(?:except|excluding|exclude|without)\b", re.I)
ALIASES = {
    "护理实践中的伦理问题": "ethical issues in nursing practice",
    "伦理问题": "ethical issues in nursing practice",
    "伦理分析": "ethical analysis and nursing",
    "护理价值观": "values",
    "护理伦理": "ethics",
    "伦理": "ethics",
    "健康教育": "health education",
    "健康风险": "health risks",
    "健康问题": "health concerns",
    "认知发展": "cognitive changes",
    "专业沟通": "professional communication",
    "症状时间线": "sharing a symptom timeline",
    "就诊准备": "preparing for the visit",
    "随访计划": "follow up plan",
    "手卫生": "hand hygiene",
    "感染控制": "infection control",
    "患者安全": "patient safety",
}
FILLER = re.compile(
    r"^\s*(?:按|用)|我想要|给我|帮我|你能|能不能|请|根据|围绕|关于|有关|(?:这份|这个|这本)\s*(?:pdf|资料|文档|文件|教材)?|"
    r"只考|只用|只看|重点考|知识点|考点|(?:来)?出题|(?:来)?出|生成|(?:部分|小节|章节|内容|里面|中的|里的|中|里)?的|"
    r"部分|小节|章节|内容|里面|\b(?:i (?:want|need|would like)|can you|give me|pdf|document|section|chapter|generate|write|create|please|"
    r"from|on|in|about|using|based|the|this|some|a|short|answer|quiz|questions?|focus(?:ed|ing)?|covering|only|and|or|of)\b",
    re.I,
)
WORD = re.compile(r"[a-z0-9]+|[\u3400-\u9fff]+")
ALIAS_PATTERN = re.compile("|".join(sorted(ALIASES, key=len, reverse=True)))


@dataclass(frozen=True)
class QuizRequest:
    instruction: str
    count: int = DEFAULT_QUESTION_COUNT
    query: str = ""
    question_counts: dict[QuizQuestionType, int] = field(default_factory=dict)
    chapter: int | None = None
    section: str = ""
    pages: tuple[int, int] | None = None


def search_text(value: str) -> str:
    return " ".join(WORD.findall(normalize("NFKC", value).casefold()))


def read_count(value: str) -> int:
    if value.isdecimal():
        return int(value)
    if all(char in NUMBER_WORDS for char in value):
        return int("".join(str(NUMBER_WORDS[char]) for char in value))
    total = group = digit = 0
    for char in value:
        if char in NUMBER_WORDS:
            digit = NUMBER_WORDS[char]
        elif NUMBER_UNITS[char] < 10000:
            group += (digit or 1) * NUMBER_UNITS[char]
            digit = 0
        elif char == "万":
            total += (group + digit) * NUMBER_UNITS[char]
            group = digit = 0
        else:
            total = (total + group + digit) * NUMBER_UNITS[char]
            group = digit = 0
    return total + group + digit


def parse_quiz_request(instruction: str) -> QuizRequest:
    clean = normalize("NFKC", instruction).strip()
    if EXCLUSIONS.search(clean):
        raise ValueError("Name the sections or keywords to include, such as “Write 2 questions on health education.”")
    question_counts = {}
    for match in TYPED_COUNT.finditer(clean):
        wording = match["kind"] or match["label"]
        question_type = next(kind for kind, pattern in QUESTION_TYPE_PATTERNS.items() if re.fullmatch(pattern, wording, re.I))
        requested = int(match["count"] or match["value"])
        if requested < 1 or question_type in question_counts:
            raise ValueError("Give one positive count per question type.")
        question_counts[question_type] = requested
    remaining = TYPED_COUNT.sub(" ", clean)
    if TYPE_MENTION.search(remaining):
        raise ValueError("Give a count for each requested type, such as 2 short answers, 3 multiple choices, and 1 scenario case study.")

    pages = list(PDF_PAGES.finditer(remaining))
    chapters = list(CHAPTER.finditer(remaining))
    if len(pages) > 1 or len(chapters) > 1:
        raise ValueError("Specify one chapter and one continuous PDF page range per request.")
    page_range = None
    if pages:
        first, last = int(pages[0][1]), int(pages[0][2] or pages[0][1])
        if first < 1 or last < first:
            raise ValueError("Use an ascending PDF page range starting at page 1 or later.")
        page_range = (first, last)
    chapter = int(chapters[0][1]) if chapters else None
    remaining = CHAPTER.sub(" ", PDF_PAGES.sub(" ", remaining))
    counts = list(COUNT.finditer(remaining))
    if len(counts) > 1 or re.search(r"(?:各|分别)\s*(?:出|生成)", clean):
        raise ValueError("List the sections or topics and give one total question count.")
    count = sum(question_counts.values()) if question_counts else DEFAULT_QUESTION_COUNT
    if counts:
        total = read_count(counts[0][1])
        if total < 1:
            raise ValueError("Request at least one question.")
        if question_counts and total != count:
            raise ValueError("The total must equal the sum of the counts by question type.")
        count = total

    remainder = COUNT.sub(" ", remaining)
    fields = list(REQUEST_FIELD.finditer(remainder))
    values = {}
    for index, match in enumerate(fields):
        end = fields[index + 1].start() if index + 1 < len(fields) else len(remainder)
        values[match[1].lower()] = remainder[match.end():end].strip(" \t\r\n,;|.")
    location = next((values[label] for label in ("source", "location", "scope") if label in values), "")
    query = values.get("topic", remainder[:fields[0].start()] if fields else remainder)
    if not location and "topic" not in values and (question_counts or chapter or page_range):
        match = SOURCE_CLAUSE.search(query)
        if match:
            location = match[1]
            query = query[:match.start()] + " " + query[match.end():]

    section = re.sub(r"[\s,]+", " ", WHOLE_DOCUMENT.sub(" ", location)).strip(" ;|.:\"'“”‘’()")
    if re.fullmatch(r"(?:the\s+)?(?:this|current)\s+chapter", section, re.I):
        section = ""
    section = re.sub(r"^(?:(?:and|the|section|chapter)\s+)+|\s+(?:section|chapter|and)$", "", section, flags=re.I)
    section = section.strip(" \"'“”‘’()")
    if re.fullmatch(r"(?:and|(?:(?:uploaded|attached|current|this)\s+)*(?:pdf|document|file))", section, re.I):
        section = ""
    query = search_text(FILLER.sub(" ", WHOLE_DOCUMENT.sub(" ", query)))
    return QuizRequest(
        instruction=clean, count=count, query=query, question_counts=question_counts,
        chapter=chapter, section=section, pages=page_range,
    )


def request_scope(chunks: list[Chunk], request: QuizRequest, page_count: int) -> list[Chunk]:
    if request.pages:
        first, last = request.pages
        if last > page_count:
            raise ValueError(f"The attached PDF has {page_count} file pages. Use a page number in that range.")
        chunks = [chunk for chunk in chunks if first <= chunk.page <= last]
    if request.chapter is not None:
        chunks = [
            chunk for chunk in chunks
            if any(
                (match := CHAPTER_HEADING.match(heading.strip())) and int(match[1]) == request.chapter
                for heading in chunk.section_path or [chunk.section]
            )
        ]
        if not chunks:
            raise ValueError(f"Chapter {request.chapter} was not found in the selected PDF pages. Try a section title or PDF page range.")
    if request.section:
        section = search_text(request.section)
        chunks = [
            chunk for chunk in chunks
            if any(
                search_text(heading) == section or search_text(CHAPTER_HEADING.sub("", heading).strip()) == section
                for heading in chunk.section_path or [chunk.section]
            )
        ]
        if not chunks:
            raise ValueError(f"Section “{request.section}” was not found in the selected PDF location. Use the exact section title.")
    focused = scoped_chunks(chunks, request.query)
    if not focused and request.question_counts and (request.chapter is not None or request.section or request.pages):
        # The planner can match paraphrased topics while honoring the requested PDF location.
        return chunks
    return focused


def scoped_chunks(chunks: list[Chunk], query: str) -> list[Chunk]:
    if not query:
        return chunks
    variants = [query, *(ALIASES[chinese] for chinese in ALIAS_PATTERN.findall(query))]
    def comparable(value: str) -> str:
        value = re.sub(r"\bvalues?\b", "values", search_text(value))
        return re.sub(r"\s+", " ", re.sub(r"\b(?:and|of|the|in)\b", " ", value)).strip()

    def contains_heading(value: str, heading: str) -> bool:
        if re.search(r"[\u3400-\u9fff]", heading):
            return heading in value
        return f" {heading} " in f" {value} "

    paths = [chunk.section_path or [chunk.section] for chunk in chunks]
    headings = {section: comparable(section) for section in {section for path in paths for section in path}}
    normalized_queries = [comparable(value) for value in variants]
    section_matches = {
        section for section, heading in headings.items()
        if not re.fullmatch(r"第 \d+ 页", section)
        and len(heading) >= 2
        and any(contains_heading(value, heading) for value in normalized_queries)
    }
    if section_matches:
        specific_sections = {
            section for section in section_matches
            if not any(
                len(headings[other]) > len(headings[section])
                and contains_heading(headings[other], headings[section])
                for other in section_matches
            )
        }
        return [
            chunk for chunk, path in zip(chunks, paths, strict=True)
            if specific_sections.intersection(path)
        ]

    def includes(chunk: Chunk) -> bool:
        haystack = search_text(f"{chunk.section} {chunk.text}")
        words = set(haystack.split())
        for variant in variants:
            if all(term in words or (
                re.search(r"[\u3400-\u9fff]", term) and term in haystack
            ) for term in variant.split()):
                return True
        return False

    return [chunk for chunk in chunks if includes(chunk)]
