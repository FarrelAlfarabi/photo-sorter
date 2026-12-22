#!/bin/sh
# Downloads the two SigLIP files (211 MB). They are too big for git. Run once before building the app.
set -e
cd "$(dirname "$0")/../android/src/main/assets/phone-ai"
FROM="https://huggingface.co/Xenova/siglip-base-patch16-224/resolve/4649052661e53c7000355844105f8a1792088239/onnx"

get() { # file, name at the source, fingerprint
  if [ -f "$1" ] && echo "$3  $1" | sha256sum -c --status; then return; fi
  curl -fL --retry 3 -o "$1.part" "$FROM/$2"
  echo "$3  $1.part" | sha256sum -c --status || { rm -f "$1.part"; echo "$1 is not the file we tested" >&2; exit 1; }
  mv "$1.part" "$1"
}
get image.onnx vision_model_quantized.onnx ef14a954f3d57e1806666432bd9785004c1dc27100aa260eee0cb0f10a5de058
get text.onnx text_model_quantized.onnx ad0329b1f35acc66d8953ff2559ce358da8eb0a7011794cf951523d63a4dbce2
echo "Models ready"
