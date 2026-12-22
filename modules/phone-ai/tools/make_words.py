"""Makes the files the app needs from the SigLIP model, so ready made groups never load the text model on the phone.

Run after get-models.sh, from the repo root:
  pip install onnxruntime transformers sentencepiece protobuf numpy
  python modules/phone-ai/tools/make_words.py <folder with spiece.model and tokenizer files>

Writes src/phoneAi/pieces.json, tokenizer.fixture.json and wordVectors.json.
"""
import base64
import json
import sys

import numpy as np
import onnxruntime
import sentencepiece
from transformers import AutoTokenizer

APP = "src/phoneAi/"
MODEL = "modules/phone-ai/android/src/main/assets/phone-ai/text.onnx"
folder = sys.argv[1]


def read(name):
    return json.load(open(APP + name, encoding="utf8"))


def write(name, value):
    json.dump(value, open(APP + name, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))


tokenizer = AutoTokenizer.from_pretrained(folder)


def ids(text):
    return tokenizer(text, padding="max_length", max_length=64, truncation=True)["input_ids"]


# The word list, one string per line of [piece, score], in id order.
sp = sentencepiece.SentencePieceProcessor(model_file=folder + "/spiece.model")
write("pieces.json", {
    "pieces": [sp.id_to_piece(i) for i in range(sp.get_piece_size())],
    "scores": [round(sp.get_score(i), 4) for i in range(sp.get_piece_size())],
})

samples = [
    "food", "Beach", "this is a photo of food.", "a photo of temples", "nasi goreng", "pemandangan alam", "hotel room",
    "what's this?", "café in Zürich", "2023 trip", "  two   spaces ", "e-mail", "Kuala Lumpur", "寺", "a 🐶 dog", "", "ice-cream & cake!",
    "this is a photo of someone wearing a red scarf in the snow.", "xqzjv", "under_score", "Ümlaut",
]
write("tokenizer.fixture.json", [[t, [int(i) for i in ids(t)]] for t in samples])

described = read("descriptions.json")
phrases = {w.lower() for w in read("everydayWords.json")}
phrases |= {w.lower() for w in read("indonesian.json").values()}
phrases |= {w.lower() for w in "drinks people food beach mountains night".split()}
for entry in described:
    phrases |= {p.lower() for p in entry["phrases"] + entry.get("rivals", [])}

session = onnxruntime.InferenceSession(MODEL)


def vector(text):
    v = session.run(["pooler_output"], {"input_ids": np.array([ids(text)], dtype=np.int64)})[0][0]
    return v / np.linalg.norm(v)


def packed(v):
    """Whole numbers of 2 bytes: the biggest value becomes 32767. Length does not matter, the app sets it to 1."""
    return base64.b64encode((v / np.abs(v).max() * 32767).round().astype("<i2").tobytes()).decode()


write("wordVectors.json", {p: packed(vector(p) + vector(f"this is a photo of {p}.")) for p in sorted(phrases)})
print(len(phrases), "phrases")
