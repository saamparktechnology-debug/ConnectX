import { authApi } from "@/api/auth";
import { userMessage } from "@/api/errors";
import { useAuthStore } from "@/auth/authStore";
import { StoredUser } from "@/auth/secureStore";
import { AvatarPicker } from "@/components/AvatarPicker";
import { showToast } from "@/lib/toast";
import { useTheme } from "@/theme";
import { Button, Screen, Text } from "@/ui";
import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

export default function AvatarScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{
    phone: string;
    deviceId: string;
    onboardingToken: string;
    gender: "male" | "female";
    nickname: string;
    birthYear: string;
  }>();

  const isFemale = params.gender === "female";
  const setSession = useAuthStore((s) => s.setSession);

  const [avatar, setAvatar] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () =>
      authApi.completeSignup({
        onboardingToken: params.onboardingToken,
        gender: params.gender,
        nickname: params.nickname,
        birthYear:
          isFemale && params.birthYear ? parseInt(params.birthYear, 10) : null,
        avatarUrl: avatar,
      }),
    onSuccess: async (data) => {
      const stored: StoredUser = {
        id: data.user.id,
        uuid: data.user.uuid,
        publicId: data.user.publicId,
        phone: data.user.phone,
        gender: data.user.gender ?? params.gender,
        nickname: data.user.nickname ?? params.nickname,
        avatarUrl: data.user.avatarUrl ?? avatar,
        verificationStatus: data.user.verificationStatus ?? "unverified",
        walletBalance: data.user.walletBalance ?? "0.00",
        isOnline: data.user.isOnline ?? false,
        onboardingCompleted:
          data.user.gender === "male" || !isFemale
            ? true
            : Boolean(data.user.onboardingCompleted),
        primaryLanguage: data.user.primaryLanguage ?? null,
        termsAcceptedAt: data.user.termsAcceptedAt ?? null,
        channelsAcknowledgedAt: data.user.channelsAcknowledgedAt ?? null,
      };

      await setSession({
        user: stored,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });

      if (isFemale) {
        router.replace("/(onboarding)/language" as never);
      } else {
        router.replace("/(tabs)/home");
      }
    },
    onError: (err) => showToast(userMessage(err), "error"),
  });

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingVertical: spacing.xl }}>
        <View style={{ marginBottom: spacing["2xl"] }}>
          <Text variant="display">Pick an avatar</Text>
          <Text
            variant="body"
            color="textSecondary"
            style={{ marginTop: spacing.sm }}
          >
            Choose an avatar icon. You can change this later.
          </Text>
        </View>

        <View style={{ marginBottom: spacing.xl }}>
          <AvatarPicker
            nickname={params.nickname ?? ""}
            gender={params.gender}
            value={avatar}
            onChange={setAvatar}
          />
        </View>

        <Button
          label={submit.isPending ? "Creating account…" : "Continue"}
          variant="rose"
          loading={submit.isPending}
          disabled={!avatar}
          onPress={() => submit.mutate()}
        />
      </ScrollView>
    </Screen>
  );
}
