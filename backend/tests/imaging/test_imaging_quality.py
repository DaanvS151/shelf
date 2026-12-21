import cv2
import numpy as np
import pytest

from shelf.imaging.quality import (
    IssueKind,
    QualityReport,
    Verdict,
    assess_quality,
    estimate_tilt,
    find_glare_regions,
    measure_sharpness,
)

SAMPLE_NAMES = [
    "a-angels-game.jpg",
    "a-collins-dover.jpg",
    "a-cookbooks.jpg",
    "a-die-uile.jpg",
    "a-graham-greene.jpg",
    "a-lovely-bones.jpg",
    "a-overview.jpg",
    "a-sherlock-box.jpg",
    "b-monte-cristo.jpg",
    "b-overview.jpg",
]
# Samples with long, clear shelf edges or stacked-book edges (tilt is measurable).
LINED_SAMPLES = ["a-graham-greene.jpg", "a-collins-dover.jpg", "b-monte-cristo.jpg"]


def kinds(report: QualityReport) -> set[IssueKind]:
    return {i.kind for i in report.issues}


def rotate_without_borders(img: np.ndarray, degrees: float) -> np.ndarray:
    """Rotate about the centre (positive = counter-clockwise) and crop away the corners."""
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), degrees, 1.0)
    rotated = cv2.warpAffine(img, m, (w, h))
    valid = cv2.warpAffine(np.full((h, w), 255, np.uint8), m, (w, h), flags=cv2.INTER_NEAREST)
    for frac in np.arange(1.0, 0.1, -0.02):
        ch, cw = int(h * frac / 2), int(w * frac / 2)
        window = (slice(h // 2 - ch, h // 2 + ch), slice(w // 2 - cw, w // 2 + cw))
        if valid[window].min() == 255:
            return rotated[window]
    raise AssertionError("no valid crop")


@pytest.mark.parametrize("name", SAMPLE_NAMES)
def test_real_samples_are_usable_but_low_resolution(load_sample, name):
    report = assess_quality(load_sample(name))
    assert report.verdict is Verdict.WARN, report.reasons
    assert IssueKind.LOW_RESOLUTION in kinds(report)
    assert 3.6 < report.megapixels < 3.8
    # They are sharp, well exposed and held level.
    found = kinds(report)
    assert not found & {IssueKind.BLUR, IssueKind.UNDEREXPOSED, IssueKind.OVEREXPOSED}
    assert IssueKind.TILT not in found
    assert any("full-resolution original" in r for r in report.reasons)


def test_good_full_resolution_photo_is_ok(load_sample):
    img = load_sample("a-collins-dover.jpg")
    big = cv2.resize(img, (4000, 2252), interpolation=cv2.INTER_CUBIC)
    report = assess_quality(big)
    assert report.megapixels > 8
    assert report.verdict is Verdict.OK, report.reasons
    assert report.reasons == []


@pytest.mark.parametrize("name", ["a-graham-greene.jpg", "a-cookbooks.jpg", "a-die-uile.jpg"])
def test_blurred_photo_must_be_retaken(load_sample, name):
    img = cv2.GaussianBlur(load_sample(name), (0, 0), 4)
    report = assess_quality(img)
    assert report.verdict is Verdict.RETAKE
    blur = [i for i in report.issues if i.kind is IssueKind.BLUR]
    assert blur and blur[0].severity is Verdict.RETAKE
    assert report.reasons[0] == "Too blurry: hold still or tap to focus"


def test_sharpness_drops_monotonically_with_blur(load_sample):
    img = load_sample("a-lovely-bones.jpg")
    scores = [measure_sharpness(cv2.GaussianBlur(img, (0, 0), s)) for s in (0.5, 1.5, 3)]
    assert measure_sharpness(img) > scores[0] > scores[1] > scores[2]


def test_sharpness_is_roughly_resolution_independent(load_sample):
    img = load_sample("a-graham-greene.jpg")
    double = cv2.resize(img, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    ratio = measure_sharpness(double) / measure_sharpness(img)
    assert 0.5 < ratio < 2.0


def test_overexposed_photo(load_sample):
    img = cv2.convertScaleAbs(load_sample("b-monte-cristo.jpg"), alpha=2.5, beta=30)
    report = assess_quality(img)
    assert report.clipped_highlights > 0.1
    assert IssueKind.OVEREXPOSED in kinds(report)
    assert report.verdict in (Verdict.WARN, Verdict.RETAKE)
    assert IssueKind.GLARE not in kinds(report)  # covered by the exposure advice


def test_mildly_bright_photo_warns(load_sample):
    img = cv2.convertScaleAbs(load_sample("a-overview.jpg"), alpha=1.3, beta=10)
    report = assess_quality(img)
    over = [i for i in report.issues if i.kind is IssueKind.OVEREXPOSED]
    assert over and over[0].severity is Verdict.WARN


def test_dark_photo(load_sample):
    img = cv2.convertScaleAbs(load_sample("a-collins-dover.jpg"), alpha=0.15)
    report = assess_quality(img)
    assert report.mean_luminance < 0.06
    assert IssueKind.UNDEREXPOSED in kinds(report)
    assert report.verdict is Verdict.RETAKE


@pytest.mark.parametrize("name", LINED_SAMPLES)
@pytest.mark.parametrize("degrees", [8.0, -7.0])
def test_tilted_photo_warns(load_sample, name, degrees):
    img = rotate_without_borders(load_sample(name), degrees)
    report = assess_quality(img)
    assert report.tilt_degrees == pytest.approx(degrees, abs=1.5)
    tilt = [i for i in report.issues if i.kind is IssueKind.TILT]
    assert tilt and tilt[0].severity is Verdict.WARN
    assert f"tilted {abs(round(report.tilt_degrees))}°" in tilt[0].message


@pytest.mark.parametrize("name", LINED_SAMPLES)
def test_level_photo_has_small_tilt(load_sample, name):
    tilt = estimate_tilt(load_sample(name))
    assert tilt is not None and abs(tilt) < 2.0


def test_tilt_unknown_without_lines():
    rng = np.random.default_rng(3)
    noise = cv2.GaussianBlur(rng.integers(0, 255, (720, 1280), dtype=np.uint8), (0, 0), 3)
    assert estimate_tilt(noise) is None


def test_glare_clusters_are_found_and_mapped_to_image_coordinates(load_sample):
    img = load_sample("a-cookbooks.jpg")
    assert assess_quality(img).glare_regions == []
    # Paint three clusters of small specular highlights on dark surfaces.
    centres = [(1100, 160), (1450, 920), (2040, 820)]
    for cx, cy in centres:
        for k in range(4):
            cv2.ellipse(img, (cx, cy + 14 * k), (14, 5), 0, 0, 360, (255, 255, 255), -1)
    report = assess_quality(img)
    assert len(report.glare_regions) == 3
    for cx, cy in centres:
        assert any(b.x0 <= cx <= b.x1 and b.y0 <= cy <= b.y1 for b in report.glare_regions)
    for box in report.glare_regions:
        assert box.width < 100 and box.height < 120  # tight around the cluster
    glare = [i for i in report.issues if i.kind is IssueKind.GLARE]
    assert glare and glare[0].message.startswith("Glare in 3 spots")
    assert find_glare_regions(img) == report.glare_regions


def test_large_bright_areas_are_not_glare():
    # A lamp-sized white disc and a white paper strip on a dark textured background.
    rng = np.random.default_rng(5)
    img = rng.integers(20, 60, (1440, 2560, 3), dtype=np.uint8)
    cv2.circle(img, (500, 500), 220, (255, 255, 255), -1)
    cv2.rectangle(img, (1500, 200), (1650, 1300), (235, 240, 240), -1)
    report = assess_quality(img)
    assert report.glare_regions == []
    assert report.clipped_highlights > 0.03  # the lamp shows up as clipped highlights


def test_resolution_too_low_is_retake(load_sample):
    img = cv2.resize(load_sample("a-graham-greene.jpg"), (960, 540), interpolation=cv2.INTER_AREA)
    report = assess_quality(img)
    low = [i for i in report.issues if i.kind is IssueKind.LOW_RESOLUTION]
    assert low and low[0].severity is Verdict.RETAKE


def test_report_serialises_with_verdict_and_reasons(load_sample):
    report = assess_quality(load_sample("a-sherlock-box.jpg"))
    data = report.model_dump(mode="json")
    assert data["verdict"] == "warn"
    assert data["reasons"] == report.reasons
    assert data["width"] == 2576 and data["height"] == 1450
    for box in data["glare_regions"]:
        assert 0 <= box["x0"] < box["x1"] <= 2576
        assert 0 <= box["y0"] < box["y1"] <= 1450
    assert QualityReport.model_validate(data).verdict is Verdict.WARN


def test_reasons_list_worst_first(load_sample):
    img = cv2.GaussianBlur(load_sample("a-angels-game.jpg"), (0, 0), 5)
    report = assess_quality(img)
    severities = [
        i.severity for i in sorted(report.issues, key=lambda i: report.reasons.index(i.message))
    ]
    assert severities[0] is Verdict.RETAKE
    assert severities[-1] is Verdict.WARN
