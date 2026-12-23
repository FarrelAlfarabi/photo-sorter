# phone-ai

Small Android module that runs a picture model on the phone. No network use.

- Model: SigLIP base patch16 224 by Google (`google/siglip-base-patch16-224` on Hugging Face), exported to ONNX with 8 bit weights by `Xenova/siglip-base-patch16-224`. Licence: Apache 2.0.
- `assets/phone-ai/image.onnx` (99 MB) and `text.onnx` (111 MB) are not in git. `tools/get-models.sh` downloads one fixed version and checks its fingerprint.
- `tools/make_words.py` works out the ready made groups up front, so the phone only loads `text.onnx` for words the user types.
- The models must stay unpacked in the app file (`plugins/keepModelsUnpacked.js`). They are read straight from it, since 100 MB in one piece does not fit in an app's normal memory.
- `PhotoReader.kt` opens photos in the sizes the app needs, `OpenAhead.kt` starts that early. Test: `cd android && ./gradlew :phone-ai:testDebugUnitTest`.
- `ZoomView.kt` is one photo to zoom, with `subsampling-scale-image-view` by Dave Morrissey (Apache 2.0).
- `WorkService.kt` shows the progress notification.
- `assets/phone-ai/people.onnx` (4 MB) is YOLOX-Nano, exported by its makers (Megvii, release 0.1.1rc0). Licence: Apache 2.0. It finds people; the app ignores the other things it can find.
- Runner: `onnxruntime-android` (MIT).
- `assets/fonts/icons.ttf` (4 KB) holds 24 pictures from Material Design Icons by Pictogrammers (Apache 2.0). To add one: `pyftsubset MaterialCommunityIcons.ttf --unicodes=...` with every code in `src/ui/Icon.tsx` plus the new one.
