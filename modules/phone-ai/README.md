# phone-ai

Small Android module that runs a picture model on the phone. No network use.

- Model: TinyCLIP ViT-8M-16 Text-3M YFCC15M (`wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M` on Hugging Face, from Microsoft's TinyCLIP work). Licence on the model page: MIT.
- `assets/phone-ai/image.onnx` (9 MB) and `text.onnx` (15 MB) are that model exported to ONNX with 8 bit weights.
- Runner: `onnxruntime-android` (MIT).
