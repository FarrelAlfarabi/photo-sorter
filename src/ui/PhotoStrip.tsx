import { Image, View } from "react-native";

/** A wrap of small thumbnails. Shows at most `max`, so long trips stay fast. */
export function PhotoStrip({ ids, uris, max = 12, size = 72 }: { ids: string[]; uris: Record<string, string>; max?: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      {ids.slice(0, max).map((id) =>
        uris[id] ? (
          <Image key={id} source={{ uri: uris[id] }} style={{ width: size, height: size, borderRadius: 6, backgroundColor: "#dde4e7" }} />
        ) : null,
      )}
    </View>
  );
}
