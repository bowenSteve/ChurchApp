from app.slide_resolver import paginate_text, plain_length

READING = (
    "A reading from the holy Gospel according to John. In the beginning was the Word, "
    "and the Word was with God, and the Word was God. He was in the beginning with God. "
    "All things came to be through him, and without him nothing came to be. What came to be "
    "through him was life, and this life was the light of the human race; the light shines in "
    "the darkness, and the darkness has not overcome it. A man named John was sent from God. "
    "He came for testimony, to testify to the light, so that all might believe through him. "
    "He was not the light, but came to testify to the light. The true light, which enlightens "
    "everyone, was coming into the world. He was in the world, and the world came to be through "
    "him, but the world did not know him. He came to what was his own, but his own people did "
    "not accept him. But to those who did accept him he gave power to become children of God."
)


def test_short_text_is_untouched():
    assert paginate_text("Alleluia!", 420) == ["Alleluia!"]


def test_disabled_when_zero():
    assert paginate_text(READING, 0) == [READING]


def test_slightly_over_limit_does_not_split():
    text = "word " * 95  # ~475 chars, inside the 1.2x tolerance of 420
    assert len(paginate_text(text, 420)) == 1


def test_long_reading_splits_into_balanced_pages():
    pages = paginate_text(READING, 300)
    assert len(pages) >= 3
    lengths = [plain_length(p) for p in pages]
    # Balanced: no page is a tiny orphan relative to the others.
    assert min(lengths) > 0.5 * max(lengths)
    # Splits at sentence ends.
    for page in pages[:-1]:
        assert page.rstrip()[-1] in ".!?;:"
    # Nothing lost.
    assert " ".join(pages).split() == READING.split()


def test_giant_sentence_falls_back_to_clauses_or_words():
    text = ", ".join(["and the people sang"] * 60)
    pages = paginate_text(text, 200)
    assert len(pages) > 1
    assert " ".join(pages).split() == text.split()
    assert all(plain_length(p) <= 200 * 1.3 for p in pages)


def test_bold_span_across_break_is_rebalanced():
    text = "**" + READING + "**"
    pages = paginate_text(text, 300)
    for page in pages:
        assert page.count("**") % 2 == 0


def test_line_breaks_are_preserved_within_pages():
    lyric = "\n".join(["Holy, holy, holy Lord God of hosts"] * 4)
    pages = paginate_text(lyric, 420)
    assert pages == [lyric]
