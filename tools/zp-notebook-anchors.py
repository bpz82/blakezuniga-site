#!/usr/bin/env python3
"""Build quote-to-notebook-page anchors with local PP-OCRv5 ONNX models."""

import argparse
import json
import math
import sys
import time
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

DET_MAX_SIDE = 1280
DET_THRESHOLD = 0.3
DET_BOX_THRESHOLD = 0.5
DET_UNCLIP_RATIO = 1.6
REC_HEIGHT = 48
REC_MIN_WIDTH = 48
REC_MAX_WIDTH = 1600
BOX_PADDING = 0.008
MAX_CANDIDATE_PAGES = 8
MAX_WINDOWS_PER_PAGE = 3
TOKEN_QUERY_MAX_CHARS = 12
MIN_QUOTE_WORDS = 3
MIN_QUOTE_CHARS = 18
SHORT_QUOTE_CHARS = 35
SHORT_QUOTE_MIN_SCORE = 0.75


@dataclass(frozen=True)
class PageSpec:
    notebook_id: str
    page_id: str
    file: Path
    width: int
    height: int

    @property
    def key(self):
        return f"{self.notebook_id}:{self.page_id}"


@dataclass(frozen=True)
class CharCell:
    line_idx: int
    x0: float
    x1: float
    y0: float
    y1: float


@dataclass
class PageText:
    spec: PageSpec
    text: str
    cells: list


def log(message):
    print(message, file=sys.stderr, flush=True)


