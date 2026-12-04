import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from "expo-constants";
import { Image, ImageBackground } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme
} from 'react-native';
import { DARKTHEME, LIGHTTHEME } from "../../../../constants/Colors";
import { fetchWithTimeout, safeBack } from "../../../../constants/func";
import { usePressGuard } from "../../../../hooks/usePressGuard";

const backendURI = Constants.expoConfig?.extra?.backendURI;
const { width } = Dimensions.get('window');

export default function ChangeSpotlightScreen() {
  const router = useRouter();
  const guardPress = usePressGuard();
  const isdark = useColorScheme() === "dark";
  const THEME = isdark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME, isdark);

  const [selected, setSelected] = useState(0);
  const [todaysImages, setTodaysImages] = useState([]);
  const [original, setOriginal] = useState(null);
  const [updating, setUpdating] = useState(false);
  const isUpdatingRef = useRef(false);

  const handleUpdate = async () => {
    if (isUpdatingRef.current) return;

    const chosenPost = todaysImages[selected];
    if (!chosenPost || chosenPost.userpostid === original) {
      safeBack(router, "/(tabs)/(home)");
      return;
    }

    isUpdatingRef.current = true;
    setUpdating(true);
    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) {
        throw new Error("Missing auth token");
      }

      const raw = await fetchWithTimeout(`${backendURI}/Post/changeSpotlight`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': jwt
        },
        body: JSON.stringify({
          postID: chosenPost.userpostid
        })
      });

      if (!raw.ok) {
        throw new Error("Failed to update spotlight");
      }

      safeBack(router, "/(tabs)/(home)");
    } catch (error) {
      console.error(error);
      isUpdatingRef.current = false;
      setUpdating(false);
      Alert.alert("Update Failed", "Could not update your spotlight. Please try again.");
    }
  };

  const refresh = useCallback(async () => {
    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) return;

      const raw = await fetchWithTimeout(`${backendURI}/Post/getChoosePosts`, {
        method: "GET",
        headers: { Authorization: jwt }
      });

      if (!raw.ok) return;

      const response = await raw.json();
      const posts = Array.isArray(response?.allPosts) ? response.allPosts : [];
      setTodaysImages(posts);

      if (
        typeof response?.specialPost === "number" &&
        response.specialPost >= 0 &&
        response.specialPost < posts.length
      ) {
        setSelected(response.specialPost);
        setOriginal(posts[response.specialPost].userpostid);
      } else {
        setSelected(0);
        setOriginal(posts[0]?.userpostid ?? null);
      }
    } catch (error) {
      console.log(error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const renderShot = ({ item, index }) => (
    <TouchableOpacity
      style={[
        styles.shotContainer,
        index === selected && styles.selectedShot
      ]}
      onPress={() => setSelected(index)}
      disabled={updating}
    >
      <Image
        source={{ uri: item.imgurl }}
        style={styles.shotImage}
        cachePolicy="memory-disk"
      />
    </TouchableOpacity>
  );

  const selectedPost = todaysImages[selected];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={guardPress(() => safeBack(router, "/(tabs)/(home)"))}
          disabled={updating}
        >
          <Ionicons name="arrow-back" size={24} color={THEME.text} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Change Spotlight</Text>

        <TouchableOpacity onPress={handleUpdate} disabled={updating}>
          {updating ? (
            <ActivityIndicator size="small" color={THEME.accent} />
          ) : (
            <Ionicons name="checkmark" size={24} color={THEME.text} />
          )}
        </TouchableOpacity>
      </View>

      <FlatList
        data={todaysImages}
        keyExtractor={(item, index) => item.userpostid?.toString() ?? index.toString()}
        numColumns={3}
        ListHeaderComponent={() => (
          <View style={{ paddingHorizontal: 20, alignItems: "center" }}>
            <ImageBackground
              source={selectedPost?.imgurl ? { uri: selectedPost.imgurl } : undefined}
              style={styles.spotlightCard}
              imageStyle={{ borderRadius: 20 }}
            >
              {/* subtle overlay for readability */}
              <View style={styles.overlay} />

              <View style={styles.currentBadge}>
                <Ionicons name="star" size={14} color={THEME.bg} />
                <Text style={styles.currentBadgeText}>CURRENT SPOTLIGHT</Text>
              </View>

              <View style={styles.spotlightTextContainer}>
                <Text style={styles.spotlightTitle}>
                  {selectedPost?.caption ?? ""}
                </Text>
              </View>
            </ImageBackground>

            <View style={styles.shotsHeader}>
              <Text style={styles.shotsTitle}>TODAY&apos;S SHOTS</Text>
            </View>
          </View>
        )}
        renderItem={renderShot}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={() => (
          <View style={styles.footerInfo}>
            <Text style={styles.footerText}>
              Choose your best shot to highlight for your friends. Your spotlight resets at the end of the day.
            </Text>

            <TouchableOpacity
              style={styles.floatingCamera}
              disabled={updating}
              onPress={guardPress(() => router.push("/(tabs)/(home)/(countdown)/newupload"))}
            >
              <MaterialCommunityIcons
                name="camera-plus"
                size={24}
                color={THEME.bg}
              />
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  );
}

function createStyles(THEME, isdark) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: THEME.bg,
    },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: "space-between",
      padding: 20,
      marginTop: 10,
    },

    headerTitle: {
      color: THEME.text,
      fontSize: 20,
      fontWeight: '700',
    },

    spotlightCard: {
      height: 380,
      width: '100%',
      marginTop: 10,
      overflow: "hidden",
      borderRadius: 20,
      justifyContent: "flex-end",
    },

    overlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: isdark
        ? "rgba(0,0,0,0.35)"
        : "rgba(0,0,0,0.15)",
    },

    currentBadge: {
      backgroundColor: THEME.accent,
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      marginTop: 10,
      marginLeft: 10,
    },

    currentBadgeText: {
      color: THEME.bg,
      fontSize: 12,
      fontWeight: '800',
      marginLeft: 5,
    },

    spotlightTextContainer: {
      padding: 10,
    },

    spotlightTitle: {
      color: "#fff",
      fontSize: 28,
      fontWeight: '800',
    },

    shotsHeader: {
      marginTop: 40,
      marginBottom: 20,
    },

    shotsTitle: {
      color: THEME.text,
      fontSize: 18,
      fontWeight: '700',
    },

    listContent: {
      paddingBottom: 30,
    },

    shotContainer: {
      width: (width - 60) / 3,
      height: (width - 60) / 3,
      marginHorizontal: 10,
      marginBottom: 10,
      borderRadius: 15,
      overflow: 'hidden',
      backgroundColor: THEME.surface,
    },

    selectedShot: {
      borderWidth: 4,
      borderColor: THEME.accent,
    },

    shotImage: {
      width: '100%',
      height: '100%',
    },

    footerInfo: {
      paddingHorizontal: 20,
      marginTop: 30,
      alignItems: 'center',
    },

    footerText: {
      color: THEME.textSoft,
      textAlign: 'center',
      lineHeight: 20,
      opacity: 0.7,
      marginBottom: 30,
    },

    floatingCamera: {
      backgroundColor: THEME.accent,
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: "flex-end",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isdark ? 0.3 : 0.15,
      shadowRadius: 5,
    },
  });
}