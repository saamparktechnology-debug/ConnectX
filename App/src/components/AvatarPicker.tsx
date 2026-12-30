import { get } from "@/api/client";
import { useTheme } from "@/theme";
import { Text } from "@/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

type ServerPresetAvatar = {
  id: string;
  filename: string;
  label: string;
  url: string;
};

type Props = {
  nickname: string;
  gender?: "male" | "female";
  value: string | null;
  onChange: (uri: string) => void;
  onUploadComplete?: (url: string) => void;
};

export function AvatarPicker({
  nickname,
  gender,
  value,
  onChange,
  onUploadComplete,
}: Props) {
  const { colors, spacing } = useTheme();

  const { data, isLoading } = useQuery({
    queryKey: ["users", "preset-avatars", gender ?? "all"],
    queryFn: () =>
      get<{ avatars: ServerPresetAvatar[] }>(
        gender
          ? `/users/preset-avatars?gender=${encodeURIComponent(gender)}`
          : "/users/preset-avatars",
      ),
    staleTime: 60_000,
  });

  const avatars = data?.avatars ?? [];

  // Default to the first preset avatar if none is selected yet
  useEffect(() => {
    if (!value && avatars.length > 0) {
      onChange(avatars[0].url);
      onUploadComplete?.(avatars[0].url);
    }
  }, [value, avatars, onChange, onUploadComplete]);

  const handleSelect = (item: ServerPresetAvatar) => {
    onChange(item.url);
    onUploadComplete?.(item.url);
  };

  const initial = nickname.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <View>
      {/* Selected Avatar Preview */}
      <View style={{ alignItems: "center", marginBottom: spacing.lg }}>
        <View
          style={[
            styles.preview,
            {
              borderColor: colors.primary,
              backgroundColor: colors.surfaceRaised,
            },
          ]}
        >
          {value ? (
            <Image source={{ uri: value }} style={styles.previewImage} />
          ) : (
            <Text
              style={{
                fontSize: 44,
                fontWeight: "700",
                color: colors.primary,
              }}
            >
              {initial}
            </Text>
          )}
        </View>
      </View>

      <Text
        variant="caption"
        color="textSecondary"
        style={{ marginBottom: spacing.md }}
      >
        Choose an avatar
      </Text>

      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: spacing.lg }}
        />
      ) : avatars.length === 0 ? (
        <Text variant="caption" color="textMuted">
          No preset avatars available.
        </Text>
      ) : (
        <View style={styles.grid}>
          {avatars.map((item) => {
            const selected = value === item.url;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleSelect(item)}
                style={[
                  styles.iconTile,
                  {
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: selected ? 3 : 1,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <Image
                  source={{ uri: item.url }}
                  style={{ width: "100%", height: "100%" }}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "center",
  },
  iconTile: {
    width: 68,
    height: 68,
    borderRadius: 34,
    overflow: "hidden",
  },
});
