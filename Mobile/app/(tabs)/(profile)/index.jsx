import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from "expo-constants";
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { DARKTHEME, LIGHTTHEME } from "../../../constants/Colors";
import { fetchWithTimeout, hoursFromNow } from '../../../constants/func';
import { usePressGuard } from '../../../hooks/usePressGuard';

const backendURI = Constants.expoConfig?.extra?.backendURI;
const { width } = Dimensions.get('window');
const GRID_SPACING = 16;
const HORIZONTAL_PADDING = 24;
const COLUMN_WIDTH = (width - (HORIZONTAL_PADDING * 2) - GRID_SPACING) / 2;
const DAYS_PER_LOAD = 14;

const formatDateLabel = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

export default function MorsumProfile() {
  const isdark = useColorScheme() === "dark";
  const THEME = isdark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME, isdark);

  const router = useRouter();
  const guardPress = usePressGuard();
  const [calendarItems, setCalendarItems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);
  const [avatarImage, setAvatar] = useState(null);
  const [username, setUsername] = useState(null);
  const [startData, setStart] = useState(null);

  const daysOffsetRef = useRef(0);
  const databaseOffsetRef = useRef(0);
  const availableSpotlightsRef = useRef({});
  const hasReachedEndRef = useRef(false);
  const canPullRef = useRef(true);
  const joinDateRef = useRef(null);
  const startDataRef = useRef(null);
  const isFetchingRef = useRef(false);
  const generationRef = useRef(0);
  const isPickingRef = useRef(false);
  const isLoggingOutRef = useRef(false);

  const handlePickImage = async () => {
    if (isPickingRef.current) return;
    isPickingRef.current = true;
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Permission to access your photo library is required.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 1,
      });

      const selectedUri = !result.canceled ? result.assets?.[0]?.uri : null;
      if (selectedUri) {
        setAvatar(selectedUri);
        await AsyncStorage.setItem('avatarUrl', selectedUri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
    } finally {
      isPickingRef.current = false;
    }
  };

  const handleLogout = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      await AsyncStorage.clear();
      router.replace("/(uauth)");
    } catch {
      router.replace("/(uauth)");
    }
  };

  const getURL = useCallback(async () => {
    try {
      const [url, user] = await Promise.all([
        AsyncStorage.getItem("avatarUrl"),
        AsyncStorage.getItem("username"),
      ]);
      setAvatar(url);
      if (user) {
        setUsername(user);
      }
    } catch {
      return null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      getURL();
    }, [getURL])
  );

  const loadMoreDays = useCallback(async (isRefresh = false) => {
    if (!isRefresh && (isFetchingRef.current || hasReachedEndRef.current)) return;

    const generation = isRefresh ? ++generationRef.current : generationRef.current;
    isFetchingRef.current = true;

    if (isRefresh) {
      hasReachedEndRef.current = false;
      setHasReachedEnd(false);
    } else {
      setIsLoading(true);
    }

    try {
      let joinDate = joinDateRef.current;

      if (!joinDate) {
        const date = await AsyncStorage.getItem("createdat");
        if (date) {
          const parsed = new Date(date);
          joinDate = Number.isNaN(parsed.getTime()) ? new Date("2025-01-01") : parsed;
        } else {
          joinDate = new Date("2025-01-01");
        }
        joinDateRef.current = joinDate;
      }

      const boundedJoinDate = new Date(joinDate);
      boundedJoinDate.setDate(boundedJoinDate.getDate() - 2);

      const boundedJoinDateString = boundedJoinDate
        .toISOString()
        .split("T")[0];

      let updatedSpotlights = isRefresh ? {} : { ...availableSpotlightsRef.current };
      let currentCanPull = isRefresh ? true : canPullRef.current;
      let currentDatabaseOffset = isRefresh ? 0 : databaseOffsetRef.current;
      const currentDaysOffset = isRefresh ? 0 : daysOffsetRef.current;

      if (Object.keys(updatedSpotlights).length < 5 && currentCanPull) {
        const jwt = await AsyncStorage.getItem("jwt");
        if (jwt) {
          const shouldPullStats = isRefresh || startDataRef.current === null;
          const response = await fetchWithTimeout(
            `${backendURI}/Post/getAllSpotLights?offsetParam=${currentDatabaseOffset}&firstPull=${shouldPullStats}`,
            {
              headers: { Authorization: jwt },
            }
          );

          if (generation !== generationRef.current) return;

          if (response.ok) {
            const rawJSON = await response.json();
            if (generation !== generationRef.current) return;

            const fetchedSpotlights = rawJSON?.spotlightData && typeof rawJSON.spotlightData === "object"
              ? rawJSON.spotlightData
              : {};

            if (shouldPullStats) {
              const nextStart = {
                total: rawJSON?.totalSpotlight ?? 0,
                streak: rawJSON?.totalStreak ?? 0,
                friends: rawJSON?.friendCount ?? 0
              };
              startDataRef.current = nextStart;
              setStart(nextStart);
            }

            if (Object.keys(fetchedSpotlights).length === 0) {
              currentCanPull = false;
              if (isRefresh) {
                currentDatabaseOffset = 0;
              }
            } else {
              updatedSpotlights = {
                ...updatedSpotlights,
                ...fetchedSpotlights,
              };
              currentDatabaseOffset += 1;
            }
          } else {
            currentCanPull = false;
          }
        } else {
          currentCanPull = false;
        }
      }

      if (generation !== generationRef.current) return;

      const newItems = [];
      let hitJoinDate = false;
      const baseNow = Date.now() + 86400000;

      for (let i = 0; i < DAYS_PER_LOAD; i++) {
        const targetDate = new Date(baseNow - (currentDaysOffset + i) * 86400000);
        const dateKey = targetDate.toISOString().split("T")[0];

        if (dateKey < boundedJoinDateString) {
          hitJoinDate = true;
          break;
        }

        let imageUri = null;
        let postData = null;

        if (updatedSpotlights[dateKey]) {
          const dailyPosts = updatedSpotlights[dateKey];
          const firstPost = Array.isArray(dailyPosts) ? dailyPosts[0] : null;
          const temp = Array.isArray(firstPost) ? firstPost[2] : null;

          if (firstPost && temp) {
            imageUri = firstPost[0];
            const timeago = hoursFromNow(temp.createdAt);
            postData = {
              meta: Number.isNaN(timeago) ? "" : `${timeago} hours ago`,
              heroImage: temp.imgurl,
              caption: temp.caption,
              individualData: {
                flavor: temp.flavor,
                rating: temp.stars,
                time: temp.time,
                quantity: temp.quant,
              },
              badges: temp.badges,
              homemade: temp.homemade,
              date: temp.date
            };
          }

          delete updatedSpotlights[dateKey];
        }

        newItems.push({
          id: dateKey,
          date: dateKey,
          displayDate: formatDateLabel(dateKey),
          imageUri,
          postData,
        });
      }

      availableSpotlightsRef.current = updatedSpotlights;
      databaseOffsetRef.current = currentDatabaseOffset;
      daysOffsetRef.current = currentDaysOffset + newItems.length;
      canPullRef.current = currentCanPull;

      setCalendarItems(isRefresh ? newItems : (prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...newItems.filter((item) => !seen.has(item.id))];
      });

      if (hitJoinDate) {
        hasReachedEndRef.current = true;
        setHasReachedEnd(true);
      } else if (isRefresh) {
        hasReachedEndRef.current = false;
        setHasReachedEnd(false);
      }
    } catch (error) {
      console.error(error);
    } finally {
      if (generation === generationRef.current) {
        isFetchingRef.current = false;
        setIsLoading(false);
        if (isRefresh) {
          setRefreshing(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    loadMoreDays(false);
  }, [loadMoreDays]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    getURL();
    loadMoreDays(true);
  }, [getURL, loadMoreDays]);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <Pressable 
        onPress={handleLogout}
        style={{
          width: 55,
          height: 30,
          position: "absolute",
          right: 10,
          top: 10,
          backgroundColor: isdark ? "rgba(255, 135, 98, 0.8)" : "rgba(255, 135, 98, 0.9)",
          justifyContent: "center",
          alignItems: "center",
          borderRadius: 50
        }}>
        <Text style={{fontSize: 10, fontWeight: "700", color: isdark ? "#FFF" : "#000"}}>Logout</Text>
      </Pressable>
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <View style={styles.avatarBorder}>
            <Pressable
              onPress={handlePickImage}
              style={styles.innerPadding}
            >
              {avatarImage ? <Image
                cachePolicy={"disk"}
                source={{ uri: avatarImage }}
                style={styles.profileImage}
              /> : (
                <View
                  style={{
                    backgroundColor: isdark ? "rgba(255, 135, 98, 0.5)" : "rgba(255, 135, 98, 0.3)",
                    width: "100%",
                    height: "100%",
                    justifyContent: "center",
                    alignItems: "center"
                  }}
                >
                  <Text
                    style={{ color: isdark ? "white" : "#1A1A1A", fontSize: 45 }}
                  >
                    {username ? username[0].toUpperCase() : ""}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        <Text style={styles.userName}>{username}</Text>

        {/* --- NEW FRIENDS PART --- */}
        <Pressable
          onPress={guardPress(() => { router.push("/(tabs)/(profile)/friendPage"); })}
          style={styles.friendsContainer}
        >
          <MaterialIcons name="people-alt" size={16} color={THEME.textSoft || "#E3E7DE"} />
          <Text style={styles.friendsText}>{startData?.friends ?? 0} friends</Text>
        </Pressable>

      </View>

      <View style={styles.statsSection}>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: THEME.accent || "#FF8762" }]}>{startData?.total ?? 0}</Text>
          <Text style={styles.statLabel}>TOTAL SPOTLIGHTS</Text>
        </View>

        <View style={styles.statCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[styles.statNumber, { color: THEME.success || "#a0d68c" }]}>{startData?.streak ?? 0}</Text>
            <MaterialIcons name="whatshot" size={24} color={THEME.success || "#a0d68c"} />
          </View>
          <Text style={styles.statLabel}>DAILY STREAK</Text>
        </View>
      </View>

      <View style={[styles.tab, styles.activeTab]}>
        <Text style={styles.activeTabText}>My Spotlights</Text>
      </View>
    </View>
  );

  const renderGridItem = ({ item }) => {
    if (item.imageUri) {
      return (
        <TouchableOpacity
          onPress={guardPress(() => {
            const temp = {
              ...(item.postData || {}),
              name: username,
              avatar: avatarImage,
              title: "SPOTLIGHT",
            };
            router.push({
              pathname: "/(tabs)/(profile)/individualPost",
              params: {
                data: JSON.stringify(temp)
              }
            });
          })}
          style={styles.gridItem}
        >
          <Image source={{ uri: item.imageUri }} style={styles.gridImage} />
          <View style={styles.dateOverlay}>
            <Text style={styles.dateText}>{item.displayDate}</Text>
          </View>
        </TouchableOpacity>
      );
    } else {
      return (
        <View style={[styles.gridItem, styles.emptyGridItem]}>
          <Text style={styles.emptyDateText}>{item.displayDate}</Text>
          <MaterialIcons name="photo-camera" size={24} color={isdark ? "#3a3d38" : "#A0A0A0"} style={{ marginTop: 8 }} />
        </View>
      );
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={calendarItems}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={renderGridItem}
        ListHeaderComponent={renderHeader}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        columnWrapperStyle={styles.rowWrapper}
        onEndReached={() => loadMoreDays(false)}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={THEME.accent || "#FF8762"}
            colors={[THEME.accent || "#FF8762"]}
          />
        }
        ListFooterComponent={
          isLoading && !hasReachedEnd && !refreshing ? (
            <ActivityIndicator size="small" color={THEME.accent || "#FF8762"} style={{ marginVertical: 20 }} />
          ) : null
        }
      />
    </View>
  );
}