def read_json(path):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path, data):
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def write_compact_json(path, data):
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--models-dir",
        default="/workspace/website/shared-tools/models/ppocrv5",
        help="Directory containing det.onnx, rec.onnx, and dict.txt",
    )
    parser.add_argument("--pages-manifest", required=True)
    parser.add_argument("--quotes", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--web-out", help="Optional compact anchor JSON for the frontend")
    parser.add_argument("--ocr-cache", help="Optional per-page OCR JSON cache")
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--min-score", type=float, default=0.62)
    args = parser.parse_args()
    if args.threads < 1:
        parser.error("--threads must be at least 1")
    if not 0.0 <= args.min_score <= 1.0:
        parser.error("--min-score must be between 0 and 1")
    return args


def load_pages(path):
    manifest_path = Path(path)
    manifest = read_json(path)
    pages = []
    seen = set()
    for item in manifest.get("pages", []):
        file_path = Path(item["file"])
        if not file_path.is_absolute():
            file_path = manifest_path.parent / file_path
        page = PageSpec(
            notebook_id=str(item["notebookId"]),
            page_id=str(item["pageId"]),
            file=file_path,
            width=int(item["width"]),
            height=int(item["height"]),
        )
        if page.width <= 0 or page.height <= 0:
            raise ValueError(f"Invalid dimensions for {page.key}")
        if page.key in seen:
            raise ValueError(f"Duplicate page key: {page.key}")
        seen.add(page.key)
        pages.append(page)
    return pages


def load_quotes(path):
    quotes = read_json(path).get("quotes", [])
    seen = set()
    for quote in quotes:
        quote_id = str(quote["quoteId"])
        if quote_id in seen:
            raise ValueError(f"Duplicate quoteId: {quote_id}")
        seen.add(quote_id)
    return quotes


def order_quad(points):
    """Return quadrilateral points in TL, TR, BR, BL order."""
    points = np.asarray(points, dtype=np.float32).reshape(4, 2)
    center = points.mean(axis=0)
    angles = np.arctan2(points[:, 1] - center[1], points[:, 0] - center[0])
    ordered = points[np.argsort(angles)]
    ordered = np.roll(ordered, -int(np.argmin(ordered.sum(axis=1))), axis=0)
    signed_area = 0.5 * sum(
        ordered[i, 0] * ordered[(i + 1) % 4, 1]
        - ordered[(i + 1) % 4, 0] * ordered[i, 1]
        for i in range(4)
    )
    if signed_area < 0:
        ordered = ordered[[0, 3, 2, 1]]
    return ordered.astype(np.float32)


def expand_rectangle(box, distance):
    """Offset a rectangle outward by a perpendicular pixel distance."""
    box = order_quad(box)
    signed_area = 0.5 * sum(
        box[i, 0] * box[(i + 1) % 4, 1]
        - box[(i + 1) % 4, 0] * box[i, 1]
        for i in range(4)
    )
    orientation = 1.0 if signed_area >= 0 else -1.0

    def outward_normal(start, end):
        edge = end - start
        length = float(np.linalg.norm(edge))
        if length < 1e-6:
            return np.zeros(2, dtype=np.float32)
        return orientation * np.array([edge[1], -edge[0]], dtype=np.float32) / length

    expanded = []
    for idx in range(4):
        previous = box[(idx - 1) % 4]
        current = box[idx]
        following = box[(idx + 1) % 4]
        normal_a = outward_normal(previous, current)
        normal_b = outward_normal(current, following)
        expanded.append(current + distance * (normal_a + normal_b))
    return np.asarray(expanded, dtype=np.float32)


def unclip_box(box, ratio=DET_UNCLIP_RATIO):
    area = abs(float(cv2.contourArea(box.astype(np.float32))))
    perimeter = float(cv2.arcLength(box.astype(np.float32), True))
    if perimeter < 1e-6:
        return order_quad(box)
    return expand_rectangle(box, area * ratio / perimeter)


def mean_box_score(prob, box):
    points = np.rint(box).astype(np.int32)
    x, y, width, height = cv2.boundingRect(points)
    x0, y0 = max(0, x), max(0, y)
    x1 = min(prob.shape[1], x + width)
    y1 = min(prob.shape[0], y + height)
    if x1 <= x0 or y1 <= y0:
        return 0.0
    local = points - np.array([x0, y0], dtype=np.int32)
    mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
    cv2.fillPoly(mask, [local], 1)
    return float(cv2.mean(prob[y0:y1, x0:x1], mask=mask)[0])


def sort_reading_order(boxes):
    if not boxes:
        return []
    items = []
    for box in boxes:
        center = box.mean(axis=0)
        items.append(
            {
                "box": box,
                "x": float(center[0]),
                "y": float(center[1]),
                "height": float(np.ptp(box[:, 1])),
            }
        )
    typical_height = max(8.0, float(np.median([item["height"] for item in items])))
    rows = []
    for item in sorted(items, key=lambda entry: (entry["y"], entry["x"])):
        if rows:
            row = rows[-1]
            row_y = float(np.mean([entry["y"] for entry in row]))
            # Unclipped DB boxes are often taller than the handwriting row pitch.
            tolerance = max(6.0, 0.25 * typical_height)
            if abs(item["y"] - row_y) <= tolerance:
                row.append(item)
                continue
        rows.append([item])
    rows.sort(key=lambda row: float(np.mean([entry["y"] for entry in row])))
    ordered = []
    for row in rows:
        ordered.extend(entry["box"] for entry in sorted(row, key=lambda entry: entry["x"]))
    return ordered


def perspective_crop(image, box, padding=3):
    box = order_quad(box)
    width = max(
        float(np.linalg.norm(box[1] - box[0])),
        float(np.linalg.norm(box[2] - box[3])),
    )
    height = max(
        float(np.linalg.norm(box[3] - box[0])),
        float(np.linalg.norm(box[2] - box[1])),
    )
    if width < 2 or height < 2:
        return None
    source = expand_rectangle(box, padding).astype(np.float32)
    out_width = max(2, int(math.ceil(width + 2 * padding)))
    out_height = max(2, int(math.ceil(height + 2 * padding)))
    destination = np.array(
        [[0, 0], [out_width - 1, 0], [out_width - 1, out_height - 1], [0, out_height - 1]],
        dtype=np.float32,
    )
    transform = cv2.getPerspectiveTransform(source, destination)
    return cv2.warpPerspective(
        image,
        transform,
        (out_width, out_height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(255, 255, 255),
    )


class PPOCRv5:
    def __init__(self, models_dir, threads):
        models_dir = Path(models_dir)
        self.dictionary = (models_dir / "dict.txt").read_text(encoding="utf-8").splitlines()
        if len(self.dictionary) != 436:
            raise ValueError(f"Expected 436 dictionary entries, found {len(self.dictionary)}")
        self.det = self._session(models_dir / "det.onnx", threads)
        self.rec = self._session(models_dir / "rec.onnx", threads)
        self.det_input = self.det.get_inputs()[0].name
        self.rec_input = self.rec.get_inputs()[0].name
        output_shape = self.rec.get_outputs()[0].shape
        if output_shape[-1] != 438:
            raise ValueError(f"Expected recognizer output dimension 438, found {output_shape[-1]}")

    @staticmethod
    def _session(path, threads):
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        return ort.InferenceSession(
            str(path), sess_options=options, providers=["CPUExecutionProvider"]
        )

    def detect(self, image):
        original_height, original_width = image.shape[:2]
        scale = min(1.0, DET_MAX_SIDE / max(original_height, original_width))
        resized_height = min(
            DET_MAX_SIDE, max(32, int(round(original_height * scale / 32)) * 32)
        )
        resized_width = min(
            DET_MAX_SIDE, max(32, int(round(original_width * scale / 32)) * 32)
        )
        resized = cv2.resize(
            image, (resized_width, resized_height), interpolation=cv2.INTER_LINEAR
        )
        tensor = resized.astype(np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        tensor = ((tensor - mean) / std).transpose(2, 0, 1)[None]
        output = self.det.run(None, {self.det_input: np.ascontiguousarray(tensor)})[0]
        prob = np.squeeze(output).astype(np.float32)
        if prob.ndim != 2:
            raise ValueError(f"Unexpected detector output shape: {output.shape}")
        if prob.shape != (resized_height, resized_width):
            prob = cv2.resize(
                prob,
                (resized_width, resized_height),
                interpolation=cv2.INTER_LINEAR,
            )
        if float(prob.min()) < 0.0 or float(prob.max()) > 1.0:
            prob = 1.0 / (1.0 + np.exp(-np.clip(prob, -50, 50)))
        binary = (prob > DET_THRESHOLD).astype(np.uint8)
        contours, _ = cv2.findContours(binary, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        contours = sorted(contours, key=cv2.contourArea, reverse=True)[:1000]
        boxes = []
        for contour in contours:
            if len(contour) < 4:
                continue
            rect = cv2.minAreaRect(contour)
            if min(rect[1]) < 3:
                continue
            box = order_quad(cv2.boxPoints(rect))
            if mean_box_score(prob, box) <= DET_BOX_THRESHOLD:
                continue
            expanded = unclip_box(box)
            expanded[:, 0] = np.clip(expanded[:, 0], 0, resized_width - 1)
            expanded[:, 1] = np.clip(expanded[:, 1], 0, resized_height - 1)
            expanded[:, 0] *= original_width / resized_width
            expanded[:, 1] *= original_height / resized_height
            boxes.append(expanded.astype(np.float32))
        return sort_reading_order(boxes)

    def recognize(self, image, box):
        crop = perspective_crop(image, box)
        if crop is None:
            return {"text": "", "chars": []}
        crop_height, crop_width = crop.shape[:2]
        width = int(round(REC_HEIGHT * crop_width / crop_height))
        width = min(REC_MAX_WIDTH, max(REC_MIN_WIDTH, width))
        interpolation = cv2.INTER_AREA if width < crop_width else cv2.INTER_LINEAR
        resized = cv2.resize(crop, (width, REC_HEIGHT), interpolation=interpolation)
        tensor = resized.astype(np.float32) / 255.0
        tensor = ((tensor - 0.5) / 0.5).transpose(2, 0, 1)[None]
        output = self.rec.run(None, {self.rec_input: np.ascontiguousarray(tensor)})[0]
        predictions = np.argmax(output[0], axis=-1)
        timestep_count = len(predictions)
        if timestep_count == 0:
            return {"text": "", "chars": []}
        chars = []
        run_start = 0
        for timestep in range(1, timestep_count + 1):
            if timestep < timestep_count and predictions[timestep] == predictions[run_start]:
                continue
            class_idx = int(predictions[run_start])
            if class_idx != 0:
                if class_idx == len(self.dictionary) + 1:
                    char = " "
                elif 1 <= class_idx <= len(self.dictionary):
                    char = self.dictionary[class_idx - 1]
                else:
                    raise ValueError(f"Recognizer class {class_idx} is outside the dictionary")
                chars.append(
                    {
                        "c": char,
                        "t0": run_start / timestep_count,
                        "t1": timestep / timestep_count,
                    }
                )
            run_start = timestep
        return {"text": "".join(char["c"] for char in chars), "chars": chars}

    def ocr_page(self, page):
        with Image.open(page.file) as source:
            image = np.asarray(ImageOps.exif_transpose(source).convert("RGB")).copy()
        height, width = image.shape[:2]
        lines = []
        for box in self.detect(image):
            line = self.recognize(image, box)
            if not line["text"].strip():
                continue
            normalized_box = box / np.array([width, height], dtype=np.float32)
            normalized_box = np.clip(normalized_box, 0.0, 1.0)
            line["box"] = normalized_box.tolist()
            lines.append(line)
        return lines


def valid_cached_page(value):
    if not isinstance(value, dict) or not isinstance(value.get("lines"), list):
        return False
    for line in value["lines"]:
        if not isinstance(line, dict) or not isinstance(line.get("text"), str):
            return False
        if not isinstance(line.get("box"), list) or len(line["box"]) != 4:
            return False
        if not isinstance(line.get("chars"), list):
            return False
    return True


def load_cache(path):
    if not path:
        return {}
    try:
        data = read_json(path)
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as exc:
        log(f"OCR cache not reused ({exc}); pages will be OCR'd again")
        return {}
    pages = data.get("pages", {}) if isinstance(data, dict) else {}
    return pages if isinstance(pages, dict) else {}


def ocr_all_pages(pages, engine, cache_path):
    cached_pages = load_cache(cache_path)
    all_pages = {}
    elapsed_total = 0.0
    cache_dirty = False
    failed_pages = set()
    for index, page in enumerate(pages, 1):
        started = time.perf_counter()
        cached = cached_pages.get(page.key)
        if valid_cached_page(cached):
            lines = cached["lines"]
            all_pages[page.key] = cached
            elapsed = time.perf_counter() - started
            log(
                f"[{index}/{len(pages)}] {page.key}: cache hit, "
                f"{len(lines)} lines, {elapsed:.2f}s"
            )
        else:
            if cached is not None:
                log(f"Ignoring malformed cache entry for {page.key}")
            try:
                lines = engine.ocr_page(page)
            except Exception as exc:
                elapsed = time.perf_counter() - started
                log(f"[{index}/{len(pages)}] {page.key}: OCR failed: {exc}")
                all_pages[page.key] = {"lines": []}
                failed_pages.add(page.key)
                elapsed_total += elapsed
                continue
            all_pages[page.key] = {"lines": lines}
            cache_dirty = True
            elapsed = time.perf_counter() - started
            log(
                f"[{index}/{len(pages)}] {page.key}: {len(lines)} lines, "
                f"{elapsed:.2f}s"
            )
        elapsed_total += elapsed
    if cache_path and cache_dirty:
        write_json(
            cache_path,
            {
                "version": 1,
                "model": "pp-ocrv5-onnx",
                "pages": {
                    key: value
                    for key, value in all_pages.items()
                    if key not in failed_pages
                },
            },
        )
    average = elapsed_total / len(pages) if pages else 0.0
    return all_pages, average


def normalize_text(text):
    normalized = []
    for char in text:
        for lowered in char.lower():
            normalized.append(lowered if lowered.isalnum() else " ")
    return " ".join("".join(normalized).split())


def normalized_line_cells(line, line_idx):
    box = np.asarray(line["box"], dtype=np.float32)
    left_x = float((box[0, 0] + box[3, 0]) / 2)
    right_x = float((box[1, 0] + box[2, 0]) / 2)
    y0 = float(np.min(box[:, 1]))
    y1 = float(np.max(box[:, 1]))
    result = []
    for char in line["chars"]:
        t0 = min(1.0, max(0.0, float(char["t0"])))
        t1 = min(1.0, max(t0, float(char["t1"])))
        x0 = min(1.0, max(0.0, left_x + (right_x - left_x) * t0))
        x1 = min(1.0, max(x0, left_x + (right_x - left_x) * t1))
        cell = CharCell(line_idx, x0, x1, y0, y1)
        for lowered in char["c"].lower():
            result.append((lowered if lowered.isalnum() else " ", cell))
    return result


def make_page_text(page, lines):
    mapped = []
    for line_idx, line in enumerate(lines):
        mapped.extend(normalized_line_cells(line, line_idx))
        if line_idx + 1 < len(lines):
            box = np.asarray(line["box"], dtype=np.float32)
            cell = CharCell(
                line_idx,
                float(np.min(box[:, 0])),
                float(np.max(box[:, 0])),
                float(np.min(box[:, 1])),
                float(np.max(box[:, 1])),
            )
            mapped.append((" ", cell))
    chars = []
    cells = []
    for char, cell in mapped:
        if char == " " and (not chars or chars[-1] == " "):
            continue
        chars.append(char)
        cells.append(cell)
    if chars and chars[-1] == " ":
        chars.pop()
        cells.pop()
    return PageText(page, "".join(chars), cells)


def find_token(text, token):
    start = text.find(token)
    while start >= 0:
        end = start + len(token)
        before_ok = start == 0 or not text[start - 1].isalnum()
        after_ok = end == len(text) or not text[end].isalnum()
        if before_ok and after_ok:
            return start
        start = text.find(token, start + 1)
    return -1


def levenshtein(a, b):
    if a == b:
        return 0
    prefix = 0
    while prefix < min(len(a), len(b)) and a[prefix] == b[prefix]:
        prefix += 1
    a, b = a[prefix:], b[prefix:]
    suffix = 0
    while suffix < min(len(a), len(b)) and a[-1 - suffix] == b[-1 - suffix]:
        suffix += 1
    if suffix:
        a, b = a[:-suffix], b[:-suffix]
    if not a:
        return len(b)
    if not b:
        return len(a)
    if len(b) > len(a):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for row, char_a in enumerate(a, 1):
        current = [row]
        for column, char_b in enumerate(b, 1):
            current.append(
                min(
                    current[-1] + 1,
                    previous[column] + 1,
                    previous[column - 1] + (char_a != char_b),
                )
            )
        previous = current
    return previous[-1]


def token_overlap(query, candidate):
    query_tokens = Counter(query.split())
    candidate_tokens = Counter(candidate.split())
    if not query_tokens and not candidate_tokens:
        return 1.0
    intersection = sum((query_tokens & candidate_tokens).values())
    denominator = sum(query_tokens.values()) + sum(candidate_tokens.values())
    return 2.0 * intersection / denominator if denominator else 0.0


def span_box(page, start, end, query):
    candidate = page.text[start:end]
    matcher = SequenceMatcher(None, query, candidate, autojunk=False)
    aligned_indices = set()
    for block in matcher.get_matching_blocks():
        if block.size >= 3:
            aligned_indices.update(range(start + block.b, start + block.b + block.size))
    if aligned_indices:
        cells = [
            page.cells[idx]
            for idx in sorted(aligned_indices)
            if page.text[idx] != " "
        ]
    else:
        cells = [page.cells[idx] for idx in range(start, end) if page.text[idx] != " "]
    if not cells:
        cells = page.cells[start:end]
    if not cells:
        return None
    x0 = max(0.0, min(cell.x0 for cell in cells) - BOX_PADDING)
    y0 = max(0.0, min(cell.y0 for cell in cells) - BOX_PADDING)
    x1 = min(1.0, max(cell.x1 for cell in cells) + BOX_PADDING)
    y1 = min(1.0, max(cell.y1 for cell in cells) + BOX_PADDING)
    return {
        "x": round(x0, 6),
        "y": round(y0, 6),
        "w": round(max(0.0, x1 - x0), 6),
        "h": round(max(0.0, y1 - y0), 6),
    }


class AnchorMatcher:
    def __init__(self, pages):
        self.pages = pages
        self.index = defaultdict(list)
        for page_idx, page in enumerate(pages):
            for gram in {page.text[idx : idx + 4] for idx in range(max(0, len(page.text) - 3))}:
                self.index[gram].append(page_idx)

    def candidate_pages(self, query):
        if len(query) < TOKEN_QUERY_MAX_CHARS:
            return [idx for idx, page in enumerate(self.pages) if find_token(page.text, query) >= 0]
        exact = [idx for idx, page in enumerate(self.pages) if query in page.text]
        if exact:
            return exact[:MAX_CANDIDATE_PAGES]
        counts = Counter()
        query_grams = {query[idx : idx + 4] for idx in range(max(0, len(query) - 3))}
        for gram in query_grams:
            for page_idx in self.index.get(gram, []):
                counts[page_idx] += 1
        ranked = sorted(counts, key=lambda idx: (-counts[idx], idx))
        return ranked[:MAX_CANDIDATE_PAGES]

    @staticmethod
    def seed_windows(query, text):
        query_length = len(query)
        bin_size = max(4, min(40, query_length // 8))
        votes = defaultdict(list)
        total_hits = 0
        for query_pos in range(max(0, query_length - 3)):
            gram = query[query_pos : query_pos + 4]
            page_pos = text.find(gram)
            hits = 0
            while page_pos >= 0 and hits < 16 and total_hits < 1600:
                estimated_start = page_pos - query_pos
                votes[estimated_start // bin_size].append(estimated_start)
                total_hits += 1
                hits += 1
                page_pos = text.find(gram, page_pos + 1)
        ranked = sorted(votes, key=lambda key: (-len(votes[key]), key))
        windows = []
        margin = max(12, int(query_length * 0.35))
        for key in ranked[:MAX_WINDOWS_PER_PAGE]:
            estimates = sorted(votes[key])
            estimated_start = estimates[len(estimates) // 2]
            start = max(0, estimated_start - margin)
            end = min(len(text), estimated_start + query_length + margin)
            if end > start and not any(abs(start - old[0]) < bin_size for old in windows):
                windows.append((start, end, estimated_start))
        return windows

    @staticmethod
    def trim_span(text, start, end):
        start = max(0, start)
        end = min(len(text), end)
        while start < end and text[start] == " ":
            start += 1
        while end > start and text[end - 1] == " ":
            end -= 1
        return start, end

    def best_on_page(self, query, page):
        exact_pos = find_token(page.text, query) if len(query) < TOKEN_QUERY_MAX_CHARS else page.text.find(query)
        if exact_pos >= 0:
            return exact_pos, exact_pos + len(query), 1.0
        proposals = {}
        query_length = len(query)
        min_length = max(1, int(math.ceil(query_length * 0.55)))
        max_length = max(min_length, int(math.floor(query_length * 1.6)))
        for window_start, window_end, estimated_start in self.seed_windows(query, page.text):
            window = page.text[window_start:window_end]
            matcher = SequenceMatcher(None, query, window, autojunk=False)
            blocks = [block for block in matcher.get_matching_blocks() if block.size]
            if not blocks:
                continue
            significant = [block for block in blocks if block.size >= 3] or blocks
            first, last = significant[0], significant[-1]
            spans = [
                (
                    window_start + first.b,
                    window_start + last.b + last.size,
                ),
                (estimated_start, estimated_start + query_length),
            ]
            longest = max(blocks, key=lambda block: block.size)
            if longest.size >= 4:
                aligned_start = window_start + longest.b - longest.a
                spans.append((aligned_start, aligned_start + query_length))
            for raw_start, raw_end in spans:
                start, end = self.trim_span(page.text, raw_start, raw_end)
                length = end - start
                if length < min_length or length > max_length:
                    continue
                matched = 0
                for block in blocks:
                    block_start = window_start + block.b
                    block_end = block_start + block.size
                    matched += max(0, min(end, block_end) - max(start, block_start))
                quick_score = 2.0 * matched / (query_length + length)
                key = (start, end)
                proposals[key] = max(proposals.get(key, 0.0), quick_score)
        best = None
        ranked = sorted(proposals, key=lambda span: (-proposals[span], span))[:4]
        for start, end in ranked:
            candidate = page.text[start:end]
            edit_distance = levenshtein(query, candidate)
            edit_similarity = 1.0 - edit_distance / max(len(query), len(candidate))
            overlap = token_overlap(query, candidate)
            score = 0.75 * edit_similarity + 0.25 * overlap
            if best is None or score > best[2]:
                best = (start, end, score)
        return best

    def match(self, quote, min_score=0.0):
        query = normalize_text(str(quote["text"]))
        if len(query.split()) < MIN_QUOTE_WORDS or len(query) < MIN_QUOTE_CHARS:
            return None
        required_score = max(min_score, SHORT_QUOTE_MIN_SCORE) if len(query) < SHORT_QUOTE_CHARS else min_score
        best = None
        for page_idx in self.candidate_pages(query):
            page = self.pages[page_idx]
            result = self.best_on_page(query, page)
            if result is None:
                continue
            start, end, score = result
            if best is None or score > best[0]:
                best = (score, page, start, end)
        if best is None or best[0] < required_score:
            return None
        score, page, start, end = best
        box = span_box(page, start, end, query)
        if box is None:
            return None
        return {
            "quoteId": str(quote["quoteId"]),
            "bookId": quote["bookId"],
            "notebookId": page.spec.notebook_id,
            "pageId": page.spec.page_id,
            "box": box,
            "score": round(score, 6),
        }


def main():
    args = parse_args()
    pages = load_pages(args.pages_manifest)
    quotes = load_quotes(args.quotes)
    engine = PPOCRv5(args.models_dir, args.threads)
    ocr_pages, average_seconds = ocr_all_pages(pages, engine, args.ocr_cache)
    page_texts = [
        make_page_text(page, ocr_pages[page.key]["lines"])
        for page in pages
    ]
    matcher = AnchorMatcher(page_texts)
    anchors = {}
    for quote in quotes:
        match = matcher.match(quote, args.min_score)
        if match is not None:
            anchors[str(quote["quoteId"])] = match
    result = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "model": "pp-ocrv5-onnx",
        "stats": {
            "pages": len(pages),
            "quotes": len(quotes),
            "matched": len(anchors),
            "avgSecPerPage": round(average_seconds, 3),
        },
        "anchors": anchors,
    }
    write_json(args.out, result)
    if args.web_out:
        web_anchors = {
            quote_id: {
                "notebookId": anchor["notebookId"],
                "pageId": anchor["pageId"],
                "box": {
                    key: round(float(anchor["box"][key]), 4)
                    for key in ("x", "y", "w", "h")
                },
                "score": round(float(anchor["score"]), 3),
            }
            for quote_id, anchor in anchors.items()
        }
        write_compact_json(args.web_out, {"version": 1, "anchors": web_anchors})
    log(f"Matched {len(anchors)}/{len(quotes)} quotes across {len(pages)} pages")


if __name__ == "__main__":
    main()
