import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { DARKTHEME, LIGHTTHEME } from "../../../../constants/Colors";
import { fetchWithTimeout, safeBack, saveImageToLibrary } from "../../../../constants/func";
import { usePressGuard } from "../../../../hooks/usePressGuard";

const backendURI = Constants.expoConfig?.extra?.backendURI;

export default function ImageFullscreenScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const guardPress = usePressGuard();
  const params = useLocalSearchParams();
  const imageUri =
    typeof params.imageUri === "string" ? params.imageUri : params.imageUri?.[0] || "";
  const postIDValue =
    typeof params.postID === "string" ? params.postID : params.postID?.[0] || "";
  const postID = Number(postIDValue);
  const normalizedPostID = Number.isNaN(postID) ? postIDValue : postID;

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isSavingRef = useRef(false);
  const isDeletingRef = useRef(false);

  const isDark = useColorScheme() === "dark";
  const THEME = isDark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME, isDark);

  const handleSave = async () => {
    if (isSavingRef.current || isDeletingRef.current || !imageUri) return;
    isSavingRef.current = true;
    setSaving(true);

    try {
      const result = await saveImageToLibrary(imageUri);
      if (result.ok) {
        Alert.alert("Saved", "Image saved to your camera roll.");
      } else if (result.reason === "permission") {
        Alert.alert("Permission needed", "Please allow access to save images.");
      }
    } catch {
      Alert.alert("Error", "Could not save the image.");
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isDeletingRef.current || isSavingRef.current) return;

    if (!normalizedPostID) {
      Alert.alert("Error", "Could not find this post to delete.");
      return;
    }

    isDeletingRef.current = true;
    setDeleting(true);

    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) {
        throw new Error("Missing auth token");
      }

      const raw = await fetchWithTimeout(`${backendURI}/Post/deletePost`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: jwt,
        },
        body: JSON.stringify({ postID: normalizedPostID }),
      });

      if (!raw.ok) {
        throw new Error(`Delete failed (${raw.status})`);
      }

      const routes = navigation.getState()?.routes;
      if (routes && routes.length >= 3) {
        router.dismiss(2);
      } else {
        safeBack(router, "/(tabs)/(pantry)");
      }
    } catch (error) {
      console.error(error);
      isDeletingRef.current = false;
      setDeleting(false);
      Alert.alert("Error", "Could not delete this post.");
    }
  };

  return (
    <View style={styles.container}>
      <Image
        source={{ uri: imageUri }}
        style={styles.image}
        contentFit="cover"
        transition={200}
      />

      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.75)"]}
        style={styles.overlay}
      />

      <TouchableOpacity
        style={styles.closeButton}
        onPress={guardPress(() => safeBack(router, "/(tabs)/(pantry)"))}
        activeOpacity={0.8}
        disabled={deleting}
      >
        <Text style={styles.closeText}>←</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.deleteButton, deleting && { opacity: 0.7 }]}
        onPress={handleDelete}
        activeOpacity={0.8}
        disabled={deleting}
      >
        {deleting ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Text style={styles.deleteText}>Delete</Text>
        )}
      </TouchableOpacity>

      {imageUri ? (
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionButton, saving && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving || deleting}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.actionText}>Save to camera roll</Text>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(THEME, isDark) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "#000",
    },
    image: {
      flex: 1,
      width: "100%",
      height: "100%",
    },
    overlay: {
      ...StyleSheet.absoluteFill,
    },
    closeButton: {
      position: "absolute",
      top: Platform.OS === "android" ? 28 : 40,
      left: 18,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      alignItems: "center",
    },
    closeText: {
      color: "#fff",
      fontSize: 22,
      fontWeight: "700",
    },
    deleteButton: {
      position: "absolute",
      top: Platform.OS === "android" ? 28 : 40,
      right: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: "rgba(220, 38, 38, 0.9)",
      justifyContent: "center",
      alignItems: "center",
    },
    deleteText: {
      color: "#fff",
      fontSize: 14,
      fontWeight: "700",
      letterSpacing: 0.3,
    },
    actions: {
      position: "absolute",
      bottom: 28,
      left: 18,
      right: 18,
      gap: 12,
    },
    actionButton: {
      backgroundColor: "rgba(255,255,255,0.16)",
      borderColor: "rgba(255,255,255,0.24)",
      borderWidth: 1,
      borderRadius: 16,
      paddingVertical: 14,
      alignItems: "center",
    },
    actionText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "700",
      letterSpacing: 0.5,
    },
  });
}