function createStyles(THEME, isdark) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: THEME.bg || (isdark ? '#0d0f0c' : '#FFFFFF'),
    },
    headerContainer: {
      paddingBottom: 24,
    },
    profileHeader: {
      alignItems: 'center',
      marginTop: 32,
    },
    avatarContainer: {
      position: 'relative',
      width: 120,
      height: 120,
    },
    avatarBorder: {
      width: 120,
      height: 120,
      borderRadius: 60,
      borderWidth: 3,
      borderColor: THEME.accent || '#FF8762',
      justifyContent: 'center',
      alignItems: 'center',
    },
    innerPadding: {
      width: 110,
      height: 110,
      borderRadius: 55,
      overflow: 'hidden',
    },
    profileImage: {
      width: '100%',
      height: '100%',
    },
    userName: {
      marginTop: 24,
      fontSize: 28,
      fontWeight: '800',
      color: THEME.text || (isdark ? '#FFFFFF' : '#1A1A1A'),
    },
    friendsContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: THEME.surface || (isdark ? '#141612' : '#F5F5F5'), 
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      marginTop: 8,
    },
    friendsText: {
      color: THEME.textSoft || (isdark ? '#E3E7DE' : '#666666'),
      fontSize: 14,
      fontWeight: '600',
      marginLeft: 6,
      opacity: 0.8,
    },
    statsSection: {
      marginTop: 32,
      flexDirection: 'row',
      paddingHorizontal: HORIZONTAL_PADDING,
      justifyContent: 'space-between',
    },
    statCard: {
      width: COLUMN_WIDTH,
      height: 100,
      backgroundColor: THEME.surface || (isdark ? '#141612' : '#F5F5F5'),
      borderRadius: 16,
      padding: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    statNumber: {
      fontSize: 32,
      fontWeight: '800'
    },
    statLabel: {
      marginTop: 4,
      fontSize: 11,
      fontWeight: '700',
      color: THEME.textSoft || (isdark ? '#E3E7DE' : '#8E8E8E'),
      opacity: 0.5,
      letterSpacing: 1.1,
    },
    tab: {
      flex: 1,
      justifyContent: 'center',
      borderRadius: 100,
      alignItems: 'center',
      backgroundColor: THEME.accent || 'rgb(255, 135, 98)',
      marginTop: 25,
      marginHorizontal: HORIZONTAL_PADDING,
      height: 48,
    },
    activeTabText: {
      fontSize: 14,
      fontWeight: '700',
      color: isdark ? '#0d0f0c' : '#FFFFFF',
    },
    rowWrapper: {
      justifyContent: 'space-between',
      paddingHorizontal: HORIZONTAL_PADDING,
      marginBottom: GRID_SPACING,
    },
    gridItem: {
      width: COLUMN_WIDTH,
      height: COLUMN_WIDTH,
      borderRadius: 16,
      backgroundColor: THEME.surface || (isdark ? '#1d201c' : '#EAEAEA'),
      overflow: 'hidden',
    },
    gridImage: {
      width: '100%',
      height: '100%',
    },
    dateOverlay: {
      position: 'absolute',
      bottom: 8,
      left: 8,
      backgroundColor: 'rgba(0,0,0,0.6)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    dateText: {
      color: '#FFF',
      fontSize: 12,
      fontWeight: '600',
    },
    emptyGridItem: {
      borderWidth: 2,
      borderColor: isdark ? '#1d201c' : '#E0E0E0',
      backgroundColor: 'transparent',
      borderStyle: 'dashed',
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyDateText: {
      color: THEME.textSoft || (isdark ? '#3a3d38' : '#A0A0A0'),
      fontSize: 14,
      fontWeight: '700',
    }
  });
}