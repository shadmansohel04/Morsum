import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from "expo-constants";
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme
} from 'react-native';
import { DARKTHEME, LIGHTTHEME } from "../../../constants/Colors";
import { fetchWithTimeout, safeBack } from "../../../constants/func";
import { usePressGuard } from "../../../hooks/usePressGuard";

const backendURI = Constants.expoConfig?.extra?.backendURI;

export default function FriendsPage() {
  const isdark = useColorScheme() === "dark";
  const THEME = isdark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME, isdark);

  const router = useRouter();
  const guardPress = usePressGuard();
  const [activeTab, setActiveTab] = useState('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [friends, setFriends] = useState([]);
  const [search, setSearch] = useState([]);
  const [pendingKeys, setPendingKeys] = useState({});
  const pendingRef = useRef(new Set());
  const searchSeqRef = useRef(0);

  const setActionPending = (key, value) => {
    if (value) {
      pendingRef.current.add(key);
    } else {
      pendingRef.current.delete(key);
    }
    setPendingKeys((prev) => {
      if (value) {
        return { ...prev, [key]: true };
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const start = useCallback(async () => {
    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) return;

      const raw = await fetchWithTimeout(`${backendURI}/account/getFriends`, {
        headers: {
          "Authorization": jwt
        }
      });
      if (!raw.ok) {
        return;
      }
      const response = await raw.json();
      setFriends(Array.isArray(response) ? response : []);
    } catch (error) {
      console.log(error);
    }
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  const handleRequest = async (username) => {
    const key = `req:${username}`;
    if (pendingRef.current.has(key)) return;
    setActionPending(key, true);

    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) return;

      const raw = await fetchWithTimeout(`${backendURI}/account/friendRequest`, {
        method: "POST",
        headers: {
          "Authorization": jwt,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          username
        })
      });
      if (!raw.ok) {
        return;
      }
      await raw.json();
      setSearch((prev) => prev.filter((each) => each.username !== username));
      start();
    } catch (error) {
      console.log(error);
    } finally {
      setActionPending(key, false);
    }
  };

  const handleDelete = async (friendID) => {
    const key = `del:${friendID}`;
    if (pendingRef.current.has(key)) return;
    setActionPending(key, true);

    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) return;

      const raw = await fetchWithTimeout(`${backendURI}/account/deleteFriend`, {
        method: "DELETE",
        headers: {
          "Authorization": jwt,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          friendID: friendID.toString()
        })
      });
      if (!raw.ok) {
        return;
      }
      await raw.json();
      setFriends((prev) => prev.filter((friend) => friend.userid !== friendID));
    } catch (error) {
      console.log(error);
    } finally {
      setActionPending(key, false);
    }
  };

  const handleApprove = async (friendID) => {
    const key = `app:${friendID}`;
    if (pendingRef.current.has(key)) return;
    setActionPending(key, true);

    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) return;

      const raw = await fetchWithTimeout(`${backendURI}/account/acceptFriend`, {
        method: "POST",
        headers: {
          "Authorization": jwt,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          friendID
        })
      });
      if (!raw.ok) {
        return;
      }
      await raw.json();

      setFriends((prev) =>
        prev.map((friend) =>
          friend.userid === friendID ? { ...friend, accepted: true } : friend
        )
      );
    } catch (error) {
      console.log(error);
    } finally {
      setActionPending(key, false);
    }
  };

  const searchPeople = useCallback(async (query, signal) => {
    const seq = ++searchSeqRef.current;
    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt || signal?.aborted) return;

      const raw = await fetchWithTimeout(`${backendURI}/account/findPeople`, {
        method: "POST",
        headers: {
          "Authorization": jwt,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          search: query
        }),
        signal
      });
      if (!raw.ok || signal?.aborted || seq !== searchSeqRef.current) {
        return;
      }
      const response = await raw.json();
      if (!signal?.aborted && seq === searchSeqRef.current) {
        setSearch(Array.isArray(response) ? response : []);
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.log(error);
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === '') {
      searchSeqRef.current += 1;
      setSearch([]);
      return;
    }

    const controller = new AbortController();
    const delayDebounceFn = setTimeout(() => {
      searchPeople(trimmed, controller.signal);
    }, 350);

    return () => {
      clearTimeout(delayDebounceFn);
      controller.abort();
    };
  }, [searchQuery, searchPeople]);

  const renderActionButtons = (item) => {
    if (activeTab === 'search') {
      const busy = Boolean(pendingKeys[`req:${item.username}`]);
      return (
        <Pressable 
          onPress={() => handleRequest(item.username)}
          disabled={busy}
          style={[styles.actionButton, busy && { opacity: 0.5 }]}
        >
          <MaterialIcons name="person-add" size={20} color={THEME.textSoft || (isdark ? "#E3E7DE" : "#666666")} />
        </Pressable>
      );
    }

    const delBusy = Boolean(pendingKeys[`del:${item.userid}`]);
    const appBusy = Boolean(pendingKeys[`app:${item.userid}`]);

    if (item.accepted) {
      return (
        <Pressable 
          onPress={() => handleDelete(item.userid)}
          disabled={delBusy}
          style={[styles.actionButton, delBusy && { opacity: 0.5 }]}
        >
          <MaterialIcons name="person-remove" size={20} color={THEME.textSoft || (isdark ? "#E3E7DE" : "#666666")} />
        </Pressable>
      );
    }

    if (item.requested === item.userid) {
      return (
        <View style={styles.actionButtonRow}>
          <Pressable 
            onPress={() => handleApprove(item.userid)}
            disabled={appBusy || delBusy}
            style={[styles.actionButton, styles.approveButton, (appBusy || delBusy) && { opacity: 0.5 }]}
          >
            <MaterialIcons name="check" size={20} color={THEME.accent || "#FF8762"} />
          </Pressable>
          <Pressable 
            onPress={() => handleDelete(item.userid)}
            disabled={appBusy || delBusy}
            style={[styles.actionButton, (appBusy || delBusy) && { opacity: 0.5 }]}
          >
            <MaterialIcons name="close" size={20} color={THEME.textSoft || (isdark ? "#E3E7DE" : "#666666")} />
          </Pressable>
        </View>
      );
    }

    return (
      <Pressable 
        onPress={() => handleDelete(item.userid)}
        disabled={delBusy}
        style={[styles.actionButton, delBusy && { opacity: 0.5 }]}
      >
        <MaterialIcons name="cancel-schedule-send" size={20} color={THEME.textSoft || (isdark ? "#E3E7DE" : "#666666")} />
      </Pressable>
    );
  };

  const renderUserItem = ({ item }) => (
    <View style={styles.userRow}>
      <View style={styles.userInfo}>
        {item.avatarurl ? 
        <Image 
          source={{ uri: item.avatarurl }} 
          style={styles.avatarImage} 
          cachePolicy="disk"
        /> : 
        (
        <View
          style={{
            backgroundColor: isdark ? "rgba(255, 135, 98, 0.5)" : "rgba(255, 135, 98, 0.3)",
            width: 45,
            height: 45,
            borderRadius: 22.5,
            justifyContent: "center",
            alignItems: "center"
          }}
        >
          <Text
            style={{ color: isdark ? "white" : "#1A1A1A", fontSize: 20 }}
          >
            {item.username ? item.username[0].toUpperCase() : ""}
          </Text>
        </View>
        )}
        <Text style={styles.usernameText}>{item.username}</Text>
      </View>
      
      {renderActionButtons(item)}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={guardPress(() => safeBack(router, "/(tabs)/(profile)"))} style={styles.backButton}>
          <MaterialIcons name="arrow-back-ios" size={20} color={THEME.text || "#FFFFFF"} />
        </Pressable>
        <Text style={styles.headerTitle}>Friends</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <View style={styles.tabContainer}>
        <Pressable 
          onPress={() => setActiveTab('friends')} 
          style={[styles.tabButton, activeTab === 'friends' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'friends' && styles.activeTabText]}>
            My Friends
          </Text>
        </Pressable>
        <Pressable 
          onPress={() => setActiveTab('search')} 
          style={[styles.tabButton, activeTab === 'search' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'search' && styles.activeTabText]}>
            Search
          </Text>
        </Pressable>
      </View>

      {activeTab === 'search' && (
        <View style={styles.searchContainer}>
          <MaterialIcons name="search" size={20} color={THEME.textSoft || "#888"} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Find new friends..."
            placeholderTextColor={THEME.textSoft || "#888"}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
      )}

      <FlatList
        data={activeTab === 'friends' ? friends : search}
        keyExtractor={(item, index) => item.userid?.toString() || item.username || index.toString()}
        renderItem={renderUserItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 24,
      paddingTop: 20,
      paddingBottom: 20,
    },
    backButton: {
      width: 40,
      height: 40,
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: THEME.text || (isdark ? '#FFFFFF' : '#1A1A1A'),
    },
    headerRightPlaceholder: {
      width: 40,
    },
    tabContainer: {
      flexDirection: 'row',
      backgroundColor: THEME.surface || (isdark ? '#141612' : '#F5F5F5'),
      marginHorizontal: 24,
      borderRadius: 100,
      padding: 4,
      marginBottom: 20,
    },
    tabButton: {
      flex: 1,
      height: 40,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 100,
    },
    activeTab: {
      backgroundColor: isdark ? 'rgba(255, 135, 98, 0.15)' : 'rgba(255, 135, 98, 0.2)',
    },
    tabText: {
      fontSize: 14,
      fontWeight: '600',
      color: THEME.textSoft || (isdark ? '#E3E7DE' : '#666666'),
      opacity: 0.6,
    },
    activeTabText: {
      color: THEME.accent || '#FF8762',
      opacity: 1,
      fontWeight: '700',
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isdark ? '#1d201c' : '#EAEAEA',
      marginHorizontal: 24,
      borderRadius: 12,
      paddingHorizontal: 16,
      height: 48,
      marginBottom: 16,
    },
    searchIcon: {
      marginRight: 10,
    },
    searchInput: {
      flex: 1,
      color: THEME.text || (isdark ? '#FFFFFF' : '#1A1A1A'),
      fontSize: 15,
      fontWeight: '500',
    },
    listContent: {
      paddingHorizontal: 24,
      paddingBottom: 40,
    },
    userRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: THEME.surface || (isdark ? '#141612' : '#F5F5F5'),
      padding: 12,
      borderRadius: 16,
      marginBottom: 12,
    },
    userInfo: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    avatarImage: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: isdark ? '#1d201c' : '#EAEAEA',
    },
    usernameText: {
      marginLeft: 16,
      fontSize: 16,
      fontWeight: '700',
      color: THEME.text || (isdark ? '#FFFFFF' : '#1A1A1A'),
    },
    actionButtonRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    actionButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isdark ? '#1d201c' : '#EAEAEA',
      justifyContent: 'center',
      alignItems: 'center',
    },
    approveButton: {
      backgroundColor: isdark ? 'rgba(255, 135, 98, 0.15)' : 'rgba(255, 135, 98, 0.2)',
      marginRight: 8,
    }
  });
}